mod network;
mod store;
mod window;

use anyhow::Result;
use network::*;
use serde::Serialize;
use store::*;
use window::*;

use chrono::Local;
use lava_torrent::torrent::v1::Torrent;
use parking_lot::RwLock;
use std::str::FromStr;
use std::sync::OnceLock;
use std::{collections::HashMap, panic};
use tauri::Manager;
use tauri_plugin_log::{log, RotationStrategy, Target, TargetKind};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_store::StoreExt;

#[derive(Serialize, Debug)]
struct TorrentFile {
    path: String,
    length: i64,
}

//解析种子文件结构
#[tauri::command]
fn parse_torrent(file: Vec<u8>) -> Result<Vec<TorrentFile>, ()> {
    if let Ok(torrent) = Torrent::read_from_bytes(file) {
        let mut files: Vec<TorrentFile> = Vec::new();
        if let Some(list) = torrent.files {
            for file in &list {
                files.push(TorrentFile {
                    path: file.path.to_str().unwrap_or_default().to_string(),
                    length: file.length,
                });
            }
        } else {
            files.push(TorrentFile {
                path: torrent.name,
                length: torrent.length,
            })
        }
        Ok(files)
    } else {
        Err(())
    }
}

static APP_HANDLE: OnceLock<tauri::AppHandle> = OnceLock::new();

pub fn format(str: impl ToString) -> String {
    str.to_string().replace("\n", "\n    ")
}

struct AppState {
    client_pool: HashMap<String, network::Client>,
    cookie_store: store::EncrptedStore,
    credential_store: store::EncrptedStore,
}

#[tauri::command]
fn set_log_level(level: String) {
    let log_level = log::LevelFilter::from_str(&level).unwrap();
    log::set_max_level(log_level);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            //初始化日志
            let store = app.store("config.json")?;
            let level = store
                .get("logLevel")
                .and_then(|v| {
                    if let serde_json::Value::String(s) = v {
                        log::LevelFilter::from_str(&s).ok()
                    } else {
                        None
                    }
                })
                .unwrap_or(log::LevelFilter::Info);
            store.close_resource();
            app.handle()
                .plugin(
                    tauri_plugin_log::Builder::new()
                        .level(level)
                        .targets([
                            Target::new(TargetKind::LogDir { file_name: None }),
                            #[cfg(debug_assertions)]
                            Target::new(TargetKind::Stdout),
                            #[cfg(debug_assertions)]
                            Target::new(TargetKind::Webview),
                        ])
                        .max_file_size(100000)
                        .rotation_strategy(RotationStrategy::KeepSome(5))
                        .format(|out, message, record| {
                            out.finish(format_args!(
                                "[{}][{}][{}] {}",
                                Local::now().format("%Y-%m-%d %H:%M:%S%.3f"),
                                record.level(),
                                record.target(),
                                message
                            ))
                        })
                        .build(),
                )
                .expect("Failed to initialize log.");
            panic::set_hook(Box::new(|panic_info| {
                log::error!("{}", format(panic_info));
            }));
            log::info!("Logger initialized.");

            //初始化应用状态管理，包括网络和安全存储
            store::initialize().unwrap_or_else(|e| {
                log::error!("{}", format(e));
            });
            app.manage(RwLock::new(AppState {
                client_pool: HashMap::default(),
                cookie_store: EncrptedStore::new("cookies", app.path().app_data_dir().unwrap()),
                credential_store: EncrptedStore::new(
                    "credentials",
                    app.path().app_data_dir().unwrap(),
                ),
            }));

            //初始化安卓端原生webview插件
            #[cfg(target_os = "android")]
            app.handle()
                .plugin(tauri_plugin_android_webview::init())
                .expect("Failed to initialize android webview plugin.");

            APP_HANDLE.get_or_init(|| app.app_handle().clone());

            let builder = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .min_inner_size(1400.0, 800.0)
            .disable_drag_drop_handler()
            .visible(false)
            .title("EasyPublish Neo")
            .on_navigation(|url| {
                if url.scheme() == "tauri" || url.as_str().contains("localhost") {
                    return true;
                } else {
                    APP_HANDLE
                        .get()
                        .unwrap()
                        .opener()
                        .open_url(url.as_str(), None::<&str>)
                        .expect("Failed to open external url.");
                    return false;
                }
            });

            #[cfg(any(target_os = "windows", target_os = "linux", target_os = "macos"))]
            let builder = builder.decorations(false);

            builder.build().expect("Failed to create main window.");

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            set_log_level,
            import_cookies,
            export_cookies,
            http_get,
            http_post,
            save_cookies,
            load_cookies,
            get_credential,
            set_credential,
            remove_credentials,
            create_client,
            destroy_client,
            open_login_window,
            execute_javascript,
            parse_torrent,
            #[cfg(any(target_os = "windows", target_os = "linux", target_os = "macos"))]
            set_window_cookies
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

//返回按钮登录窗口关闭
#[cfg(target_os = "android")]
#[allow(non_snake_case)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_asendaushoe_easypublish2_LoginActivity_onBackHandler<'local>() {
    for (key, webview) in APP_HANDLE.get().unwrap().webview_windows() {
        if key != "main" {
            let _ = webview.close();
        }
    }
}

//Copied and modified from https://github.com/open-source-cooperative/keyring-demo/blob/main/src-tauri/src/lib.rs#L71
//Update jni to v0.22.4
#[cfg(target_os = "android")]
#[allow(non_snake_case)]
#[unsafe(no_mangle)]
pub extern "system" fn Java_com_asendaushoe_easypublish2_MainActivity_initNdkContext<'local>(
    mut env_unowned: jni::EnvUnowned,
    _class: jni::objects::JObject,
    context: jni::objects::JObject,
) {
    use jni::objects::Global;
    use std::ffi::c_void;
    static REF: OnceLock<Option<Global<jni::objects::JObject>>> = OnceLock::new();
    let _ = env_unowned.with_env(|env| {
        REF.get_or_init(|| match env.new_global_ref(&context) {
            Ok(ref_) => {
                let vm = env.get_java_vm().unwrap();
                let vmp = vm.get_raw() as *mut c_void;
                unsafe {
                    ndk_context::initialize_android_context(vmp, ref_.as_obj().as_raw() as _);
                }
                Some(ref_)
            }
            Err(_e) => {
                panic!("error creating global reference for context");
            }
        });

        // 初始化证书验证器
        rustls_platform_verifier::android::init_with_env(env, context)
            .expect("Failed to initialize rustls");
        Ok::<(), jni::errors::Error>(())
    });
}

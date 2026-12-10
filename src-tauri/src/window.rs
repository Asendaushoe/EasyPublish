use std::collections::HashMap;

use crate::{format, AppState};
use parking_lot::{RwLock, RwLockReadGuard};
use tauri::{AppHandle, Emitter, Listener, Manager, WindowEvent::CloseRequested};
#[cfg(target_os = "android")]
use tauri_plugin_android_webview::AndroidWebviewExt;

use anyhow::Result;
use tauri_plugin_log::log;

#[tauri::command]
pub async fn open_login_window(
    app: tauri::AppHandle,
    key: String,
    url_str: String,
    credential: String,
    ua: Option<String>,
    // proxy: Option<String>,
) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        log::debug!("Opening login window with URL: \"{}\".", &url_str);
        //读取cookie
        let app_state = app.state::<RwLock<AppState>>();
        let app_state: RwLockReadGuard<'_, AppState> = app_state.read();
        let cookies_store = app_state.cookie_store.read()?;
        let cookies_str: HashMap<String, HashMap<String, String>> =
            serde_json::from_str(&cookies_store).unwrap_or_default();
        let cookies_site = cookies_str.get(&credential).cloned().unwrap_or_default();
        let cookie_str = cookies_site
            .get(&key)
            .cloned()
            .unwrap_or(String::from("[]"));
        let cookies: Vec<cookie_store::Cookie<'static>> =
            cookie_store::serde::json::load(cookie_str.as_bytes())
                .map_err(anyhow::Error::msg)?
                .iter_unexpired()
                .cloned()
                .collect();
        let url = tauri::Url::parse(&url_str)?;
        let main_window = app.get_webview_window("main").unwrap();
        let mut builder = tauri::WebviewWindowBuilder::new(
            &main_window,
            &credential,
            tauri::WebviewUrl::External(url.clone()),
        )
        .devtools(true)
        .title(&key)
        .visible(false)
        .inner_size(1000.0, 600.0);

        //改ua移动端过不了
        if let Some(user_agent) = ua {
            builder = builder.user_agent(&user_agent);
        }
        // 疑似框架有bug用不了
        // if let Some(proxy_url) = proxy {
        //     builder = builder.proxy_url(tauri::Url::parse(&proxy_url)?);
        // }

        #[cfg(target_os = "android")]
        let builder = builder.activity_name("LoginActivity");

        let window = builder.build()?;
        window.once("tauri://error", |e| {
            log::error!("{}", crate::format(format!("{:?}", e)));
        });
        //向登录窗口存入cookies
        #[cfg(target_os = "android")]
        {
            let _ = app.android_webview().remove_cookies();
            for cookie in &cookies {
                if cookie.domain.matches(&url) {
                    app.android_webview()
                        .set_cookies(String::from(url.as_str()), cookie.to_string())?;
                }
            }
        }
        #[cfg(any(target_os = "windows", target_os = "linux", target_os = "macos"))]
        {
            let _ = window.clear_all_browsing_data();
            for raw_cookie in &cookies {
                if raw_cookie.domain.matches(&url) {
                    let mut cookie = tauri::webview::Cookie::parse(raw_cookie.to_string())?;
                    cookie.set_domain(raw_cookie.domain().unwrap_or(""));
                    cookie.make_permanent();
                    window.set_cookie(cookie)?;
                }
            }
        }
        window.show()?;
        log::info!("Login window opened with URL: \"{}\".", url_str);
        let win = window.clone();
        let app_for_callback = app.clone();
        window.on_window_event(move |event| match event {
            CloseRequested { api, .. } => {
                let result = (|| -> Result<()> {
                    api.prevent_close();
                    log::debug!("Closing login window.");
                    #[cfg(any(target_os = "windows", target_os = "linux", target_os = "macos"))]
                    {
                        if let Ok(window_cookies) = win.cookies_for_url(url.to_owned()) {
                            let url = url::Url::parse(&url_str)?;
                            let store = cookie_store::CookieStore::from_cookies(
                                window_cookies
                                    .iter()
                                    .map(|c| cookie_store::Cookie::parse(c.to_string(), &url)),
                                false,
                            )?;
                            save_cookies(
                                &app_for_callback,
                                store,
                                &cookies_str,
                                &credential,
                                &key,
                            )?;
                        };
                    }
                    #[cfg(target_os = "android")]
                    {
                        let result = app_for_callback
                            .android_webview()
                            .get_cookies(String::from(url.as_str()))?;
                        log::info!("{:?}", result);
                        if let Some(result) = result.result {
                            let store = cookie_store::CookieStore::from_cookies(
                                result.split("; ").map(|c| {
                                    cookie_store::Cookie::parse(
                                        format!("{}{}", c, "; Max-Age=31536000"),
                                        &url,
                                    )
                                }),
                                false,
                            )?;
                            save_cookies(
                                &app_for_callback,
                                store,
                                &cookies_str,
                                &credential,
                                &key,
                            )?;
                        }
                    }
                    win.destroy()?;
                    log::info!("Login window closed.");
                    Ok(())
                })();
                match result {
                    Ok(_) => {}
                    Err(e) => {
                        log::error!("{}", format(e));
                    }
                }
            }
            _ => {}
        });
        Ok(())
    })();
    match result {
        Ok(_) => return Ok(()),
        Err(e) => {
            log::error!("{}", crate::format(e));
            return Err(());
        }
    }
}

fn save_cookies(
    app_for_callback: &AppHandle,
    store: cookie_store::CookieStore,
    cookies_str: &HashMap<String, HashMap<String, String>>,
    credential: &str,
    site: &str,
) -> Result<()> {
    let mut buffer = Vec::new();
    cookie_store::serde::json::save(&store, &mut buffer).unwrap();
    let mut cookies_str = cookies_str.to_owned();
    let cookie = String::from_utf8(buffer)?;
    cookies_str
        .entry(credential.to_string())
        .or_insert_with(HashMap::default)
        .insert(site.to_string(), cookie);
    let app_state = app_for_callback.state::<RwLock<AppState>>();
    let app_state: RwLockReadGuard<'_, AppState> = app_state.read();
    app_state
        .cookie_store
        .write(serde_json::to_string(&cookies_str)?)?;
    Ok(())
}

//注入执行js代码
#[tauri::command]
pub async fn execute_javascript(
    app: tauri::AppHandle,
    label: String,
    command: String,
) -> Result<(), ()> {
    if let Some(webview) = app.get_webview(&label) {
        webview
            .eval_with_callback(command, move |result| {
                app.emit(&label, result).unwrap();
            })
            .unwrap();
        return Ok(());
    } else {
        return Err(());
    };
}

#[tauri::command]
#[cfg(any(target_os = "windows", target_os = "linux", target_os = "macos"))]
pub async fn set_window_cookies(
    app: tauri::AppHandle,
    label: String,
    cookie: String,
) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        if let Some(window) = app.get_webview_window(&label) {
            let cookies: Vec<cookie_store::Cookie<'static>> =
                cookie_store::serde::json::load(cookie.as_bytes())
                    .map_err(anyhow::Error::msg)?
                    .iter_unexpired()
                    .cloned()
                    .collect();
            let _ = window.clear_all_browsing_data();
            for raw_cookie in &cookies {
                let mut cookie = tauri::webview::Cookie::parse(raw_cookie.to_string())?;
                cookie.set_domain(raw_cookie.domain().unwrap_or(""));
                cookie.make_permanent();
                window.set_cookie(cookie)?;
            }
        }
        Ok(())
    })();
    match result {
        Ok(_) => return Ok(()),
        Err(e) => {
            log::error!("{}", crate::format(e));
            return Err(());
        }
    }
}

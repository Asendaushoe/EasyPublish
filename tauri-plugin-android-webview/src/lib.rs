use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub use models::*;

#[cfg(mobile)]
mod mobile;

mod commands;
mod error;
mod models;

pub use error::{Error, Result};

#[cfg(mobile)]
use mobile::AndroidWebview;

/// Extensions to [`tauri::App`], [`tauri::AppHandle`] and [`tauri::Window`] to access the android-webview APIs.
pub trait AndroidWebviewExt<R: Runtime> {
    fn android_webview(&self) -> &AndroidWebview<R>;
}

impl<R: Runtime, T: Manager<R>> crate::AndroidWebviewExt<R> for T {
    fn android_webview(&self) -> &AndroidWebview<R> {
        self.state::<AndroidWebview<R>>().inner()
    }
}

/// Initializes the plugin.
pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("android-webview")
        .invoke_handler(tauri::generate_handler![
            commands::show,
            commands::create,
            commands::hide,
            commands::loadurl,
            commands::destroy,
            commands::inject,
            commands::set_cookies,
            commands::get_cookies,
            commands::remove_cookies
        ])
        .setup(|app, api| {
            #[cfg(mobile)]
            let android_webview = mobile::init(app, api)?;
            app.manage(android_webview);
            Ok(())
        })
        .build()
}

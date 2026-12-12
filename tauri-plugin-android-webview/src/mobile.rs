use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::models::*;

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_android_webview);

// initializes the Kotlin or Swift plugin classes
pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> crate::Result<AndroidWebview<R>> {
    #[cfg(target_os = "android")]
    let handle =
        api.register_android_plugin("com.plugin.tauri_plugin_android_webview", "WebviewPlugin")?;
    // #[cfg(target_os = "ios")]
    // let handle = api.register_ios_plugin(init_plugin_android_webview)?;
    Ok(AndroidWebview(handle))
}

/// Access to the android-webview APIs.
pub struct AndroidWebview<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> AndroidWebview<R> {
    pub fn create(&self, id: String, ua: String) -> crate::Result<()> {
        let payload = CreateArgs {
            id: Some(id),
            ua: Some(ua),
        };
        self.0
            .run_mobile_plugin("create", payload)
            .map_err(Into::into)
    }

    pub fn show(&self, id: String, width: f64, height: f64, x: f64, y: f64) -> crate::Result<()> {
        let payload = ShowArgs {
            id: Some(id),
            width: Some(width),
            height: Some(height),
            x: Some(x),
            y: Some(y),
        };
        self.0
            .run_mobile_plugin("show", payload)
            .map_err(Into::into)
    }

    pub fn hide(&self, id: String) -> crate::Result<()> {
        let payload = CommonArgs { id: Some(id) };
        self.0
            .run_mobile_plugin("hide", payload)
            .map_err(Into::into)
    }

    pub fn destroy(&self, id: String) -> crate::Result<()> {
        let payload = CommonArgs { id: Some(id) };
        self.0
            .run_mobile_plugin("destroy", payload)
            .map_err(Into::into)
    }

    pub fn inject(&self, id: String, code: String) -> crate::Result<InjectResponse> {
        let payload = InjectArgs {
            id: Some(id),
            code: Some(code),
        };
        self.0
            .run_mobile_plugin("inject", payload)
            .map_err(Into::into)
    }

    pub fn loadurl(&self, id: String, url: String) -> crate::Result<()> {
        let payload = UrlArgs {
            id: Some(id),
            url: Some(url),
        };
        self.0
            .run_mobile_plugin("loadurl", payload)
            .map_err(Into::into)
    }

    pub fn set_cookies(&self, url: String, cookies: String) -> crate::Result<()> {
        let payload = SetCookiesArgs {
            cookies: Some(cookies),
            url: Some(url),
        };
        self.0
            .run_mobile_plugin("setCookies", payload)
            .map_err(Into::into)
    }

    pub fn get_cookies(&self, url: String) -> crate::Result<GetCookiesResponse> {
        let payload = GetCookiesArgs { url: Some(url) };
        self.0
            .run_mobile_plugin("getCookies", payload)
            .map_err(Into::into)
    }

    pub fn remove_cookies(&self) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("removeCookies", ())
            .map_err(Into::into)
    }
}

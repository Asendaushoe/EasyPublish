use tauri::{command, AppHandle, Runtime};

use crate::models::*;
use crate::AndroidWebviewExt;
use crate::Result;

#[command]
pub(crate) async fn create<R: Runtime>(app: AppHandle<R>, id: String, ua: String) -> Result<()> {
    app.android_webview().create(id, ua)
}

#[command]
pub(crate) async fn show<R: Runtime>(
    app: AppHandle<R>,
    id: String,
    width: f64,
    height: f64,
    x: f64,
    y: f64,
) -> Result<()> {
    app.android_webview().show(id, width, height, x, y)
}

#[command]
pub(crate) async fn hide<R: Runtime>(app: AppHandle<R>, id: String) -> Result<()> {
    app.android_webview().hide(id)
}

#[command]
pub(crate) async fn destroy<R: Runtime>(app: AppHandle<R>, id: String) -> Result<()> {
    app.android_webview().destroy(id)
}

#[command]
pub(crate) async fn inject<R: Runtime>(
    app: AppHandle<R>,
    id: String,
    code: String,
) -> Result<InjectResponse> {
    app.android_webview().inject(id, code)
}

#[command]
pub(crate) async fn loadurl<R: Runtime>(app: AppHandle<R>, id: String, url: String) -> Result<()> {
    app.android_webview().loadurl(id, url)
}

#[command]
pub(crate) async fn set_cookies<R: Runtime>(
    app: AppHandle<R>,
    url: String,
    cookies: String,
) -> Result<()> {
    app.android_webview().set_cookies(url, cookies)
}

#[command]
pub(crate) async fn get_cookies<R: Runtime>(
    app: AppHandle<R>,
    url: String,
) -> Result<GetCookiesResponse> {
    app.android_webview().get_cookies(url)
}

#[command]
pub(crate) async fn remove_cookies<R: Runtime>(app: AppHandle<R>) -> Result<()> {
    app.android_webview().remove_cookies()
}

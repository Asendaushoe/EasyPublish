use crate::format;
use anyhow::{Error, Result};
use parking_lot::{RwLock, RwLockReadGuard, RwLockWriteGuard};
use reqwest::{header::HeaderValue, multipart};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, sync::Arc, time::Duration};
use tauri::State;
use tauri_plugin_log::log;

use crate::AppState;

#[derive(Default)]
pub struct CookieStore(RwLock<cookie_store::CookieStore>);

#[derive(Default)]
pub struct Client {
    http_client: reqwest::Client,
    cookie_store: Arc<CookieStore>,
    username: Option<String>,
    password: Option<String>,
}

//满足client cookie_provider默认实现，参考https://docs.rs/reqwest/latest/reqwest/cookie/struct.Jar.html
impl reqwest::cookie::CookieStore for CookieStore {
    fn set_cookies(
        &self,
        cookie_headers: &mut dyn Iterator<Item = &HeaderValue>,
        url: &reqwest::Url,
    ) {
        let iter = cookie_headers.filter_map(|val| {
            let cookie_str = std::str::from_utf8(val.as_bytes()).unwrap();
            cookie_store::RawCookie::parse(cookie_str)
                .ok()
                .map(|c| c.into_owned())
        });
        self.0.write().store_response_cookies(iter, url);
    }

    fn cookies(&self, url: &reqwest::Url) -> Option<HeaderValue> {
        let s = self
            .0
            .read()
            .get_request_values(url)
            .map(|(name, value)| format!("{name}={value}"))
            .collect::<Vec<_>>()
            .join("; ");

        if s.is_empty() {
            return None;
        }

        HeaderValue::from_maybe_shared(s.into_bytes()).ok()
    }
}

//设置导出导入方法
impl CookieStore {
    pub fn export(&self) -> Result<String> {
        let mut buffer = Vec::new();
        let _ = cookie_store::serde::json::save_incl_expired_and_nonpersistent(
            &self.0.read(),
            &mut buffer,
        );
        Ok(String::from_utf8(buffer)?)
    }

    pub fn import(&self, str: &str) -> Result<()> {
        let reader = str.as_bytes();
        let cookie_store =
            cookie_store::serde::json::load_all(reader).map_err(anyhow::Error::msg)?;
        let mut store = self.0.write();
        *store = cookie_store;
        Ok(())
    }
}

impl Client {
    //初始化client，unama和pwd是basic_auth
    fn create_client(
        ua: &str,
        cookies_str: &str,
        proxy: Option<String>,
        username: Option<String>,
        password: Option<String>,
    ) -> Result<Client> {
        let cookie_store = Arc::new(CookieStore::default());
        cookie_store.import(cookies_str)?;
        let mut client_builder = reqwest::Client::builder()
            .http1_only()
            .http1_title_case_headers()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(Duration::from_secs(10))
            .user_agent(ua)
            .cookie_provider(cookie_store.clone());
        if let Some(proxy_url) = proxy {
            if let Ok(proxy) = reqwest::Proxy::all(proxy_url) {
                client_builder = client_builder.proxy(proxy)
            }
        }
        let http_client = client_builder.build()?;
        Ok(Client {
            http_client,
            cookie_store,
            username,
            password,
        })
    }
}

//前端命令调用
//初始化client
#[tauri::command]
pub fn create_client(
    state: State<RwLock<AppState>>,
    id: String,
    ua: &str,
    cookies_str: &str,
    proxy: Option<String>,
    username: Option<String>,
    password: Option<String>,
) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        let mut app_state: RwLockWriteGuard<'_, AppState> = state.write();
        app_state.client_pool.insert(
            id.clone(),
            Client::create_client(ua, cookies_str, proxy, username, password)?,
        );
        Ok(())
    })();
    match result {
        Ok(_) => return Ok(()),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

//销毁client
#[tauri::command]
pub fn destroy_client(state: State<RwLock<AppState>>, id: String) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        let mut app_state: RwLockWriteGuard<'_, AppState> = state.write();
        app_state.client_pool.remove(&id);
        Ok(())
    })();
    match result {
        Ok(_) => return Ok(()),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

//导入cookie到client
#[tauri::command]
pub fn import_cookies(
    state: State<RwLock<AppState>>,
    id: String,
    cookies_str: &str,
) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        let client = app_state
            .client_pool
            .get(&id)
            .ok_or(Error::msg("Invalid target client."))?;
        client.cookie_store.import(cookies_str)?;
        Ok(())
    })();
    match result {
        Ok(_) => return Ok(()),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

//导出client中的cookie
#[tauri::command]
pub fn export_cookies(state: State<RwLock<AppState>>, id: String) -> Result<String, ()> {
    let result = (|| -> Result<String> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        let client = app_state
            .client_pool
            .get(&id)
            .ok_or(Error::msg("Invalid target client."))?;
        Ok(client.cookie_store.export()?)
    })();
    match result {
        Ok(value) => return Ok(value),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

#[derive(Serialize)]
pub struct Response {
    status: u16,
    headers: HashMap<String, String>,
    body: Vec<u8>,
}
#[derive(Deserialize, Debug)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum FormPart {
    Text {
        name: String,
        value: String,
    },
    File {
        name: String,
        #[serde(default)]
        filename: Option<String>,
        #[serde(default)]
        mime: Option<String>,
        data: Vec<u8>,
    },
}

//发起get请求
#[tauri::command]
pub async fn http_get(
    state: State<'_, RwLock<AppState>>,
    id: String,
    url: &str,
    custom_headers: Option<HashMap<String, String>>,
) -> Result<Response, ()> {
    let result = (async || -> Result<Response> {
        //防止后面req.await时rwlock跨越作用域，他没有实现send trait
        let (http_client, username, password) = {
            let app_state: RwLockReadGuard<'_, AppState> = state.read();
            let client = app_state
                .client_pool
                .get(&id)
                .ok_or(Error::msg("Invalid target client."))?;
            (
                client.http_client.clone(),
                client.username.clone(),
                client.password.clone(),
            )
        };
        let mut req = http_client.get(url);
        if let Some(headers) = custom_headers {
            for (key, value) in headers {
                req = req.header(key, value);
            }
        }
        if let Some(username) = username {
            req = req.basic_auth(username, password);
        }
        let response = req.send().await?;
        let status = response.status().as_u16();
        let headers: HashMap<String, String> = response
            .headers()
            .iter()
            .map(|(k, v)| {
                (
                    k.as_str().to_string(),
                    v.to_str().unwrap_or_default().to_string(),
                )
            })
            .collect();
        let body = response.bytes().await?.to_vec();
        Ok(Response {
            status,
            body,
            headers: headers.clone(),
        })
    })()
    .await;
    match result {
        Ok(value) => return Ok(value),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

//发起post和patch请求
#[tauri::command]
pub async fn http_post(
    state: State<'_, RwLock<AppState>>,
    id: String,
    url: &str,
    json: Option<serde_json::Value>,
    form: Option<Vec<FormPart>>,
    patch: Option<bool>,
    custom_headers: Option<HashMap<String, String>>,
) -> Result<Response, ()> {
    let patch = patch.unwrap_or(false);
    let result = (async || -> Result<Response> {
        //防止后面req.await时rwlock跨越作用域，他没有实现send trait
        let (http_client, username, password) = {
            let app_state: RwLockReadGuard<'_, AppState> = state.read();
            let client = app_state
                .client_pool
                .get(&id)
                .ok_or(Error::msg("Invalid target client."))?;
            (
                client.http_client.clone(),
                client.username.clone(),
                client.password.clone(),
            )
        };
        let mut req = if patch {
            http_client.patch(url)
        } else {
            http_client.post(url)
        };
        if let Some(value) = json {
            req = req.json(&value);
        } else if let Some(value) = form {
            let mut form = multipart::Form::new();
            for part in value {
                form = match part {
                    FormPart::Text { name, value } => form.text(name, value),
                    FormPart::File {
                        name,
                        filename,
                        mime,
                        data,
                    } => {
                        let mut part = multipart::Part::bytes(data);
                        if let Some(filename) = filename {
                            part = part.file_name(filename);
                        }
                        if let Some(mime) = mime {
                            if !String::is_empty(&mime) {
                                part = part.mime_str(&mime)?
                            }
                        }
                        form.part(name, part)
                    }
                }
            }
            req = req.multipart(form);
        }
        if let Some(headers) = custom_headers {
            for (key, value) in headers {
                req = req.header(key, value);
            }
        }
        if let Some(username) = username {
            req = req.basic_auth(username, password);
        }
        let response = req.send().await?;
        let status = response.status().as_u16();
        let headers: HashMap<String, String> = response
            .headers()
            .iter()
            .map(|(k, v)| {
                (
                    k.as_str().to_string(),
                    v.to_str().unwrap_or_default().to_string(),
                )
            })
            .collect();
        let body = response.bytes().await?.to_vec();
        Ok(Response {
            status,
            body,
            headers,
        })
    })()
    .await;
    match result {
        Ok(value) => return Ok(value),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

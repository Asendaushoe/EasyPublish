use std::fs;

use crate::{format, AppState};
use anyhow::Result;
use chacha20poly1305::{
    aead::{Aead, Generate, Key, KeyInit},
    XChaCha20Poly1305, XNonce,
};
use keyring_core::Entry;
use parking_lot::{RwLock, RwLockReadGuard};
use tauri::State;
use tauri_plugin_log::log;

pub struct EncrptedStore {
    cipher: XChaCha20Poly1305,
    path: std::path::PathBuf,
}

impl EncrptedStore {
    pub fn new(name: &str, path: std::path::PathBuf) -> Self {
        let entry = Entry::new("easypublish", name).expect("Error initializing keyring");
        let key: [u8; 32] = match entry.get_secret() {
            Ok(secret) => secret.try_into().unwrap(),
            Err(_) => {
                let key: [u8; 32] = Key::<XChaCha20Poly1305>::generate().into();
                entry.set_secret(&key).unwrap();
                key
            }
        };
        let cipher = XChaCha20Poly1305::new(&key.into());
        let file_path = path.join(format!("{}.dat", name));
        EncrptedStore {
            cipher: cipher,
            path: file_path,
        }
    }

    pub fn write(&self, content: String) -> Result<()> {
        let nonce = XNonce::generate();
        let cipher_text = self.cipher.encrypt(&nonce, content.as_bytes())?;
        let mut result = Vec::with_capacity(nonce.len() + cipher_text.len());
        result.extend_from_slice(&nonce);
        result.extend_from_slice(&cipher_text);
        fs::write(&self.path, result)?;
        Ok(())
    }

    pub fn read(&self) -> Result<String> {
        if !fs::exists(&self.path)? {
            Ok(String::from(""))
        } else {
            let content = fs::read(&self.path)?;
            let (nonce_byte, cipher_text) = content.split_at(24);
            let nonce = XNonce::try_from(nonce_byte)?;
            let text_byte = self.cipher.decrypt(&nonce, cipher_text)?;
            let text = String::from_utf8(text_byte)?;
            Ok(text)
        }
    }

    pub fn remove(&self) -> Result<()> {
        fs::remove_file(&self.path)?;
        Ok(())
    }
}

pub fn initialize() -> Result<()> {
    #[cfg(target_os = "android")]
    {
        use android_native_keyring_store::Store;
        keyring_core::set_default_store(Store::new()?);
        Ok(())
    }
    #[cfg(target_os = "windows")]
    {
        use windows_native_keyring_store::Store;
        keyring_core::set_default_store(Store::new()?);
        Ok(())
    }
    #[cfg(target_os = "linux")]
    {
        use zbus_secret_service_keyring_store::Store;
        keyring_core::set_default_store(Store::new()?);
        Ok(())
    }
    #[cfg(target_os = "macos")]
    {
        use apple_native_keyring_store::keychain::Store;
        keyring_core::set_default_store(Store::new()?);
        Ok(())
    }
}

#[tauri::command]
pub fn save_cookies(state: State<RwLock<AppState>>, cookie_str: String) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        app_state.cookie_store.write(cookie_str)?;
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

#[tauri::command]
pub fn load_cookies(state: State<RwLock<AppState>>) -> Result<String, ()> {
    let result = (|| -> Result<String> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        Ok(app_state.cookie_store.read()?)
    })();
    match result {
        Ok(value) => return Ok(value),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

#[tauri::command]
pub fn get_credential(state: State<RwLock<AppState>>) -> Result<String, ()> {
    let result = (|| -> Result<String> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        Ok(app_state.credential_store.read()?)
    })();
    match result {
        Ok(value) => return Ok(value),
        Err(e) => {
            log::error!("{}", format(e));
            return Err(());
        }
    }
}

#[tauri::command]
pub fn set_credential(state: State<RwLock<AppState>>, credential_str: String) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        app_state.credential_store.write(credential_str)?;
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

#[tauri::command]
pub fn remove_credentials(state: State<RwLock<AppState>>) -> Result<(), ()> {
    let result = (|| -> Result<()> {
        let app_state: RwLockReadGuard<'_, AppState> = state.read();
        app_state.credential_store.remove()?;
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

//! User-selected smartcube endpoints only. Addresses and characteristic UUIDs
//! cannot be supplied by the webview. The shared decoder owns packet semantics.
use serde_json::Value;
#[cfg(windows)]
use tauri::Manager;
use tauri::{ipc::Channel, AppHandle};

#[cfg(windows)]
pub(crate) mod windows;
type Result<T> = std::result::Result<T, &'static str>;
const UNAVAILABLE: &str = "Bluetooth unavailable. Check the adapter and device permission.";
const FAILED: &str = "Smartcube connection failed. Wake the cube and close other cube apps.";

#[tauri::command]
pub(crate) async fn cube_scan(
    app: AppHandle,
    session: u32,
    all: bool,
    events: Channel<Value>,
) -> Result<Value> {
    #[cfg(windows)]
    return app.state::<windows::Radio>().scan(session, all, events);
    #[cfg(target_os = "android")]
    return crate::mobile(
        &app,
        "scan",
        serde_json::json!({"session":session,"all":all,"events":events}),
    )
    .await
    .map_err(|_| UNAVAILABLE);
    #[cfg(not(any(windows, target_os = "android")))]
    Err(UNAVAILABLE)
}
#[tauri::command]
pub(crate) async fn cube_connect(app: AppHandle, session: u32, index: u8) -> Result<Value> {
    #[cfg(windows)]
    return windows::connect(app, session, index).await;
    #[cfg(target_os = "android")]
    return crate::mobile(
        &app,
        "connect",
        serde_json::json!({"session":session,"index":index}),
    )
    .await
    .map_err(|_| FAILED);
    #[cfg(not(any(windows, target_os = "android")))]
    Err(UNAVAILABLE)
}
#[tauri::command]
pub(crate) async fn cube_write(app: AppHandle, session: u32, bytes: Vec<u8>) -> Result<()> {
    // Each native link further restricts writes to its selected profile.
    if !matches!(bytes.as_slice(), [50 | 51 | 56]) && !matches!(bytes.len(), 16 | 20 | 32) {
        return Err("Invalid cube command.");
    }
    #[cfg(windows)]
    return tauri::async_runtime::spawn_blocking(move || {
        app.state::<windows::Radio>().write(session, &bytes)
    })
    .await
    .map_err(|_| FAILED)?;
    #[cfg(target_os = "android")]
    return crate::mobile(
        &app,
        "write",
        serde_json::json!({"session":session,"bytes":bytes}),
    )
    .await
    .map(|_| ())
    .map_err(|_| FAILED);
    #[cfg(not(any(windows, target_os = "android")))]
    Err(UNAVAILABLE)
}
#[tauri::command]
pub(crate) async fn cube_close(app: AppHandle, session: u32) -> Result<()> {
    #[cfg(windows)]
    {
        app.state::<windows::Radio>().close(session);
    }
    #[cfg(target_os = "android")]
    crate::mobile(&app, "close", serde_json::json!({"session":session})).await?;
    Ok(())
}

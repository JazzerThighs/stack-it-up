//! Only the OS picker sees a destination. The webview holds an expiring transfer ID.
use std::{
    fs::{self, File, OpenOptions},
    hash::{BuildHasher, RandomState},
    io::Write,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::{Duration, Instant},
};
use tauri::{
    ipc::{InvokeBody, Request},
    Manager, State, WebviewWindow,
};

#[cfg(any(windows, target_os = "macos"))]
mod desktop;
type Result<T> = std::result::Result<T, &'static str>;
const WRITE: &str = "Cannot write file. Check storage and permissions.";
const INVALID: &str = "Invalid or expired export.";
const LIMIT: u64 = 512 * 1024 * 1024;
const CHUNK: usize = 128 * 1024;
const BACKUP: u64 = 2 * 1024 * 1024;

#[derive(Default)]
pub(crate) struct Transfers {
    active: Mutex<Option<Transfer>>,
    picking: AtomicBool,
}
struct Picker<'a>(&'a AtomicBool);
impl Drop for Picker<'_> {
    fn drop(&mut self) {
        self.0.store(false, Ordering::Release);
    }
}
impl Transfers {
    fn picker(&self) -> Result<Picker<'_>> {
        self.picking
            .compare_exchange(false, true, Ordering::Acquire, Ordering::Relaxed)
            .map(|_| Picker(&self.picking))
            .map_err(|_| "Finish the current document request first.")
    }
}

struct Temporary {
    path: PathBuf,
    stream: Option<File>,
}
impl Temporary {
    fn new(dir: &Path, id: &str) -> Result<Self> {
        let path = dir.join(format!(".stack-{id}.part"));
        let stream = OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&path)
            .map_err(|_| WRITE)?;
        Ok(Self {
            path,
            stream: Some(stream),
        })
    }
    fn close(&mut self) -> Result<()> {
        self.stream
            .take()
            .ok_or(INVALID)?
            .sync_all()
            .map_err(|_| WRITE)
    }
}
impl Drop for Temporary {
    fn drop(&mut self) {
        drop(self.stream.take());
        let _ = fs::remove_file(&self.path);
    }
}
struct Transfer {
    id: String,
    name: String,
    size: u64,
    offset: u64,
    file: Temporary,
    updated: Instant,
}
fn validate(name: &str, size: u64) -> Result<()> {
    let (stem, ext) = name.rsplit_once('.').ok_or(INVALID)?;
    if size == 0
        || size > LIMIT
        || name.len() > 160
        || stem.is_empty()
        || !stem
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'-' | b'_'))
        || !matches!(ext, "glb" | "3mf" | "json")
    {
        return Err(INVALID);
    }
    Ok(())
}
impl Transfer {
    fn new(root: &Path, name: String, size: u64) -> Result<Self> {
        validate(&name, size)?;
        let id = format!("{:016x}", RandomState::new().hash_one(&name));
        let file = Temporary::new(root, &id)?;
        Ok(Self {
            id,
            name,
            size,
            offset: 0,
            file,
            updated: Instant::now(),
        })
    }
    fn append(&mut self, offset: u64, bytes: &[u8]) -> Result<()> {
        if offset != self.offset
            || bytes.is_empty()
            || bytes.len() > CHUNK
            || offset + bytes.len() as u64 > self.size
        {
            return Err(INVALID);
        }
        self.file
            .stream
            .as_mut()
            .ok_or(INVALID)?
            .write_all(bytes)
            .map_err(|_| WRITE)?;
        self.offset += bytes.len() as u64;
        self.updated = Instant::now();
        Ok(())
    }
    fn seal(&mut self) -> Result<()> {
        if self.offset != self.size {
            return Err(INVALID);
        }
        self.file.close()
    }
}

#[tauri::command]
pub(crate) async fn begin_file(
    app: tauri::AppHandle,
    state: State<'_, Transfers>,
    name: String,
    size: u64,
) -> Result<String> {
    let dir = app
        .path()
        .app_cache_dir()
        .map_err(|_| WRITE)?
        .join("outgoing");
    fs::create_dir_all(&dir).map_err(|_| WRITE)?;
    let mut active = state.active.lock().map_err(|_| INVALID)?;
    if active
        .as_ref()
        .is_some_and(|f| f.updated.elapsed() < Duration::from_secs(120))
    {
        return Err("Another export is still being prepared.");
    }
    let file = Transfer::new(&dir, name, size)?;
    let id = file.id.clone();
    *active = Some(file);
    Ok(id)
}

// Desktop uses Tauri's binary body. Android's message pipe serializes
// typed arrays as JSON byte arrays. Bound both before allocating a copy.
#[tauri::command]
pub(crate) fn append_file(request: Request<'_>, state: State<'_, Transfers>) -> Result<()> {
    let header = |key: &str| {
        request
            .headers()
            .get(key)
            .and_then(|v| v.to_str().ok())
            .ok_or(INVALID)
    };
    let id = header("x-transfer")?;
    let offset = header("x-offset")?.parse().map_err(|_| INVALID)?;
    let fallback;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => bytes.as_slice(),
        InvokeBody::Json(serde_json::Value::Array(bytes)) if bytes.len() <= CHUNK => {
            fallback = bytes
                .iter()
                .map(|v| v.as_u64().and_then(|n| u8::try_from(n).ok()).ok_or(INVALID))
                .collect::<Result<Vec<_>>>()?;
            &fallback
        }
        _ => return Err(INVALID),
    };
    let mut active = state.active.lock().map_err(|_| INVALID)?;
    let file = active.as_mut().filter(|f| f.id == id).ok_or(INVALID)?;
    if let Err(e) = file.append(offset, bytes) {
        active.take();
        return Err(e);
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn cancel_file(state: State<'_, Transfers>, id: String) -> Result<()> {
    let mut active = state.active.lock().map_err(|_| INVALID)?;
    if active.as_ref().is_some_and(|f| f.id == id) {
        active.take();
    }
    Ok(())
}

#[tauri::command]
pub(crate) async fn finish_file(
    window: WebviewWindow,
    state: State<'_, Transfers>,
    id: String,
) -> Result<String> {
    let _guard = state.picker()?;
    let mut transfer = {
        let mut active = state.active.lock().map_err(|_| INVALID)?;
        if !active.as_ref().is_some_and(|f| f.id == id) {
            return Err(INVALID);
        }
        active.take().ok_or(INVALID)?
    };
    transfer.seal()?;
    #[cfg(any(windows, target_os = "macos"))]
    return tauri::async_runtime::spawn_blocking(move || desktop::save(&window, transfer))
        .await
        .map_err(|_| WRITE)?;
    #[cfg(target_os = "android")]
    {
        let response = crate::mobile(
            window.app_handle(),
            "exportFile",
            serde_json::json!({"token":id,"name":transfer.name,"size":transfer.size}),
        )
        .await
        .map_err(|_| WRITE)?;
        match response["status"].as_str() {
            Some(s @ ("saved" | "cancelled" | "sharing")) => Ok(s.to_owned()),
            _ => Err(WRITE),
        }
    }
    #[cfg(not(any(windows, target_os = "macos", target_os = "android")))]
    Err("File picker unavailable.")
}

#[tauri::command]
pub(crate) async fn open_backup(
    window: WebviewWindow,
    state: State<'_, Transfers>,
) -> Result<Option<String>> {
    let _guard = state.picker()?;
    #[cfg(any(windows, target_os = "macos"))]
    return tauri::async_runtime::spawn_blocking(move || desktop::read(&window))
        .await
        .map_err(|_| INVALID)?;
    #[cfg(target_os = "android")]
    {
        let response = crate::mobile(window.app_handle(), "openBackup", serde_json::json!({}))
            .await
            .map_err(|_| {
                "Cannot read this backup. Select a JSON file up to 2 MiB or paste its text."
            })?;
        if response["status"] == "cancelled" {
            return Ok(None);
        }
        response["text"]
            .as_str()
            .filter(|s| s.len() as u64 <= BACKUP)
            .map(|s| Some(s.to_owned()))
            .ok_or(INVALID)
    }
    #[cfg(not(any(windows, target_os = "macos", target_os = "android")))]
    Err("File picker unavailable.")
}

fn known_link(link: &str) -> bool {
    matches!(
        link,
        "https://jazzerthighs.github.io/stack-it-up/"
            | "https://github.com/JazzerThighs/stack-it-up"
            | "https://link.springer.com/article/10.1186/s10033-018-0269-7#Fig9"
    )
}
#[tauri::command]
pub(crate) async fn open_link(app: tauri::AppHandle, link: String) -> Result<()> {
    if !known_link(&link) {
        return Err("Unknown link.");
    }
    #[cfg(any(windows, target_os = "macos"))]
    {
        let _ = app;
        desktop::open(&link)
    }
    #[cfg(target_os = "android")]
    {
        crate::mobile(&app, "openLink", serde_json::json!({"url":link}))
            .await
            .map(|_| ())
    }
    #[cfg(not(any(windows, target_os = "macos", target_os = "android")))]
    Err("Browser unavailable.")
}
#[tauri::command]
pub(crate) async fn share_text(app: tauri::AppHandle, text: String) -> Result<()> {
    if text.is_empty() || text.len() > 256 * 1024 {
        return Err("Select and copy the text instead.");
    }
    #[cfg(target_os = "android")]
    return crate::mobile(&app, "shareText", serde_json::json!({"text":text}))
        .await
        .map(|_| ());
    #[cfg(not(target_os = "android"))]
    {
        let _ = app;
        Err("Use Copy instead.")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounded_sequential_and_cleanup() {
        let dir = std::env::temp_dir();
        let mut t = Transfer::new(&dir, "a.glb".into(), CHUNK as u64 + 2).unwrap();
        let path = t.file.path.clone();
        assert!(t.append(1, &[1]).is_err());
        assert!(t.append(0, &vec![1; CHUNK + 1]).is_err());
        t.append(0, &vec![3; CHUNK]).unwrap();
        assert!(t.seal().is_err());
        assert!(t.append(0, &[1]).is_err());
        assert!(t.append(CHUNK as u64, &[1, 2, 3]).is_err());
        t.append(CHUNK as u64, &[4, 5]).unwrap();
        t.seal().unwrap();
        assert_eq!(&fs::read(&path).unwrap()[CHUNK..], &[4, 5]);
        drop(t);
        assert!(!path.exists());
        let partial = Transfer::new(&dir, "a.3mf".into(), 10).unwrap();
        let path = partial.file.path.clone();
        drop(partial);
        assert!(!path.exists());
    }
    #[test]
    fn limit_paths_and_destinations() {
        for name in [
            "../escape.glb",
            "a.html",
            "c:\\a.json",
            "a.b.glb",
            "a.json:stream",
            "a/aa.3mf",
        ] {
            assert!(validate(name, 32).is_err());
        }
        assert!(validate("backup.json", LIMIT + 1).is_err());
        assert!(known_link("https://github.com/JazzerThighs/stack-it-up"));
        assert!(!known_link(
            "https://github.com/JazzerThighs/stack-it-up/other"
        ));
        assert!(!known_link("file:///example"));
        let state = Transfers::default();
        let guard = state.picker().unwrap();
        assert!(state.picker().is_err());
        drop(guard);
        assert!(state.picker().is_ok());
    }
}

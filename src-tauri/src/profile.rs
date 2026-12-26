//! All profile paths are owned by the host. A failed replacement can only
//! affect the inactive generation. The previous verified file stays readable.
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
};
use tauri::Manager;

type Values = BTreeMap<String, String>;
type Result<T> = std::result::Result<T, &'static str>;
const VERSION: u32 = 1;
const APP: &str = env!("CARGO_PKG_VERSION");
const MARKER: &str = "writer-version.txt";
const SNAPSHOT: &str = concat!("before-", env!("CARGO_PKG_VERSION"), ".json");
const MAX_SIZE: usize = 2 * 1024 * 1024;
const SLOTS: [&str; 2] = ["profile-0.json", "profile-1.json"];

fn allowed(key: &str) -> bool {
    let Some(name) = key.strip_prefix("stack-it-up.") else {
        return false;
    };
    if let Some(session) = name.strip_prefix("session.") {
        return matches!(
            session.split_once('.'),
            Some(("game" | "free" | "family" | "solver", "0" | "1"))
        );
    }
    matches!(
        name,
        "saved-game.v1"
            | "last-screen.v1"
            | "palette"
            | "visual"
            | "view-appearance"
            | "controls"
            | "display"
            | "settling-orbit"
            | "next-game-pool"
            | "viewport"
            | "topout-new"
            | "explorer-preferences"
            | "family-inspect"
            | "family-demo.turn-ms"
            | "family-demo.spin-degrees"
            | "free-placement.settings.v1"
            | "free-placement.settings.v2"
    )
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Record {
    version: u32,
    revision: u64,
    values: Values,
    checksum: String,
}

#[derive(Serialize)]
pub(crate) struct Loaded {
    token: String,
    values: Values,
    recovered: bool,
    previous: bool,
}

fn digest(revision: u64, values: &Values) -> String {
    // Sorted keys keep the hash independent of JavaScript object order.
    let data = serde_json::to_vec(&(VERSION, revision, values)).unwrap();
    format!("{:x}", Sha256::digest(data))
}

fn validate(values: &Values) -> Result<()> {
    if values
        .iter()
        .any(|(k, v)| !allowed(k) || v.len() > 512 * 1024)
    {
        return Err("unsupported");
    }
    Ok(())
}

enum Slot {
    Missing,
    Damaged,
    Valid(Record),
}

fn read_slot(path: &Path) -> Result<Slot> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Slot::Missing),
        Err(_) => return Err("read"),
    };
    let mut bytes = Vec::new();
    file.take(MAX_SIZE as u64 + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| "read")?;
    if bytes.len() > MAX_SIZE {
        return Err("unsupported");
    }
    let Ok(json) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return Ok(Slot::Damaged);
    };
    // A valid newer format may have a different layout and checksum.
    if let Some(version) = json.get("version") {
        if version.as_u64() != Some(VERSION.into()) {
            return Err("unsupported");
        }
    }
    let Ok(record) = serde_json::from_value::<Record>(json) else {
        return Ok(Slot::Damaged);
    };
    if record.revision == 0 || digest(record.revision, &record.values) != record.checksum {
        return Ok(Slot::Damaged);
    }
    validate(&record.values)?;
    Ok(Slot::Valid(record))
}

fn current(dir: &Path) -> Result<(usize, Record, bool)> {
    let mut latest: Option<(usize, Record)> = None;
    let mut damaged = false;
    for (slot, name) in SLOTS.iter().enumerate() {
        match read_slot(&dir.join(name))? {
            Slot::Valid(record) => {
                if latest
                    .as_ref()
                    .is_none_or(|(_, old)| record.revision > old.revision)
                {
                    latest = Some((slot, record));
                }
            }
            Slot::Damaged => damaged = true,
            Slot::Missing => {}
        }
    }
    match latest {
        Some((slot, record)) => Ok((slot, record, damaged)),
        None if damaged => Err("damaged"),
        None => Ok((
            1,
            Record {
                version: VERSION,
                revision: 0,
                checksum: String::new(),
                values: Values::new(),
            },
            false,
        )),
    }
}

// Rust 1.91's File::try_lock returns Unsupported on Android. Bionic provides
// flock directly. Keep the lock on the same open file until the guard drops.
#[cfg(target_os = "android")]
fn try_profile_lock(file: &File) -> std::io::Result<()> {
    use std::os::fd::AsRawFd;
    loop {
        // SAFETY: the borrowed File owns a valid descriptor throughout this call.
        if unsafe { libc::flock(file.as_raw_fd(), libc::LOCK_EX | libc::LOCK_NB) } == 0 {
            return Ok(());
        }
        let error = std::io::Error::last_os_error();
        if error.kind() != ErrorKind::Interrupted {
            return Err(error);
        }
    }
}

#[cfg(not(target_os = "android"))]
fn try_profile_lock(file: &File) -> std::io::Result<()> {
    file.try_lock().map_err(Into::into)
}

fn lock(dir: &Path) -> Result<File> {
    fs::create_dir_all(dir).map_err(|_| "unavailable")?;
    let file = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(dir.join("profile.lock"))
        .map_err(|_| "unavailable")?;
    // OS lock releases on close or process death, even across app instances.
    try_profile_lock(&file).map_err(|error| match error.kind() {
        ErrorKind::WouldBlock => "busy",
        _ => "unavailable",
    })?;
    Ok(file)
}

fn release(text: &str) -> Result<[u32; 3]> {
    let mut parts = text.trim().split('.');
    let mut numbers = [0; 3];
    for number in &mut numbers {
        let component = parts.next().ok_or("unsupported")?;
        if !component.bytes().all(|c| c.is_ascii_digit()) {
            return Err("unsupported");
        }
        *number = component.parse().map_err(|_| "unsupported")?;
    }
    if parts.next().is_some() {
        return Err("unsupported");
    }
    Ok(numbers)
}

// Called under profile.lock. Publish the independent recovery copy before
// recording the new writer. An interruption between the renames is retryable.
fn prepare_upgrade(dir: &Path, record: &Record) -> Result<()> {
    let marker = dir.join(MARKER);
    match fs::read_to_string(&marker) {
        Ok(value) => match release(&value)?.cmp(&release(APP)?) {
            std::cmp::Ordering::Greater => return Err("unsupported"),
            std::cmp::Ordering::Equal => return Ok(()),
            std::cmp::Ordering::Less => {}
        },
        Err(e) if e.kind() == ErrorKind::NotFound => {}
        Err(_) => return Err("read"),
    }
    let staged = dir.join("upgrade-pending");
    let write = |data: &[u8]| -> Result<()> {
        let mut file = File::create(&staged).map_err(|_| "upgrade")?;
        file.write_all(data)
            .and_then(|_| file.sync_all())
            .map_err(|_| "upgrade")
    };
    if record.revision > 0 {
        let backup = dir.join(SNAPSHOT);
        let verified = |path: &Path| matches!(read_slot(path),Ok(Slot::Valid(copy)) if copy.checksum==record.checksum);
        if !backup.try_exists().map_err(|_| "upgrade")? {
            write(&serde_json::to_vec(record).map_err(|_| "upgrade")?)?;
            if !verified(&staged) {
                return Err("upgrade");
            }
            fs::rename(&staged, &backup).map_err(|_| "upgrade")?;
        }
        if !verified(&backup) {
            return Err("upgrade");
        }
    }
    write(APP.as_bytes())?;
    fs::rename(staged, marker).map_err(|_| "upgrade")?;
    #[cfg(unix)]
    File::open(dir)
        .and_then(|d| d.sync_all())
        .map_err(|_| "upgrade")?;
    Ok(())
}

fn load(dir: &Path) -> Result<Loaded> {
    let _guard = lock(dir)?;
    let (_, record, recovered) = current(dir)?;
    prepare_upgrade(dir, &record)?;
    Ok(Loaded {
        previous: dir.join(SNAPSHOT).is_file(),
        token: record.checksum,
        values: record.values,
        recovered,
    })
}

fn save(dir: &Path, expected: &str, values: Values) -> Result<String> {
    validate(&values)?;
    let _guard = lock(dir)?;
    let (active, old, _) = current(dir)?;
    prepare_upgrade(dir, &old)?;
    if old.checksum != expected {
        // A reply can be lost after the rename. Retrying the identical
        // snapshot is safe, but never let a stale writer replace other edits.
        if old.revision > 0 && old.values == values {
            return Ok(old.checksum);
        }
        return Err("changed");
    }
    if old.revision > 0 && old.values == values {
        return Ok(old.checksum);
    }
    let revision = old.revision.checked_add(1).ok_or("unsupported")?;
    let checksum = digest(revision, &values);
    let record = Record {
        version: VERSION,
        revision,
        values,
        checksum: checksum.clone(),
    };
    let bytes = serde_json::to_vec(&record).map_err(|_| "write")?;
    if bytes.len() > MAX_SIZE {
        return Err("too-large");
    }
    let staged = dir.join("pending.json");
    let target = dir.join(SLOTS[1 - active]);
    {
        let mut file = File::create(&staged).map_err(|_| "write")?;
        file.write_all(&bytes)
            .and_then(|_| file.sync_all())
            .map_err(|_| "write")?;
    }
    if !matches!(read_slot(&staged)?,Slot::Valid(r) if r.checksum==checksum) {
        return Err("verification");
    }
    fs::rename(&staged, &target).map_err(|_| "write")?;
    #[cfg(unix)]
    File::open(dir)
        .and_then(|d| d.sync_all())
        .map_err(|_| "write")?;
    if !matches!(read_slot(&target)?,Slot::Valid(r) if r.checksum==checksum) {
        return Err("verification");
    }
    Ok(checksum)
}

fn profile_dir(app: &tauri::AppHandle) -> Result<PathBuf> {
    app.path()
        .app_local_data_dir()
        .map(|dir| dir.join("profile"))
        .map_err(|_| "unavailable")
}

// Device Checks shares the game's app ID. Exercise the real filesystem and
// lock, but never open, migrate or replace the player's profile.
fn check_storage(profile: &Path) -> Result<bool> {
    let dir = profile.with_file_name("profile-check");
    let prior = load(&dir)?;
    let key = "stack-it-up.last-screen.v1";
    let next = match prior.values.get(key).map(String::as_str) {
        None if prior.token.is_empty() => "game",
        Some("game") => "free",
        Some("free") => "game",
        _ => return Err("verification"),
    };
    let values = Values::from([(key.into(), next.into())]);
    let token = save(&dir, &prior.token, values.clone())?;
    let reopened = load(&dir)?;
    if reopened.token != token || reopened.values != values {
        return Err("verification");
    }
    Ok(!prior.token.is_empty())
}

#[tauri::command]
pub(crate) async fn check_profile_storage(app: tauri::AppHandle) -> Result<bool> {
    let dir = profile_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || check_storage(&dir))
        .await
        .map_err(|_| "verification")?
}

#[tauri::command]
pub(crate) async fn load_profile(app: tauri::AppHandle) -> Result<Loaded> {
    let dir = profile_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || load(&dir))
        .await
        .map_err(|_| "read")?
}

fn previous(dir: &Path) -> Result<Values> {
    let _guard = lock(dir)?;
    if let Slot::Valid(record) = read_slot(&dir.join(SNAPSHOT))? {
        Ok(record.values)
    } else {
        Err("damaged")
    }
}

#[tauri::command]
pub(crate) async fn previous_profile(app: tauri::AppHandle) -> Result<Values> {
    let dir = profile_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || previous(&dir))
        .await
        .map_err(|_| "read")?
}

#[tauri::command]
pub(crate) async fn save_profile(
    app: tauri::AppHandle,
    expected: String,
    values: Values,
) -> Result<String> {
    let dir = profile_dir(&app)?;
    tauri::async_runtime::spawn_blocking(move || save(&dir, &expected, values))
        .await
        .map_err(|_| "write")?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    struct Temp(PathBuf);
    impl Temp {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!(
                "stack-profile-{}-{}-{}",
                std::process::id(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_nanos(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir(&path).unwrap();
            Self(path)
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn values(value: &str) -> Values {
        Values::from([("stack-it-up.session.game.0".into(), value.into())])
    }
    #[test]
    fn diagnostic_reopens_separate_files() {
        let temp = Temp::new();
        let dir = temp.0.join("profile");
        assert_eq!(check_storage(&dir), Ok(false));
        assert!(!dir.exists());
        let token = save(&dir, "", values("player")).unwrap();
        let guard = lock(&dir).unwrap();
        assert_eq!(check_storage(&dir), Ok(true));
        drop(guard);
        assert_eq!(load(&dir).unwrap().token, token);
    }

    #[test]
    fn process_exit_releases_lock_and_preserves_all_modes() {
        const CHILD: &str = "STACK_IT_UP_PROFILE_TEST_CHILD";
        let mut expected = Values::from([("stack-it-up.last-screen.v1".into(), "solver".into())]);
        for mode in ["game", "free", "family", "solver"] {
            expected.insert(format!("stack-it-up.session.{mode}.0"), mode.into());
        }
        if std::env::var_os(CHILD).is_some() {
            let dir = std::env::current_dir().unwrap();
            save(&dir, "", expected).unwrap();
            // Exit with the next transaction still holding the lock. The OS
            // must release it even without a destructor or a pagehide event.
            std::mem::forget(lock(&dir).unwrap());
            return;
        }
        let temp = Temp::new();
        let child = std::process::Command::new(std::env::current_exe().unwrap())
            .current_dir(&temp.0)
            .env(CHILD, "1")
            .args([
                "--exact",
                "profile::tests::process_exit_releases_lock_and_preserves_all_modes",
            ])
            .output()
            .unwrap();
        assert!(child.status.success(), "{child:?}");
        let saved = load(&temp.0).unwrap();
        assert_eq!(saved.values, expected);
        assert!(save(&temp.0, &saved.token, values("next")).is_ok());
    }

    #[test]
    fn alternates_and_recovers_after_interruption() {
        let dir = Temp::new();
        let dir = &dir.0;
        assert!(load(dir).unwrap().token.is_empty());
        let one = save(dir, "", values("one")).unwrap();
        let two = save(dir, &one, values("two")).unwrap();
        assert_eq!(save(dir, &one, values("two")).unwrap(), two);
        assert_eq!(save(dir, &one, values("stale")), Err("changed"));
        fs::write(dir.join("pending.json"), b"partial").unwrap();
        assert_eq!(load(dir).unwrap().values, values("two"));
        let file = dir.join(SLOTS[1]);
        let changed = fs::read_to_string(&file).unwrap().replace("two", "bad");
        fs::write(file, changed).unwrap();
        let recovered = load(dir).unwrap();
        assert!(recovered.recovered);
        assert_eq!(recovered.token, one);
        assert_eq!(recovered.values, values("one"));
        save(dir, &one, values("three")).unwrap();
        assert_eq!(load(dir).unwrap().values, values("three"));
        assert!(!load(dir).unwrap().recovered);
    }
    #[test]
    fn failed_writes_and_unknown_formats_preserve_both_slots() {
        let dir = Temp::new();
        let dir = &dir.0;
        let token = save(dir, "", values("saved")).unwrap();
        let pending = dir.join("pending.json");
        fs::create_dir(&pending).unwrap();
        assert_eq!(save(dir, &token, values("blocked")), Err("write"));
        assert_eq!(load(dir).unwrap().values, values("saved"));
        let other = dir.join(SLOTS[1]);
        fs::write(&other, br#"{"version":2}"#).unwrap();
        assert_eq!(load(dir).err(), Some("unsupported"));
        assert_eq!(save(dir, &token, values("fresh")), Err("unsupported"));
        assert_eq!(fs::read(&other).unwrap(), br#"{"version":2}"#);
        fs::write(dir.join(SLOTS[0]), b"{").unwrap();
        fs::write(other, b"{").unwrap();
        assert_eq!(save(dir, "", values("fresh")), Err("damaged"));
    }
    #[test]
    fn upgrade_keeps_all_modes_after_both_generations_rotate() {
        let temp = Temp::new();
        let dir = &temp.0;
        let mut original = Values::new();
        for mode in ["game", "free", "family", "solver"] {
            original.insert(
                format!("stack-it-up.session.{mode}.0"),
                format!("checkpoint-{mode}"),
            );
        }
        let one = save(dir, "", original.clone()).unwrap();
        assert!(!load(dir).unwrap().previous);
        // 0.1.7 used the same envelope and had no writer marker.
        fs::remove_file(dir.join(MARKER)).unwrap();
        let upgraded = load(dir).unwrap();
        assert!(upgraded.previous);
        assert_eq!(upgraded.values, original);
        let two = save(dir, &one, values("next")).unwrap();
        let three = save(dir, &two, values("last")).unwrap();
        assert_eq!(previous(dir).unwrap(), original);
        assert_eq!(load(dir).unwrap().values, values("last"));
        save(dir, &three, previous(dir).unwrap()).unwrap();
        assert_eq!(load(dir).unwrap().values, original);
        fs::write(dir.join(SNAPSHOT), b"{").unwrap();
        assert_eq!(previous(dir), Err("damaged"));
        assert_eq!(load(dir).unwrap().values, original);
    }
    #[test]
    fn migration_fails_closed_and_retries_after_interruption() {
        let temp = Temp::new();
        let dir = &temp.0;
        let token = save(dir, "", values("old")).unwrap();
        let marker = dir.join(MARKER);
        fs::write(&marker, "0.1.7").unwrap();
        let staging = dir.join("upgrade-pending");
        fs::create_dir(&staging).unwrap();
        assert_eq!(save(dir, &token, values("new")), Err("upgrade"));
        assert_eq!(fs::read_to_string(&marker).unwrap(), "0.1.7");
        fs::remove_dir(staging).unwrap();
        // Simulate an exit after publishing the backup but before the marker.
        fs::copy(dir.join(SLOTS[0]), dir.join(SNAPSHOT)).unwrap();
        assert_eq!(load(dir).unwrap().token, token);
        assert_eq!(previous(dir).unwrap(), values("old"));
        for version in ["0.10.0", "1.0.0", "unrecognized"] {
            fs::write(&marker, version).unwrap();
            assert_eq!(load(dir).err(), Some("unsupported"));
            assert_eq!(save(dir, &token, values("new")), Err("unsupported"));
        }
        assert_eq!(current(dir).unwrap().1.values, values("old"));
    }
    #[test]
    fn scope_size_and_process_lock() {
        let dir = Temp::new();
        let dir = &dir.0;
        for key in [
            "../../other",
            "stack-it-up.bluetooth.macHistory",
            "stack-it-up.session.solver.2",
        ] {
            assert_eq!(
                save(dir, "", Values::from([(key.into(), "x".into())])),
                Err("unsupported")
            );
        }
        assert_eq!(
            save(dir, "", values(&"x".repeat(512 * 1024 + 1))),
            Err("unsupported")
        );
        let guard = lock(dir).unwrap();
        assert_eq!(save(dir, "", values("blocked")), Err("busy"));
        drop(guard);
        assert!(save(dir, "", values("ok")).is_ok());
    }
}

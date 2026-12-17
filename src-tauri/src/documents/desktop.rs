use super::*;
use std::io::Read;

#[cfg(windows)]
fn choose(window: &WebviewWindow, name: Option<&str>, ext: &str) -> Result<Option<PathBuf>> {
    use std::{ffi::OsString, os::windows::ffi::OsStringExt};
    use windows_sys::Win32::UI::Controls::Dialogs::*;
    let mut buf = vec![0u16; 32768];
    for (out, c) in buf.iter_mut().zip(name.unwrap_or("").encode_utf16()) {
        *out = c;
    }
    let filter: Vec<_> = format!("{} (*.{ext})\0*.{ext}\0\0", ext.to_ascii_uppercase())
        .encode_utf16()
        .collect();
    let default_ext: Vec<_> = ext.encode_utf16().chain([0]).collect();
    let mut data = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: window.hwnd().map_err(|_| "Window unavailable.")?.0,
        lpstrFile: buf.as_mut_ptr(),
        nMaxFile: buf.len() as u32,
        lpstrFilter: filter.as_ptr(),
        nFilterIndex: 1,
        lpstrDefExt: default_ext.as_ptr(),
        Flags: OFN_EXPLORER
            | OFN_NOCHANGEDIR
            | OFN_PATHMUSTEXIST
            | OFN_HIDEREADONLY
            | if name.is_some() {
                OFN_OVERWRITEPROMPT
            } else {
                OFN_FILEMUSTEXIST
            },
        ..Default::default()
    };
    // The owner and every UTF-16 buffer remain live for the entire modal call.
    unsafe {
        let ok = if name.is_some() {
            GetSaveFileNameW(&mut data)
        } else {
            GetOpenFileNameW(&mut data)
        };
        if ok == 0 {
            return if CommDlgExtendedError() == 0 {
                Ok(None)
            } else {
                Err("Could not open the document dialog.")
            };
        }
    }
    let n = buf.iter().position(|c| *c == 0).ok_or(INVALID)?;
    Ok(Some(OsString::from_wide(&buf[..n]).into()))
}

#[cfg(target_os = "macos")]
fn choose(_: &WebviewWindow, name: Option<&str>, _: &str) -> Result<Option<PathBuf>> {
    // Constant scripts, with the suggested filename supplied as a separate argument.
    let action = if name.is_some() {
        "choose file name with prompt \"Save Stack It Up export\" default name (item 1 of argv)"
    } else {
        "choose file of type {\"public.json\"} with prompt \"Open Stack It Up backup\""
    };
    let script=format!("on run argv\ntry\nreturn POSIX path of ({action})\non error number -128\nreturn \"\"\nend try\nend run");
    let result = std::process::Command::new("/usr/bin/osascript")
        .arg("-e")
        .arg(script)
        .arg("--")
        .args(name)
        .output()
        .map_err(|_| INVALID)?;
    if !result.status.success() {
        return Err("Could not open the document dialog.");
    }
    let output = String::from_utf8(result.stdout).map_err(|_| INVALID)?;
    let path = output.strip_suffix('\n').ok_or(INVALID)?;
    Ok((!path.is_empty()).then(|| path.into()))
}

fn check_ext(path: &Path, ext: &str) -> Result<()> {
    if !path
        .extension()
        .and_then(|v| v.to_str())
        .is_some_and(|x| x.eq_ignore_ascii_case(ext))
    {
        return Err("Keep the suggested filename extension.");
    }
    Ok(())
}
fn commit(path: &Path, transfer: &Transfer) -> Result<()> {
    let dir = path.parent().ok_or(INVALID)?;
    // A disk-full or copy failure must leave an existing destination untouched.
    let mut temp = Temporary::new(dir, &transfer.id)?;
    let mut reader = File::open(&transfer.file.path).map_err(|_| WRITE)?;
    let n = std::io::copy(&mut reader, temp.stream.as_mut().ok_or(INVALID)?).map_err(|_| WRITE)?;
    if n != transfer.size {
        return Err(WRITE);
    }
    temp.close()?;
    fs::rename(&temp.path, path).map_err(|_| WRITE)
}
pub(super) fn save(window: &WebviewWindow, transfer: Transfer) -> Result<String> {
    let ext = transfer.name.rsplit_once('.').ok_or(INVALID)?.1;
    let Some(path) = choose(window, Some(&transfer.name), ext)? else {
        return Ok("cancelled".into());
    };
    check_ext(&path, ext)?;
    commit(&path, &transfer)?;
    Ok("saved".into())
}
pub(super) fn read(window: &WebviewWindow) -> Result<Option<String>> {
    let Some(path) = choose(window, None, "json")? else {
        return Ok(None);
    };
    check_ext(&path, "json")?;
    let mut text = String::new();
    File::open(path)
        .and_then(|f| f.take(BACKUP + 1).read_to_string(&mut text))
        .map_err(|_| "Cannot read JSON backup.")?;
    if text.len() as u64 > BACKUP {
        return Err("Backup exceeds 2 MiB.");
    }
    Ok(Some(text))
}
#[cfg(windows)]
pub(super) fn open(url: &str) -> Result<()> {
    use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
    let link: Vec<u16> = url.encode_utf16().chain([0]).collect();
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            std::ptr::null(),
            link.as_ptr(),
            std::ptr::null(),
            std::ptr::null(),
            SW_SHOWNORMAL,
        )
    };
    if result as usize <= 32 {
        return Err("Could not open your browser.");
    }
    Ok(())
}
#[cfg(target_os = "macos")]
pub(super) fn open(url: &str) -> Result<()> {
    std::process::Command::new("/usr/bin/open")
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|_| "Could not open your browser.")
}

#[cfg(test)]
#[test]
fn replacement_survives_short_copy() {
    let root = std::env::temp_dir();
    let mut t = Transfer::new(&root, "test.glb".into(), 4).unwrap();
    let dir = root.join(format!("stack-test-{}", t.id));
    fs::create_dir(&dir).unwrap();
    let path = dir.join("copy.glb");
    fs::write(&path, b"old").unwrap();
    t.append(0, b"ne").unwrap();
    assert!(commit(&path, &t).is_err());
    assert_eq!(fs::read(&path).unwrap(), b"old");
    t.append(2, b"w!").unwrap();
    t.seal().unwrap();
    commit(&path, &t).unwrap();
    assert_eq!(fs::read(&path).unwrap(), b"new!");
    fs::remove_file(path).unwrap();
    fs::remove_dir(dir).unwrap();
}

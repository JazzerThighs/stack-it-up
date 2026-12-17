//! Point samples taken on demand. The host process and WebView renderer may
//! be separate processes. Never present this as total GPU or WebView memory.
use serde_json::{json, Value};

#[cfg(windows)]
fn desktop_sample() -> Value {
    use windows_sys::Win32::System::{
        Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS},
        ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS},
        Threading::GetCurrentProcess,
    };
    let mut sample = json!({"os":"Windows"});
    let mut memory = PROCESS_MEMORY_COUNTERS::default();
    let size = std::mem::size_of_val(&memory) as u32;
    memory.cb = size;
    let mut power = SYSTEM_POWER_STATUS::default();
    // SAFETY: both output structures and their full lengths are valid for the
    // duration of the calls. The pseudo-handle belongs to the current process.
    unsafe {
        if GetProcessMemoryInfo(GetCurrentProcess(), &mut memory, size) != 0 {
            sample["hostResidentBytes"] = json!(memory.WorkingSetSize);
            sample["hostPeakResidentBytes"] = json!(memory.PeakWorkingSetSize);
        }
        if GetSystemPowerStatus(&mut power) != 0 {
            if power.ACLineStatus <= 1 {
                sample["onAC"] = json!(power.ACLineStatus == 1);
            }
            if power.BatteryLifePercent <= 100 {
                sample["batteryPercent"] = json!(power.BatteryLifePercent);
            }
            sample["powerSaver"] = json!(power.SystemStatusFlag == 1);
        }
    }
    sample
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
pub(crate) async fn device_sample() -> Value {
    #[cfg(windows)]
    return desktop_sample();
    #[cfg(not(windows))]
    json!({"os":std::env::consts::OS})
}

#[cfg(any(target_os = "android", test))]
fn resident_bytes(status: &str, field: &str) -> Option<u64> {
    let mut values = status
        .lines()
        .find_map(|line| line.strip_prefix(field))?
        .split_whitespace();
    let kb = values.next()?.parse::<u64>().ok()?;
    if values.next()? != "kB" {
        return None;
    }
    kb.checked_mul(1024)
}

#[cfg(target_os = "android")]
#[tauri::command]
pub(crate) async fn device_sample(window: tauri::WebviewWindow) -> Value {
    use jni::objects::JString;
    use std::{sync::mpsc, time::Duration};
    let (send, receive) = mpsc::channel();
    // Activity and JNI references stay on the WebView thread. The bounded
    // wait and the read of this process's own memory run off that thread.
    let _ = window.with_webview(move |webview| {
        webview.jni_handle().exec(move |env, activity, _| {
            let value = env
                .call_method(activity, "performanceSample", "()Ljava/lang/String;", &[])
                .and_then(|value| value.l())
                .and_then(|value| {
                    let string = JString::from(value);
                    let text: String = env.get_string(&string)?.into();
                    Ok(text)
                });
            if value.is_err() {
                let _ = env.exception_clear();
            }
            let _ = send.send(value.ok());
        });
    });
    tauri::async_runtime::spawn_blocking(move || {
        let mut sample: Value = receive
            .recv_timeout(Duration::from_secs(2))
            .ok()
            .flatten()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_else(|| json!({"os":"Android"}));
        if let Ok(status) = std::fs::read_to_string("/proc/self/status") {
            sample["hostResidentBytes"] = json!(resident_bytes(&status, "VmRSS:"));
            sample["hostPeakResidentBytes"] = json!(resident_bytes(&status, "VmHWM:"));
        }
        sample
    })
    .await
    .unwrap_or(Value::Null)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn android_resident_memory_units() {
        let status = "VmHWM:\t40 kB\nVmRSS:\t30 kB\n";
        assert_eq!(resident_bytes(status, "VmRSS:"), Some(30720));
        assert_eq!(resident_bytes(status, "VmHWM:"), Some(40960));
        assert_eq!(resident_bytes("VmRSS: 12 B", "VmRSS:"), None);
        assert_eq!(resident_bytes("", "VmHWM:"), None);
    }

    #[cfg(windows)]
    #[test]
    fn measures_only_the_current_host() {
        let sample = desktop_sample();
        let rss = sample["hostResidentBytes"].as_u64().unwrap();
        assert!(rss > 0);
        assert!(sample["hostPeakResidentBytes"].as_u64().unwrap() >= rss);
    }
}

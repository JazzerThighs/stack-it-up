use tauri::Url;
mod cube;
mod documents;
mod performance;
mod profile;

fn local_navigation(url: &Url) -> bool {
    match (url.scheme(), url.host_str(), url.port()) {
        ("tauri", Some("localhost"), None) | ("https", Some("tauri.localhost"), None) => true,
        // Tauri's built-in development server. Embedded builds use packaged assets.
        ("http", Some("localhost" | "127.0.0.1" | "[::1]"), Some(_)) => cfg!(dev),
        _ => false,
    }
}

fn context() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().manage(documents::Transfers::default());
    #[cfg(windows)]
    let builder = builder.manage(cube::windows::Radio::default());
    #[cfg(target_os = "android")]
    let builder = builder.plugin(
        tauri::plugin::Builder::<tauri::Wry>::new("stack-devices")
            .setup(|app, api| {
                use tauri::Manager;
                app.manage(api.register_android_plugin(
                    "io.github.jazzerthighs.stackitup",
                    "DevicesPlugin",
                )?);
                Ok(())
            })
            .build(),
    );
    builder
        .invoke_handler(tauri::generate_handler![
            device_features,
            documents::begin_file,
            documents::append_file,
            documents::finish_file,
            documents::cancel_file,
            documents::open_backup,
            documents::open_link,
            documents::share_text,
            cube::cube_scan,
            cube::cube_connect,
            cube::cube_write,
            cube::cube_close,
            performance::device_sample,
            profile::check_profile_storage,
            profile::load_profile,
            profile::previous_profile,
            profile::save_profile
        ])
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("local-navigation")
                .on_navigation(|_, url| local_navigation(url))
                .build(),
        )
        .run(context())
        .expect("Could not start Stack It Up");
}

#[tauri::command]
fn device_features() -> serde_json::Value {
    serde_json::json!({
        "documents": cfg!(any(windows, target_os="macos", target_os="android")),
        "share": cfg!(target_os="android"),
        "smartcube": cfg!(any(windows, target_os="android")),
    })
}

#[cfg(target_os = "android")]
async fn mobile(
    app: &tauri::AppHandle,
    command: &str,
    args: serde_json::Value,
) -> Result<serde_json::Value, &'static str> {
    use tauri::Manager;
    app.state::<tauri::plugin::PluginHandle<tauri::Wry>>()
        .run_mobile_plugin_async(command, args)
        .await
        .map_err(|_| "Device operation failed.")
}

#[cfg(test)]
mod tests {
    use super::*;

    // Exercise the real embedded asset provider without requiring a desktop session.
    // Tauri injects CSP nonces into HTML, so only compare the other assets byte for byte.
    #[cfg(not(dev))]
    #[test]
    fn packaged_assets_match_release() {
        use std::{fs, path::Path};
        use tauri::utils::assets::AssetKey;

        let context = context();
        let dist = Path::new(env!("CARGO_MANIFEST_DIR")).join("../dist");
        let mut pending = vec![dist.clone()];
        let mut checked = 0;
        while let Some(dir) = pending.pop() {
            for entry in fs::read_dir(&dir).unwrap() {
                let file = entry.unwrap().path();
                if file.is_dir() {
                    pending.push(file);
                    continue;
                }
                let name = file
                    .strip_prefix(&dist)
                    .unwrap()
                    .to_str()
                    .unwrap()
                    .replace('\\', "/");
                if name == ".nojekyll" || name.ends_with("/.nojekyll") {
                    continue;
                }
                let packed = context
                    .assets()
                    .get(&AssetKey::from(name.as_str()))
                    .unwrap_or_else(|| panic!("Missing embedded asset {name}"));
                if name.ends_with(".html") {
                    let html = std::str::from_utf8(packed.as_ref()).unwrap();
                    assert!(html.contains("<script"), "Missing entry script in {name}");
                } else {
                    assert!(
                        packed.as_ref() == fs::read(&file).unwrap(),
                        "Changed bytes in {name}"
                    );
                }
                checked += 1;
            }
        }
        assert!(checked > 0);
        println!("Checked {checked} embedded assets against dist");
    }

    #[test]
    fn only_local_app_origins() {
        for source in ["https://tauri.localhost/", "tauri://localhost/index.html"] {
            assert!(local_navigation(&Url::parse(source).unwrap()));
        }
        for source in [
            "https://tauri.localhost.example.org/",
            "https://tauri.localhost:8000/",
            "https://tauri.localhost@example.org/",
            "file:///index.html",
            "https://example.org/",
        ] {
            assert!(!local_navigation(&Url::parse(source).unwrap()));
        }
        assert_eq!(
            local_navigation(&Url::parse("http://127.0.0.1:1430/").unwrap()),
            cfg!(dev)
        );
    }
}

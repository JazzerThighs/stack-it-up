use tauri::Url;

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
    tauri::Builder::default()
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("local-navigation")
                .on_navigation(|_, url| local_navigation(url))
                .build(),
        )
        .run(context())
        .expect("Could not start Stack It Up");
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

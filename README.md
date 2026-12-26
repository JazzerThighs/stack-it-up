# Stack It Up standalone

Stack It Up is an offline puzzle app. One codebase, `stack-it-up-app`, serves **Windows, macOS and Android**. **iOS is planned for later.** Windows x64 and Android arm64 have local previews. The first Mac build is pending. See [native setup and commands](STANDALONE.md), [the implementation plan](docs/STANDALONE_APP_PLAN.md) and [device checks](tests/app/DEVICE_CHECKS.md).

The installed version opens Family Explorer on first launch and remembers the last screen that opened successfully. Each of the four screens restores its own position when local storage is available. If the packing catalog cannot load, choose **Retry loading packings** or open either game.

**Android 0.1.12** fixes the profile lock that prevented the app from saving positions and preferences. If the old app is still open with progress you want to keep, [save a JSON backup](STANDALONE.md#backup-and-restore) before [updating in place](STANDALONE.md#update-the-phone-preview).

**0.1.11** - Select **Connect** and choose your smartcube. [Bluetooth controls](docs/BLUETOOTH.md) adapt to the available sensors. Turn-only cubes can play after U/F/R calibration. The [compatibility record](docs/SMARTCUBE_PROTOCOLS.md) distinguishes recorded data, synthetic tests and physical checks.

**0.1.10** — The center and the six outer cubes have [independent appearance settings](docs/SETTINGS_DEFAULTS.md). Find grid and control visibility under **Cube Appearances → Family Explorer outer cubes**. Hover, focus or tap **(?)** beside a setting to see its [ID and default field](docs/SETTING_IDS.md).

**0.1.9** — The [board and controls](STANDALONE.md#layout-and-input-in-019) adapt when you rotate a phone or resize a window. An interrupted drag leaves the puzzle at its last committed position. In Family Explorer, choose **Explode → Sets 1–6** to reach a piece hidden behind the cube.

**Packaging in 0.1.8** — [Versioned previews](STANDALONE.md#packaging-and-recovery-in-018) include a Windows installer, a portable EXE and the Android update. After an upgrade from a native profile, use **Settings → Backup & restore → Before update** to review the previous positions. See [updating and recovery](docs/RELEASE.md) before switching between portable and installed apps.

**Files and cube input in 0.1.7** — Windows and Android previews include [native file pickers](STANDALONE.md#files-and-sharing), Android sharing and [smartcube input](docs/BLUETOOTH.md). A player [confirmed a connection on Android](tests/app/DEVICE_CHECKS.md#mobile-feedback-and-smartcube-compatibility). [M8](docs/STANDALONE_APP_PLAN.md#m8-broader-bluetooth-smartcube-support) tracks additional hardware checks.

**Performance in 0.1.6** — [Device performance](STANDALONE.md#device-performance) adds local quality controls, live session measurements and a repeatable offline benchmark. Inactive packing views release their geometry workers while keeping their positions and uploaded meshes.

**Saves in 0.1.5** — The installed app keeps two native save generations. [Backup & restore](STANDALONE.md#backup-and-restore) transfers settings and saved positions across all four modes. See the [upgrade checks](tests/app/DEVICE_CHECKS.md#native-profiles-in-015) for what still needs testing on a device.

The 0.1.0 previews passed the [portable Windows test](tests/app/DEVICE_CHECKS.md#windows-portable-game) and the [Android phone check](tests/app/DEVICE_CHECKS.md#android-phone). The user also reported success with [Android 0.1.1](tests/app/DEVICE_CHECKS.md#check-the-011-update). Version 0.1.2 uses the cube from **family 2570, line 1597286** as its logo. Tap the cube beside the title to open the QR codes. See the [logo checks](tests/app/DEVICE_CHECKS.md#check-the-012-logo). The Windows installer still needs its own offline test.

## Explore the four screens

Use the screen menu beside the title to explore the 3×3×3 puzzle, find paths between packings or play either game. The initial reference packing is **family 562, source line 50152**.

| Screen | What to try first |
| --- | --- |
| [Tetracube Packing Family Explorer](docs/EXPLORER.md) | Turn a layer and watch which of the six physical sets still form tetracubes. **Choose packing** filters the catalog. **Explode** separates the six sets around the working cube. |
| [A to B Solver](docs/EXPLORER.md) | In **Choose packing**, select **Random pair in same family**. Turn Start to match Target or choose **Demonstrate path** for a verified sequence. The path may be longer than the shortest solution. |
| [Stack It Up Game](docs/GAMEPLAY_RULES.md) | Turn layers to assemble the **Build** piece in empty stack cells. A single valid placement locks automatically. Preview and select a placement if several fit. |
| [Free Placement Game](docs/GAMEPLAY_RULES.md) | Switch between **Rotation** and **Translation**, use the ghost to aim, then select **Place piece**. The stack clears completed planes. |

## Controls and settings

- With the default mouse bindings, drag a sticker to turn a layer. Right-drag or drag the background to orbit. In Free Placement, dragging on the cube manipulates the active piece. In Solver, dragging Target changes the view.
- In Stack It Up or on a focused interactive packing canvas, use **U D F B L R** for faces and **M E S** for slices. Shift reverses a key turn. In either game **C** uses Hold. In Stack It Up **Ctrl+Z** or **Cmd+Z** requests Undo.
- **Facemaps** show six faces and three middle slices in both games and Family Explorer. **Split Stack** separates the active and placed pieces in the games. Each game has its own compact HUD switch.
- The gear opens shared settings. **Cube Appearances** has seven profiles, including separate controls for reconstructed pieces and exploded outer cubes. The Bluetooth shortcut opens connection and calibration. **Reset Graphics** recovers the display without starting a new puzzle.
- Use **Share / load state** for a Stack It Up game. For a catalog puzzle, keep the dataset name and source line. A GLB or 3MF captures geometry. Each serves a different purpose.

## Moving from the website

The legacy site will retire separately. Before it closes, use **Share / load state** in the browser to copy your Stack It Up game. Keep the text until you have loaded and checked the position in the app. For a catalog puzzle, record the dataset and source line. Other modes and preferences do not transfer automatically.

## Preview the interface locally

The installed apps bundle the frontend and catalog. Developers can run that same frontend in a local browser for testing. This checkout publishes no website.

From a source checkout, use Node.js 22 or newer, Rust with the `wasm32-unknown-unknown` target and 7-Zip. The validation workflow uses Node 22 and Rust 1.91.1. See [setup and troubleshooting](docs/DEVELOPMENT.md) for archive extraction and browser requirements.

```powershell
npm ci --ignore-scripts
rustup target add wasm32-unknown-unknown
npm run build
npm start
```

Open [the local app](http://127.0.0.1:4173/) or [standalone Explorer](http://127.0.0.1:4173/explorer/index.html). Serve over HTTP so modules, workers, Wasm and the data index can load. `npm start` serves the last build. Rebuild after source changes. On Windows, `.\start.ps1` builds, opens the default local address and starts the server.

If a portable archive already contains `dist/build-info.json`, Node alone can serve that copy with `node tools/serve.mjs`. A fresh Git checkout needs a build. The build packages the local [tetracubes-v2 dataset](data/README.md) of **1,871,891 packings in 2,605 families**. The [local Classic preview](http://127.0.0.1:4173/?packings=classic) restricts that same catalog to planar pieces.

## Check the build

```powershell
npm test
npm run test:browser
```

`npm test` builds first and runs the [aggregate manifest](tools/test-suites.json). The separate browser command uses installed Chrome or Edge against the finished build. The [Windows workflow](.github/workflows/validate-app.yml) checks the app, tests the native host and builds a debug executable. It has no deployment job. See [development](docs/DEVELOPMENT.md) for focused checks, CI reproduction, packaging and how to diagnose failures.

## Documentation

| Goal | Guide |
| --- | --- |
| Learn the games and understand clears, gravity, releases and top-out | [Gameplay rules](docs/GAMEPLAY_RULES.md) |
| Browse, lock and repack sets or solve a pair | [Explorer and Solver](docs/EXPLORER.md) · [Retained shapes](docs/RetainedShapes.md) |
| Connect a cube, calibrate it and inspect gestures | [Bluetooth controls](docs/BLUETOOTH.md) |
| Change defaults, palettes, shaders or outlines | [Settings and appearance](docs/SETTINGS_DEFAULTS.md) · [Setting IDs and control inventory](docs/SETTING_IDS.md) |
| Export a display model or a turning puzzle | [GLB and 3MF](docs/MODEL_EXPORT.md) · [Mechanism attribution](web/vendor/cube-mechanism/SOURCE.md) |
| Locate code, tests, generators and compatibility boundaries | [Agent guide](AGENTS.md) · [Development](docs/DEVELOPMENT.md) · [Architecture](docs/ARCHITECTURE.md) · [Wasm and saves](docs/ABI.md) |
| Check delivery status, constraints and outstanding validation | [Implementation plan](docs/IMPLEMENTATION_PLAN.md) · [Settings refactor](docs/SETTINGS_REFACTOR_PLAN.md) · [Maintenance](docs/MAINTENANCE_NOTES.md) |
| Work with piece IDs, the archive or offline analysis | [3D catalog and migration](docs/3d-implementation.md) · [Data sources](data/README.md) · [Packing clues](tools/packing-clues/README.md) |
| Measure performance or trace an older implementation | [Browser benchmark](docs/performance/BROWSER_BENCHMARK.md) · [Rendering audit](docs/performance/RENDERING_AUDIT.md) · [Legacy Explorer](web/explorer/legacy/README.md) |

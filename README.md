# Stack It Up

[Open Stack It Up](https://jazzerthighs.github.io/stack-it-up/) to explore a 3×3×3 twisty puzzle, find paths between packings or play either of two games. The app opens in Family Explorer at the official reference packing, **family 562, source line 50152**. The screen menu beside the title switches between four screens.

| Screen | What to try first |
| --- | --- |
| [Tetracube Packing Family Explorer](https://jazzerthighs.github.io/stack-it-up/) | Turn a layer and watch which of the six physical sets still form tetracubes. **Choose packing** filters the catalog. **Explode** separates the six sets around the working cube. |
| [A to B Solver](https://jazzerthighs.github.io/stack-it-up/#solver) | In **Choose packing**, select **Random pair in same family**. Turn Start to match Target or choose **Demonstrate path** for a verified sequence. The path may be longer than the shortest solution. |
| [Stack It Up Game](https://jazzerthighs.github.io/stack-it-up/#game) | Turn layers to assemble the **Build** piece in empty stack cells. A single valid placement locks automatically. Preview and select a placement if several fit. |
| [Free Placement Game](https://jazzerthighs.github.io/stack-it-up/#free-placement) | Switch between **Rotation** and **Translation**, use the ghost to aim, then select **Place piece**. The stack clears completed planes. |

## Controls and settings

- With the default mouse bindings, drag a sticker to turn a layer. Right-drag or drag the background to orbit. In Free Placement, dragging on the cube manipulates the active piece. In Solver, dragging Target changes the view.
- In Stack It Up or on a focused interactive packing canvas, use **U D F B L R** for faces and **M E S** for slices. Shift reverses a key turn. In either game **C** uses Hold. In Stack It Up **Ctrl+Z** or **Cmd+Z** requests Undo.
- **Facemaps** show six faces and three middle slices in both games and Family Explorer. **Split Stack** separates the active and placed pieces in the games. Each game has its own compact HUD switch.
- The gear opens shared settings. **Cube Appearances** has seven profiles, including separate controls for reconstructed pieces and exploded outer cubes. The Bluetooth shortcut opens connection and calibration. **Reset Graphics** recovers the display without starting a new puzzle.
- Use **Share / load state** for a Stack It Up game. For a catalog puzzle, keep the dataset name and source line. A GLB or 3MF captures geometry. Each serves a different purpose.

## Run locally

From a source checkout, use Node.js 22 or newer, Rust with the `wasm32-unknown-unknown` target and 7-Zip. The Pages build uses Node 22 and Rust 1.91.1. See [setup and troubleshooting](docs/DEVELOPMENT.md) for archive extraction and browser requirements.

```powershell
npm ci --ignore-scripts
rustup target add wasm32-unknown-unknown
npm run build
npm start
```

Open [the local app](http://127.0.0.1:4173/) or [standalone Explorer](http://127.0.0.1:4173/explorer/index.html). Serve over HTTP so modules, workers, Wasm and the data index can load. `npm start` serves the last build. Rebuild after source changes. On Windows, `.\start.ps1` builds, opens the default local address and starts the server.

If a portable archive already contains `dist/build-info.json`, Node alone can serve that copy with `node tools/serve.mjs`. A fresh Git checkout needs a build. The build packages the local [tetracubes-v2 dataset](data/README.md) of **1,871,891 packings in 2,605 families**. [Classic](https://jazzerthighs.github.io/stack-it-up/?packings=classic) restricts that same catalog to planar pieces.

## Check and deploy

```powershell
npm test
npm run test:browser
```

`npm test` builds first and runs the [aggregate manifest](tools/test-suites.json). The separate browser command uses installed Chrome or Edge against the finished build. The [Pages workflow](.github/workflows/pages.yml) has its own selection of checks and deploys `dist/` on successful main pushes or manual runs. See [development](docs/DEVELOPMENT.md) for focused checks, CI reproduction, packaging and how to diagnose failures.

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

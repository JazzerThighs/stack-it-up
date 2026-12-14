# Archived AnimCubeJS Explorer

[AnimCube3.js](../AnimCube3.js) is the preserved third-party renderer. [animcube-explorer.js](animcube-explorer.js) records the earlier integration, with its facelet mapping, piece tracking and Three.js Jelly view. Keep this pair as historical reference. The release copies the web tree, but the active entry points do not start this renderer.

For the current WebGL 2 Explorer, start at [script.js](../script.js) and [spatial-explorer.js](../spatial-explorer.js). [model.js](../model.js) rotates catalog coordinates into display space. [cube-view.js](../cube-view.js) owns the interactive view. The old facelet debug area is hidden. Use [Choose packing and the family status](../../../docs/EXPLORER.md) to inspect a source line, masks and detected shapes.

The active catalog uses [tetracubes-v2](../../../data/README.md). Historical source-line numbers and color assignments in the archived integration belong to its own dataset.

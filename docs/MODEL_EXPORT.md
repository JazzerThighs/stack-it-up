# 3D model export

## Turning cube for printing

Open **Settings → Family Explorer & Solver → Export 3D model**. In the standalone Explorer, open **Settings → Export 3D model**. Choose an assembled width from 54 to 90 mm and the spacing between parts, then select **Download printable cube (.3mf)**. The default width is 60 mm.

Open the 3MF in a slicer. Its build plate contains one shaft core, six centers, twelve edges and eight corners. Each object carries the position and material color of the current cube in the active game, Family Explorer or selected Solver view. Empty game cells print as neutral cubies. The file includes an assembly map and hardware instructions in `Metadata/assembly.txt` and `Metadata/assembly.html`, accessible by opening the 3MF as a ZIP archive. Budget six M3 × 12 mm socket-head screws, an M3 tap, and removable supports for overhangs. Physical fit has yet to be tested on a printer.

For a single-color puzzle, select **Angular (Tengen)** and whole tetracubes. Use **Lock shapes** before turning the cube to keep the starter's cut surfaces. A join within a piece has a narrow turning seam, while bevels separate different pieces. The assembly map lists the face directions corresponding to the original plate's +X, +Y and +Z so you can orient asymmetric parts.

The exporter cuts the settled triangle mesh into individual cubies and fits their bounding boxes to the assembled width with 1 mm between neighboring boxes. This normalizes display sizing for printing. The spacing control only changes the distance between parts on the build plate. Camera rotation, lighting and overlays are omitted. At overlaps, the active cubie supplies the shape and color.

The inside of each cubie is trimmed perpendicular to its direction from the core. The exporter stitches the trimmed surface to the captured foot and cuts the center screw access through the original face. The 60 mm design has an approximately 8.5 mm diameter corner neck. A disconnected glyph, deep recess or unusual solid may leave too little material for a closed mounting ring. In this case the exporter resamples the triangle volume and adds internal support. The assembly guide identifies those cells. Check small details in the slicer before printing.

The bundled parametric mechanism adapts the center shaft and captured feet illustrated by Zeng et al. The source, license and local changes are documented alongside the dependency. [Published schematic](https://doi.org/10.1186/s10033-018-0269-7) · [Design attribution](../web/vendor/cube-mechanism/SOURCE.md)

## Family Explorer display model

Open **Export 3D model** in settings, set the nominal three-cell grid width in millimetres (60 by default), then choose **Download Family Explorer GLB**. The assembled cube remains centered at the origin, with glTF's metre units. Rounded surfaces and gaps can make its actual bounds smaller than the nominal grid width.

The glTF 2.0 binary file contains triangle positions, normalized surface normals, linear vertex colors, an opaque nonmetallic material, and named objects grouped by physical piece ID. Extras are named by cell. Disconnected parts of one physical piece remain in that object's mesh as separate primitives. The file embeds family/line identifiers, cell identities and provenance, assembly mode, shape and appearance settings as metadata.

Exports use the current settled geometry, including manual turns, retained cuts, model style, cubie sizing and solid identities. They wait for geometry preparation and reject a changing cube, playback, or failed graphics preparation. They do not silently export the previous displayed mesh. Camera orbit is a viewing transform and is not applied. Grid lines, labels, hover guides, shader lighting/dithering, and display transparency are omitted.

This is a model interchange export, not a slicer or a print-ready guarantee. Mesh repair, welding, unions, wall thickness, supports and conversion to manufacturing formats belong in external tools. Some display styles have disconnected or touching surfaces by design.

Implementation: `web/explorer/model-export.js` writes the GLB container directly from the existing triangle arrays. There is no renderer conversion or network dependency. `geometry-preparation.js` keeps explicit ownership alongside prepared meshes and transfers copied export arrays on demand; ordinary renders do not transfer export geometry. The synchronous compatibility path uses the same preparation owner. `exploration-mesh.js` supplies ownership at construction time rather than inferring it from surface coordinates.

Validation: `node tests/model-export.mjs` checks the container, accessor bounds, units, colors, ownership, transfer copies and state guards. `node tests/explorer-worker-smoke.mjs` exports retained geometry through a real worker, turns it, and verifies undo restores identical export bytes. The explorer suite includes both checks.

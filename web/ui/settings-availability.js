// Disable containers, never rewrite preferences or the engine-owned control locks.
export function refreshSettingsAvailability(root = document) {
  const $ = id => root.getElementById(id);
  const checked = id => $(id).checked;
  const enabled = (id, on) => {
    $(id).disabled = !on;
    $(id + 'Reason').hidden = !!on;
  };
  enabled('arrowOptions', checked('showArrows'));
  enabled('ringOptions', checked('hoverRings'));
  enabled('splitGridOptions', !checked('combined'));
  enabled('combinedGridOptions', checked('combined'));
  enabled('rearGridOptions', checked('combined') ? checked('combinedGrid') : checked('controlGrid'));
  enabled('layerOptions', checked('customLayers'));
}

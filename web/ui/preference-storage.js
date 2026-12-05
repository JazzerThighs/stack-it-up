// Keep historical scalar keys readable by older versions. New fields share
// a versioned envelope and only persist when the player edits them.
export function preferenceStorage(fields, scalarKeys, storage) {
  function readEnvelope(key) {
    try { return JSON.parse(storage?.getItem(key)); }
    catch { return null; }
  }
  function supported(saved) {
    return !saved || !Object.hasOwn(saved, 'version') || saved.version === 1;
  }
  function overrides(saved) {
    const values = saved?.values ?? saved;
    return values && typeof values === 'object' && !Array.isArray(values) ? {...values} : {};
  }
  return {
    getItem(key) {
      const saved = readEnvelope(key);
      if (!supported(saved)) return JSON.stringify(saved);
      const values = overrides(saved);
      for (const [id, oldKey] of Object.entries(scalarKeys)) {
        const raw = storage?.getItem(oldKey);
        if (raw == null || !raw.trim()) continue;
        if (typeof fields[id].value === 'boolean') {
          if (raw === 'true' || raw === 'false') values[id] = raw === 'true';
        } else {
          values[id] = Number(raw);
        }
      }
      return JSON.stringify({version: 1, values});
    },
    writeSettings(key, values, changed) {
      if (!storage) return;
      const saved = readEnvelope(key);
      if (!supported(saved)) return;
      const updated = overrides(saved);
      let writeEnvelope = false;
      for (const id of changed) {
        if (scalarKeys[id]) storage.setItem(scalarKeys[id], String(values[id]));
        else {
          updated[id] = values[id];
          writeEnvelope = true;
        }
      }
      if (writeEnvelope) storage.setItem(key, JSON.stringify({version: 1, values: updated}));
    },
  };
}

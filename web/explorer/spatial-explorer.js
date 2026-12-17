import {explorerPreferences,bindExplorerPreferences} from '../ui/explorer-preferences.js';
import {applyStartupDefaults} from '../ui/startup-defaults.js';
import {createPackingSelection} from './packing-selection.js';
import {createLatestRequest} from '../workers/latest-request.js';
import {refreshRangeCards,initializeFilterPresets} from './filter-range-ui.js';
import { countSpecs, countLimits, presetCounts } from './filter-counts.js';
import { packingPresentation } from './presentation.js';
import { createPackingClient } from './data-client.js';
import { createEngine } from '../engine/wasm.js';
import { createExplorerViews } from './views.js';
import {createPackingSessions} from './sessions.js';
import {
  canonicalColor,
  cellsOf,
  practicePair,
  displayIndex,
} from './model.js';
import { OFFICIAL_MASKS } from './data-store.js';

export async function initializeSpatialExplorer(
  root = document,
  dependencies = {},
) {
  initializeFilterPresets(root);
  applyStartupDefaults(root, 'explorer');
  const $ = (id) => root.getElementById(id);
  $('status').textContent = 'Loading local tetracube index…';
  const initialLine = dependencies.initialLine ?? 50152;
  const client = await (dependencies.client ||
    createPackingClient({ onProgress: dependencies.onProgress, initialLine }));
  try {
    return await connectExplorer(root, dependencies, $, client, initialLine);
  } catch (error) {
    if (!dependencies.client) client.dispose();
    throw error;
  }
}

async function connectExplorer(root, dependencies, $, client, initialLine) {
  const engine = await (dependencies.engine || createEngine());
  if(!dependencies.sharedSettings)bindExplorerPreferences(root);
  if(dependencies.dataset) $('datasetSelect').value = dependencies.dataset;
  const info = client.info,
    families = new Map(info.families.map((f) => [f.id, f])),
    membership = new Map();
  const selection = createPackingSelection();
  let active = 'solved',
    scramble = [];
  const queries=createLatestRequest();
  const flags = [
    'surfaceOnly',
    'nonSurfaceOnly',
    'allSurfaceIdentities',
    'oneOfEach',
    'officialOnly',
    'iTunnelOnly',
    'somaVOnly',
    'somaSetOnly',
    'dominoGapOnly',
    'nonFaceboundSurface',
  ];
  const types = countSpecs.map(([id]) => id);
  $('spatialFilters').hidden = false;
  $('familyInspectFilters').checked=explorerPreferences.values.familyInspectFilters;
  $('familyInspectFilters').onchange=()=>{
    explorerPreferences.set('familyInspectFilters',$('familyInspectFilters').checked);
    views.save?.();
  };
  let lockedFamily=null;
  function filters() {
    const f = Object.fromEntries(flags.map((id) => [id, $(id).checked]));
    for (const id of ['extraEdges', 'extraCorners', 'extraCenters'])
      f[id] = $(id).value;
    Object.assign(f, {
      family: lockedFamily ?? (+$('familySelect').value || 0),
      bag: $('familyBag').value || '',
      spatial:
        $('datasetSelect').value === 'classic'
          ? 'none'
          : $('spatialComposition').value,
      planar: $('planarSpanning').value,
      coreType: $('corePieceType').value,
    });
    f.counts = types.map((type) => ({
      type,
      min: +$('countMin' + type).value || 0,
      max:
        $('countMax' + type).value === ''
          ? countLimits[type]
          : +$('countMax' + type).value,
    }));
    return f;
  }
  function filterSnapshot(){
    return {...filters(),collection:$('datasetSelect').value||'spatial',inspect:explorerPreferences.values.familyInspectFilters};
  }
  function checkFilters(f){
    return f&&flags.every(id=>typeof f[id]==='boolean')&&typeof f.inspect==='boolean'&&
      ['extraEdges','extraCorners','extraCenters'].every(id=>['any','yes','no'].includes(f[id]))&&
      (f.family===0||families.has(f.family))&&(f.bag===''||info.bags.includes(f.bag))&&
      ['spatial','classic'].includes(f.collection)&&(f.collection!=='classic'||f.spatial==='none')&&
      ['','none','mixed','only'].includes(f.spatial)&&['','none','any','surface','core'].includes(f.planar)&&
      ['','O','T','JL','SZ','B','D','F'].includes(f.coreType)&&
      Array.isArray(f.counts)&&f.counts.length===types.length&&f.counts.every(({type,min,max},i)=>
        type===types[i]&&Number.isInteger(min)&&Number.isInteger(max)&&min>=0&&min<=max&&max<=countLimits[type]);
  }
  async function restoreSelection(p,f,pin){
    lockedFamily=pin;
    $('familySelect').disabled=pin!==null;
    $('filterPreset').value='';
    $('datasetSelect').value=f.collection;
    $('spatialComposition').disabled=f.collection==='classic';
    for(const id of flags)$(id).checked=f[id];
    for(const id of ['extraEdges','extraCorners','extraCenters'])$(id).value=f[id];
    if(f.family){
      const option=document.createElement('option');
      option.value=String(f.family);
      option.textContent='Family '+f.family;
      $('familySelect').append(option);
    }
    $('familySelect').value=f.family?String(f.family):'';
    $('familyBag').value=f.bag;
    $('spatialComposition').value=f.spatial;
    $('planarSpanning').value=f.planar;
    $('corePieceType').value=f.coreType;
    for(const {type,min,max} of f.counts){
      $('countMin'+type).value=String(min);
      $('countMax'+type).value=String(max);
    }
    if(views.mode==='family'){
      $('familyInspectFilters').checked=f.inspect;
      explorerPreferences.set('familyInspectFilters',f.inspect);
    }
    await query({line:p.lineNumber},false,false,true,p);
  }
  function remember(p) {
    if (!p) return p;
    membership.set(p.lineNumber, {
      family: families.get(p.familyId),
      bag: p.bag,
    });
    if (membership.size > 256)
      membership.delete(membership.keys().next().value);
    return p;
  }
  const provider = {
    filters,
    filterSnapshot,checkFilters,restoreSelection,
    cancelQuery:()=>queries.invalidate(),
    lockFamily(id){lockedFamily=id;$('familySelect').disabled=id!==null;if(id!==null)$('familySelect').value=String(id);return query({},true,false);},
    presentation: (p) => packingPresentation(p, colorMode()),
    record: async (id) => remember(await client.record(id)),
    lookup: async (f, m) => {
      const criteria=filters(),matches=await client.lookup(f,m),accepted=[];
      for(const p of matches){const result=await client.query({filters:criteria,line:p.lineNumber});if(result.record?.lineNumber===p.lineNumber)accepted.push(p);}
      return accepted;
    },
    randomPair: async () => {
      const pair = await client.pair(filters());
      return pair?.map(remember);
    },
    selectionChanged: async (p) => {
      if (p) await query({ line: p.lineNumber }, false, false);
    },
    familyOptions: () =>
      info.families
        .filter((f) => selection.counts[f.id] > 0)
        .map((f) => ({ ...f, matching: selection.counts[f.id] })),
    familyStart: async (id) => {
      const result = await client.query({
        filters: { ...filters(), family: id },
        random: true,
      });
      remember(result.record);
      return result;
    },
  };
  // Leave the secondary catalog page and explicit dataset/line links independent
  // of the installed app's two remembered workspaces.
  if(dependencies.sharedSettings&&!dependencies.dataset&&dependencies.initialLine==null){
    provider.sessions=createPackingSessions({client,presentation:provider.presentation,checkFilters,storage:dependencies.storage,$});
  }
  const views = createExplorerViews({
    root,
    mapCoordinates: engine.snapshot(),
    meshGenerator: (mask, cornerO) => engine.bandMesh(mask, cornerO),
    data: provider,sharedSettings:dependencies.sharedSettings,
  });
  function options(select, items, label) {
    const value = select.value;
    select.replaceChildren();
    const any = document.createElement('option');
    any.value = '';
    any.textContent = label;
    select.append(any);
    for (const [value, text] of items) {
      const el = document.createElement('option');
      el.value = String(value);
      el.textContent = text;
      select.append(el);
    }
    select.value = value;
  }
  options(
    $('familyBag'),
    info.bags.map((b) => [b, b]),
    'All identity bags',
  );
  $('familyBag').disabled = false;
  function colorMode() {
    return explorerPreferences.values.positionalColors ? 'multicolor' : 'canonical';
  }
  function displayPacking(p) {
    const shown = packingPresentation(p, colorMode());
    return [shown.packing, shown.palette];
  }
  function paint() {
    const {current, position, total} = selection;
    if (!current) return;
    const [display, palette] = displayPacking(current);
    $('sourceLine').value = current.lineNumber;
    $('packingIndex').textContent =
      `${position + 1} of ${total.toLocaleString()} matching · tetracubes-v2 line ${current.lineNumber}`;
    $('packingFamily').textContent =
      `Family ${current.familyId} · ${current.bag} · score ${current.score}`;
    $('packingCode').textContent = current.code;
    $('pieceIdentities').textContent = current.identities
      .map((c, i) => `${i + 1}: ${c}`)
      .join(' · ');
    $('colorStatus').textContent =
      explorerPreferences.values.positionalColors ? 'Distinct physical-piece colors' : 'Canonical shape colors';
    $('scrambleText').textContent = scramble.join(' ');
    $('solutionText').textContent = scramble
      .slice()
      .reverse()
      .map((m) => (m.endsWith("'") ? m.slice(0, -1) : m + "'"))
      .join(' ');
    views.showPieces(current, palette);
    const solved = explorerPreferences.values.showSolved,
      scrambled = explorerPreferences.values.showScrambled;
    $('solvedPanel').hidden = !solved;
    $('scrambledPanel').hidden = !scrambled;
    $('cubeLayout').dataset.views = Number(solved) + Number(scrambled);
    $('emptyView').hidden = solved || scrambled;
    if (active === 'solved' && !solved) active = 'scrambled';
    if (active === 'scrambled' && !scrambled) active = 'solved';
    $('cubeLayout').dataset.active = active;
    $('viewTabs').hidden = !(solved && scrambled);
    $('viewSolved').setAttribute('aria-pressed', String(active === 'solved'));
    $('viewScrambled').setAttribute(
      'aria-pressed',
      String(active === 'scrambled'),
    );
    if (solved) views.showCube('solvedCube', display, palette);
    else views.hide('solvedCube');
    if (scrambled) views.showCube('scrambledCube', display, palette, scramble);
    else views.hide('scrambledCube');
    $('solvedFacelets').textContent =
      'Native tetracube rendering. Catalog masks above retain the source orientation.';
  }
  function clearFilters() {
    $('datasetSelect').value = 'spatial';
    $('spatialComposition').disabled = false;
    for (const id of flags) $(id).checked = false;
    for (const id of [
      'familySelect',
      'familyBag',
      'spatialComposition',
      'planarSpanning',
      'corePieceType',
    ])
      $(id).value = '';
    for (const id of ['extraEdges', 'extraCorners', 'extraCenters'])
      $(id).value = 'any';
    for (const t of types) {
      $('countMin' + t).value = '0';
      $('countMax' + t).value = String(countLimits[t]);
    }
  }
  async function query(action = {}, refresh = false, apply = true, initializing = false, restored) {
    const invalidRanges=refreshRangeCards(root);
    const token = queries.begin();
    if(invalidRanges){$('status').textContent='Correct the marked count ranges to filter packings.';return;}
    $('status').textContent = 'Filtering local index…';
    try {
      if(lockedFamily!==null)$('familySelect').value=String(lockedFamily);
      const f = filters();
      if(lockedFamily!==null && action.line){const requested=await client.record(action.line);if(!token.isCurrent())return;if(requested?.familyId!==lockedFamily)throw Error(`Shapes are locked to family ${lockedFamily}. Unlock the family lock to change families.`);}
      provider.refreshDetection?.();
      $('filterFamilyStatus').textContent = f.family
        ? `Family ${f.family}`
        : 'All families';
      $('clearFilterFamily').disabled = lockedFamily!==null || !f.family;
      if (
        f.counts.some(
          (c) =>
            !Number.isInteger(c.min) ||
            !Number.isInteger(c.max) ||
            c.min < 0 ||
            c.max > countLimits[c.type] ||
            c.min > c.max,
        )
      ) {
        throw Error(
          'Use whole-number counts with 0 ≤ min ≤ max, within each row’s limit.',
        );
      }
      let result = await client.query(selection.request(f, action, refresh));
      if (!token.isCurrent()) return;
      const outside=restored&&result.record?.lineNumber!==restored.lineNumber;
      if(restored)result={...result,record:restored};
      else if (!apply && action.line && result.record?.lineNumber !== action.line) {
        clearFilters();
        result = await client.query({ filters: filters(), line: action.line });
        if (!token.isCurrent()) return;
      }
      const {inspecting, retained, changed, navigate} = selection.accept(result, {
        action, refresh, apply,
        inspect: views.mode==='family' && explorerPreferences.values.familyInspectFilters,
      });
      const {current, position, total, counts} = selection;
      const optionsList = info.families.filter(
        (f) => counts[f.id] || String(f.id) === $('familySelect').value,
      );
      options(
        $('familySelect'),
        optionsList.map((f) => [
          f.id,
          `Family ${f.id} · ${counts[f.id]} matching`,
        ]),
        'All families',
      );
      for (const id of [
        'previous',
        'next',
        'random',
        'back100',
        'back10',
        'forward10',
        'forward100',
      ])
        $(id).disabled = !total;
      $('status').textContent =
        `${total.toLocaleString()} matching packings in the local ${info.count.toLocaleString()}-packing collection.`;
      $('familySummary').textContent =
        `${counts.filter((n) => n > 0).length.toLocaleString()} matching families`;
      if (changed) {
        remember(current);
        scramble = Array.from(
          { length: 20 },
          () =>
            ['U', 'D', 'F', 'B', 'L', 'R'][Math.floor(Math.random() * 6)] +
            (Math.random() < 0.5 ? "'" : ''),
        );
        paint();
      } else {
        $('packingIndex').textContent = 'No matches — previous cube retained';
      }
      if (inspecting||outside) $('packingIndex').textContent=`Inspecting tetracubes-v2 line ${current.lineNumber} - ${total.toLocaleString()} matching packings`;
      else if (retained) $('packingIndex').textContent =
        `${position + 1} of ${total.toLocaleString()} matching - tetracubes-v2 line ${current.lineNumber}`;
      if (navigate) await views.navigate(current);
      if(token.isCurrent())views.save?.();
    } catch (e) {
      if (initializing) throw e;
      if (token.isCurrent()) $('status').textContent = e.message;
    }
  }
  for (const id of [
    ...flags,
    'familySelect',
    'familyBag',
    'extraEdges',
    'extraCorners',
    'extraCenters',
    'spatialComposition',
    'planarSpanning',
    'corePieceType',
    ...types.flatMap((t) => ['countMin' + t, 'countMax' + t]),
  ])
    $(id).addEventListener('change', () => query({ position: 0 }, true));
  function applyPreset(name) {
    if (!name) return;
    const current = Object.fromEntries(
      types.map((id) => [
        id,
        {
          min: Number($('countMin' + id).value),
          max: Number($('countMax' + id).value),
        },
      ]),
    );
    const preset = presetCounts(name, current, +$('familySelect').value || 0);
    clearFilters();
    for (const [id, range] of Object.entries(preset.ranges)) {
      $('countMin' + id).value = String(range.min);
      $('countMax' + id).value = String(range.max);
    }
    if (preset.family) {
      // Include the requested family even if the preceding query excluded it.
      const option = document.createElement('option');
      option.value = String(preset.family);
      option.textContent = `Family ${preset.family}`;
      $('familySelect').append(option);
    }
    $('familySelect').value = preset.family ? String(preset.family) : '';
    return query({ position: 0 }, true);
  }
  $('filterPreset').onchange = () => applyPreset($('filterPreset').value);
  $('resetPackingFilters').onclick = () => {
    $('filterPreset').value = '';
    return applyPreset('all');
  };
  $('resetPieceFilters').onclick = () => {
    $('filterPreset').value = '';
    return applyPreset('pieces');
  };
  $('clearFilterFamily').onclick = () => {
    $('familySelect').value = '';
    $('filterPreset').value = '';
    return query({ position: 0 }, true);
  };
  for (const id of types.flatMap((t) => ['countMin' + t, 'countMax' + t]))
    $(id).addEventListener('input', () => {
      $('filterPreset').value = '';
      refreshRangeCards(root);
    });
  function collectionChanged() {
    const classic = $('datasetSelect').value === 'classic';
    $('spatialComposition').disabled = classic;
    $('spatialComposition').value = classic ? 'none' : '';
    return query({ position: 0 }, true);
  }
  $('datasetSelect').onchange = collectionChanged;
  $('spatialComposition').disabled = $('datasetSelect').value === 'classic';
  if ($('spatialComposition').disabled) $('spatialComposition').value = 'none';
  $('random').onclick = () => query({ random: true });
  $('previous').onclick = () => query({ offset: -1 });
  $('next').onclick = () => query({ offset: 1 });
  for (const [id, offset] of [
    ['back100', -100],
    ['back10', -10],
    ['forward10', 10],
    ['forward100', 100],
  ])
    $(id).onclick = () => query({ offset });
  $('sourceJump').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const target = await provider.record(+$('sourceLine').value);
      clearFilters();
      await query({ line: target.lineNumber }, true);
      $('jumpStatus').textContent =
        'Filters cleared for this tetracubes-v2 source line.';
    } catch (e) {
      $('jumpStatus').textContent = e.message;
    }
  };
  $('exploreFamily').onclick = () => {
    const current = selection.current;
    if (current) {
      $('familySelect').value = String(current.familyId);
      return query({ line: current.lineNumber }, true);
    }
  };
  explorerPreferences.subscribe(key=>{
    if(key==='positionalColors'){paint();views.refreshColors();}
    if(key==='showSolved'||key==='showScrambled')paint();
  });
  $('copyCode').onclick = async () => {
    const current = selection.current;
    try {
      await navigator.clipboard.writeText(
        JSON.stringify({
          dataset: info.dataset,
          version: info.version,
          line: current.lineNumber,
          code: current.code,
        }),
      );
      $('status').textContent = 'Packing reference copied.';
    } catch {
      $('status').textContent = 'Select and copy the packing code above.';
    }
  };
  for (const [id, value] of [
    ['viewSolved', 'solved'],
    ['viewScrambled', 'scrambled'],
  ])
    $(id).onclick = () => {
      active = value;
      paint();
    };

  const picker=$('packingPicker');
  $('closePackingPicker').onclick=()=>{picker.open=false;picker.querySelector('summary')?.focus();};
  picker.addEventListener('keydown',e=>{if(e.key==='Escape' && picker.open){e.preventDefault();picker.open=false;picker.querySelector('summary')?.focus();}});
  const settingsPanel=$('settingsPanel');
  if(settingsPanel){
    picker.addEventListener('toggle',()=>{if(picker.open)settingsPanel.open=false;});
    settingsPanel.addEventListener('toggle',()=>{if(settingsPanel.open)picker.open=false;});
    $('closeSettings').onclick=()=>{settingsPanel.open=false;};
    settingsPanel.addEventListener('keydown',event=>{if(event.key==='Escape')settingsPanel.open=false;});
  }
  await query({ line: initialLine }, false, true, true);
  if(!dependencies.sharedSettings)await views.startMode();
  return {
    client,
    query,
    views,
    get current() {
      return selection.current;
    },
  };
}

import {readFile} from 'node:fs/promises';
import {authoredSetting} from '../web/ui/setting-default.js';
import {appearanceViews} from '../web/ui/view-appearance.js';
import {explorerSettingsRoutes} from '../web/ui/explorer-settings-routes.js';
import {RULE_CHECKS,RULE_RADIOS} from '../web/engine/game-contract.js';

const voidTags=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const parameters=new Set('debugCurrent debugHeld nextPiece stateText deviceQuality sessionReport backupText backupFile bluetoothMac calibrationRoll bluetoothShowAll gameInputSource familyExportSize familyExportLayout familyExportGap sourceLine practiceA practiceB filterPreset'.split(' '));
const hudAliases={
  toggleFacemaps:'game.stageFaceMap',freeMapToggle:'game.stageFaceMap',viewMode:'game.combined',
  freeSplit:'game.combined',orbitDragToggle:'orbit.touchCameraMode',freeOrbitToggle:'orbit.touchCameraMode',
  turnWidth:'controls.wideTurns',
};
const statusIds=new Set((
  'score pieces clears capacityLabel inventory hint message groupRequirements fragmentBadge pieceName heldName finalScore forecastSequence '+
  'familyExploreLetters familyExploreProgress familyExploreTitle familyExploreMatches familyPackingLedger practiceProgress packingCode pieceIdentities solvedFacelets scrambledFacelets scrambleText solutionText freeCount freeScore '+
  'calibrationSteps orbitDiagnostics orbitModeHelp orbitSnapHelp packingFamily packingIndex packingLoadCount packingWorkCount packingWorkLabel practiceLeftTitle practiceRightTitle '+
  'settingsRulesSummary piecePoolNote legacyRuleNote debugEditNote gravityDependency freedomDependency freedomMethodNote emptyStack emptyView freePieceName freeHeldShape heldShape'
).split(' '));
const generatedCommands=new Set('moves freeMoves freeTurns renderLayers'.split(' '));

function location(stack,scope){
  const names=[];
  for(const {tag,id,heading,classes} of stack){
    if(id==='setupDialog')return 'New Game / Stack It Up rules';
    if(id==='packingPicker')return 'Choose packing';
    if(id==='settingsPanel'){names.push('Explorer settings');continue;}
    if(tag==='dialog' && id!=='settingsDialog')names.push(id);
    if(['fieldset','details'].includes(tag) && heading){
      const route=explorerSettingsRoutes.find(r=>r.source==='#'+id || r.source.startsWith('.') && classes.includes(r.source.slice(1)));
      names.push(route?.title??heading);
    }
  }
  return names.join(' / ') || (scope==='game'?'App / viewport':'Explorer / viewport');
}
const matchesRule=id=>Object.hasOwn(RULE_CHECKS,id)||Object.keys(RULE_RADIOS).some(name=>id.startsWith(name))||id==='sliceGravity'||id==='chooseNext'||id.startsWith('poolPiece');

function entry(tag,id,attrs,scope,route){
  if(tag==='button')return [hudAliases[id]?'HUD shortcut':'Action',hudAliases[id]];
  if(!id)return;
  if(generatedCommands.has(id))return ['Generated command list'];
  if(tag==='output'||tag==='meter'||tag==='progress'||['status','alert'].includes(attrs.role)||attrs['aria-live']||statusIds.has(id.replace(/^setup-/,''))||id.startsWith('startup-')||/Status$/.test(id))return ['Readout'];
  if(!['input','select','textarea'].includes(tag))return;
  if(id.startsWith('setup-'))return ['New Game draft',authoredSetting(id)?.path];
  if(parameters.has(id))return ['Session or command input'];
  if(/^count(Min|Max)/.test(id))return ['Packing filter',authoredSetting(id,scope)?.path];
  const ref=authoredSetting(id,scope);
  if(!ref)throw Error('Classify '+scope+' control '+id);
  if(route==='Choose packing')return [id==='familyInspectFilters'?'Explorer preference':'Packing filter or selection',ref.path];
  if(id.startsWith('poolPiece'))return ['Next-game pool preference',ref.path];
  if(matchesRule(id))return ['Game rule or queue selection',ref.path];
  if(['familyExploreMode','practiceMode'].includes(id))return ['View selection',ref.path];
  return ['Preference',ref.path];
}

export async function settingsInventory(){
  const groups=new Map(),routes=new Map();
  for(const [scope,file] of [['game','web/index.html'],['explorer','web/explorer/index.html']]){
    const html=await readFile(new URL('../'+file,import.meta.url),'utf8');
    const stack=[],ids=new Set();
    for(const match of html.matchAll(/<!--[\s\S]*?-->|<![^>]*>|<(\/?)([\w-]+)\b([^>]*)>/g)){
      const [,close,tag,raw]=match;
      if(!tag)continue;
      if(close){const index=stack.findLastIndex(e=>e.tag===tag);if(index>=0)stack.length=index;continue;}
      const attrs=Object.fromEntries([...raw.matchAll(/([\w:-]+)\s*=\s*"([^"]*)"/g)].map(m=>[m[1],m[2]]));
      const id=attrs.id;
      if(id){if(ids.has(id))throw Error('Duplicate '+scope+' ID '+id);ids.add(id);}
      const node={tag,id,classes:(attrs.class??'').split(' ')};
      if(tag==='legend'||tag==='summary'){
        const parent=stack.at(-1);
        if(parent)parent.heading=html.slice(match.index+match[0].length).split('</'+tag+'>')[0]
          .split('<small')[0].replace(/<[^>]*>/g,' ').replaceAll('&amp;','&').replace(/\s+/g,' ').trim();
      }
      const route=location(stack,scope);
      const item=entry(tag,id,attrs,scope,route);
      if(item){
        const [type,key]=item;
        const group=[scope,route,type].join('|');
        if(!groups.has(group))groups.set(group,[]);
        // A closing tag can wrap before '>'. Keep anonymous button labels in one table cell.
        const label=id??html.slice(match.index+match[0].length).split(/<\/button\s*>/i,1)[0]
          .replace(/<[^>]*>/g,' ').replaceAll('&amp;','&').replace(/\s+/g,' ').trim();
        groups.get(group).push(label);
        if(key && !['New Game draft','HUD shortcut'].includes(type) && !routes.has(key))routes.set(key,route);
      }
      if(!voidTags.has(tag))stack.push(node);
    }
  }
  return {groups,routes};
}

export function canonicalHome(path,routes,legacy){
  if(path==='explorer.familySolidIdentities')return 'Retired';
  if(legacy)return 'Native compatibility';
  const [domain,id]=path.split('.');
  if(domain==='viewAppearance')return 'Cube appearances / '+appearanceViews.find(v=>v[0]===id)[1];
  if(domain==='appearance'||domain==='palette')return 'Cube appearances / each profile';
  if(domain==='display' && /(Size|Pieces)$/.test(id) && id!=='faceMapSize'){
    const views=appearanceViews.filter(v=>v.includes(id)).map(v=>v[1]);
    return 'Cube appearances / '+views.join(', ');
  }
  if(domain==='layerOrder')return 'Viewport & interface / Layer order';
  if(['orbitSettling','orbitConfined','touchCameraMode'].includes(id))return 'Camera & input / Orbit controls';
  if(routes.has(path))return routes.get(path);
  if(domain==='game' && ['activeSpheres','centerTransparency'].includes(id))return 'Game rendering fallback';
  if(['targetComposite','familySolidIdentities','rebuildSolidIdentities'].includes(id))return 'Retired';
  if(['modelShape','pieceAppearance','activeTransparency','stackTransparency','targetTransparency'].includes(id))return 'Cube appearances / inherited profile defaults';
  if(domain==='explorer' && id==='canonicalColors')return 'Family Explorer & Solver / Packing color assignment';
  throw Error('Missing canonical home for '+path);
}

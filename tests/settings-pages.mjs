import assert from 'node:assert/strict';
import fs from 'node:fs';
// Minimal HTML tree for navigation tests; layout height is supplied explicitly.
const tree={tag:'document',attrs:{},children:[]},stack=[tree];
for(const token of fs.readFileSync(new URL('../web/index.html',import.meta.url),'utf8').match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g)) {
 if(token.startsWith('<!'))continue;
 if(token.startsWith('</')) {const tag=token.match(/^<\/([^\s>]+)/)[1];for(let i=stack.length-1;i>0;i--)if(stack[i].tag===tag){stack.length=i;break;}continue;}
 if(token.startsWith('<')) {
  const tag=token.match(/^<([^\s/>]+)/)[1],attrs={};
  for(const [,name,quoted,single,bare] of token.slice(tag.length+1,-1).matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))attrs[name]=quoted??single??bare??null;
  const node={tag,attrs,children:[]};stack.at(-1).children.push(node);
  if(!['input','img','br','hr','meta','link','source','wbr'].includes(tag))stack.push(node);
 }else stack.at(-1).children.push(token);
}
class Element {
 constructor(tag,attrs={}){this.style={};this.tag=tag;this.attrs=attrs;this.childNodes=[];this.dataset={};this.hidden='hidden' in attrs;this.disabled='disabled' in attrs;this.open='open' in attrs;this.listeners={};this.className=attrs.class||'';this.classList={add:(...c)=>c.forEach(x=>this.classes.add(x)),remove:(...c)=>c.forEach(x=>this.classes.delete(x)),contains:c=>this.classes.has(c)};}
 get className(){return [...this.classes].join(' ');} set className(v){this.classes=new Set(v.split(/\s+/).filter(Boolean));}
 get id(){return this.attrs.id||'';} set id(v){this.attrs.id=v;}
 get htmlFor(){return this.attrs.for;}
 get labels(){
  const wrapped=this.closest('label');
  if(wrapped)return [wrapped];
  return this.id?document.querySelectorAll('label').filter(label=>label.htmlFor===this.id):[];
 }
 closest(selector){for(let n=this;n;n=n.parentElement)if(n.matches(selector))return n;return null;}
 get children(){return this.childNodes.filter(n=>n instanceof Element);}
 get textContent(){return this.childNodes.map(n=>n.textContent).join('');} set textContent(t){this.childNodes=[{textContent:t}];}
 replaceChildren(...nodes){for(const c of this.children)c.parentElement=null;this.childNodes=[];this.append(...nodes);}
 append(...nodes){for(const n of nodes){if(n.parentElement)n.parentElement.childNodes=n.parentElement.childNodes.filter(x=>x!==n);n.parentElement=this;this.childNodes.push(n);}}
 remove(){if(this.parentElement)this.parentElement.childNodes=this.parentElement.childNodes.filter(n=>n!==this);this.parentElement=null;}
 before(node){this.parentElement.insertBefore(node,this);}
 insertBefore(node,ref){if(node.parentElement)node.parentElement.childNodes=node.parentElement.childNodes.filter(x=>x!==node);node.parentElement=this;this.childNodes.splice(this.childNodes.indexOf(ref),0,node);}
 getAttribute(k){return this.attrs[k]??null;}setAttribute(k,v){this.attrs[k]=v;}
 matches(selector){return selector.split(',').some(part=>{part=part.trim();if(part.startsWith('#'))return this.id===part.slice(1);if(part.startsWith('.'))return this.classes.has(part.slice(1));const match=part.match(/^(\w+)?(?:\[([^\]]+)\])?$/);if(!match)return false;const [,tag,attr]=match;return (!tag||this.tag===tag)&&(!attr||(attr==='data-page-unit'?'pageUnit' in this.dataset:attr in this.attrs));});}
 querySelectorAll(selector){
  if(selector.startsWith(':scope > '))return this.children.filter(c=>c.matches(selector.slice(9)));
  const parts=selector.split(' '),last=parts.pop(),out=[];
  const visit=n=>{for(const c of n.children){if(c.matches(last)){let parent=c.parentElement,ok=!parts.length;while(parent&&!ok){if(parent.matches(parts.join(' ')))ok=true;parent=parent.parentElement;}if(ok)out.push(c);}visit(c);}};visit(this);return out;
 }
 querySelector(s){return this.querySelectorAll(s)[0]||null;}
 addEventListener(t,f){(this.listeners[t]??=[]).push(f);}focus(){document.activeElement=this;}
 get clientHeight(){return this.classes.has('settings-page-body')?budget:0;}
 get scrollHeight(){
  const height=n=>{
   if(n.hidden||n.classes.has('pager-source')||n.classes.has('pager-hidden')||n.classes.has('pager-container')&&!n.classes.has('pager-route'))return 0;
   if(n.classes.has('settings-page-unit'))return 48;
   return n.children.reduce((sum,c)=>sum+height(c),0);
  };return height(this);
 }
}
function convert(n){if(typeof n==='string')return {textContent:n};const e=new Element(n.tag,n.attrs);e.append(...n.children.map(convert));return e;}
const doc=convert(tree);doc.createElement=tag=>new Element(tag);doc.getElementById=id=>doc.querySelector('#'+id);
globalThis.document=doc;const frames=[];globalThis.requestAnimationFrame=f=>frames.push(f);globalThis.ResizeObserver=class{observe(){}};
let budget=144;
const {initializeSettingsPages,openSettingsPage,refreshSettingsPages}=await import('../web/ui/settings-pages.js');
const layerList=doc.getElementById('renderLayers');
for(let i=0;i<17;i++){const row=new Element('li');row.textContent='Layer '+i;layerList.append(row);}
initializeSettingsPages();
const main=doc.getElementById('settingsDialog'),setup=doc.getElementById('setupDialog');main.open=true;
const originalQueue=doc.getElementById('poolPiece10'),originalRules=doc.getElementById('gameplaySettings');
openSettingsPage();assert(!doc.querySelector('.pager-home').hidden);
const visibleUnits=()=>doc.querySelectorAll('[data-page-unit]').filter(e=>{for(let p=e;p;p=p.parentElement)if(p.hidden||p.classes.has('pager-hidden')||p.classes.has('pager-container')&&!p.classes.has('pager-route'))return false;return true;});
openSettingsPage('howToPlay');
assert(visibleUnits().some(e=>e.textContent.includes('Your first placement')));
assert(visibleUnits().some(e=>e.textContent.includes('Top out')));
openSettingsPage('piecePoolOptions');
assert.equal(doc.querySelectorAll('.settings-page-footer').length,0);
assert(!main.querySelector('.settings-page-toolbar').children.some(e=>e.textContent==='Categories'));
const columns=main.querySelector('.queue-piece-columns').children;
assert.deepEqual(columns.map(c=>c.querySelectorAll('input').map(e=>e.id)),[
 ['poolPiece1','poolPiece2'],['poolPiece4','poolPiece3','poolPiece5','poolPiece6'],
 ['poolPiece7','poolPiece8','poolPiece9'],['poolPiece10','poolPiece11']]);
assert(!('checked' in doc.getElementById('poolPiece10').attrs));
assert(!('checked' in doc.getElementById('poolPiece11').attrs));
assert.equal(doc.getElementById('poolPiece10'),originalQueue);
// Disabled nested fieldsets retain their real controls and block their page links.
doc.getElementById('gravityDirectionOptions').disabled=true;
openSettingsPage('gameplaySettings');
const gravityLink=originalRules.querySelectorAll('.settings-page-link').find(b=>b.textContent==='Gravity ›');gravityLink.onclick();
const direction=main.querySelectorAll('.settings-page-link').find(b=>b.textContent==='Direction ›');assert(direction.disabled);
// The same controls move into the setup dialog, then remain navigable there.
main.open=false;setup.open=true;
openSettingsPage('piecePoolOptions',true);assert(visibleUnits().some(e=>e.querySelector('#setup-poolPiece10')));assert.equal(doc.getElementById('poolPiece10'),originalQueue);
assert.equal(visibleUnits().flatMap(e=>e.querySelectorAll('input')).length,11);
// Smaller screens retain every control on the same scrollable page.
budget=48;refreshSettingsPages();while(frames.length)frames.shift()();
assert.equal(visibleUnits().flatMap(e=>e.querySelectorAll('input')).length,11);
console.log('PASS: recursive routes, four queue columns, no category shortcut or paging footer, fieldset dependencies and shared setup controls.');
setup.open=false;main.open=true;
openSettingsPage('renderLayers');assert.equal(visibleUnits().length,17);
doc.getElementById('forecastWitness').hidden=false;
doc.getElementById('forecastSequence').textContent=Array.from({length:200},(_,i)=>'Move'+i).join(' ');
openSettingsPage('forecastWitness');
const sequence=visibleUnits().filter(e=>!e.classes.has('pager-source')).flatMap(e=>e.textContent.split(' '));
assert.equal(sequence.length,200);assert.equal(sequence.at(-1),'Move199');
console.log('PASS: complete layers and forecast sequences remain on a single scrollable route.');

const search=main.querySelector('.settings-search').querySelector('input');
search.value='poolPiece10';search.listeners.input[0]();
assert(visibleUnits().some(e=>e.querySelector('#poolPiece10')===originalQueue));
assert.equal(doc.getElementById('poolPiece10'),originalQueue);
const result=visibleUnits().find(e=>e.querySelector('#poolPiece10'));
result.querySelector('.settings-result-link').onclick();
assert.equal(search.value,'');assert(visibleUnits().some(e=>e.querySelector('#poolPiece10')===originalQueue));
search.value='no-such-setting-xyz';search.listeners.input[0]();
assert.equal(visibleUnits().length,0);
assert.equal(main.querySelector('.settings-search').querySelector('span').textContent,'No matching settings');
const category=main.querySelector('.settings-sidebar').children.find(b=>b.textContent==='Layer order');
category.onclick();assert.equal(search.value,'');assert.equal(visibleUnits().length,17);
assert.equal(category.getAttribute('aria-current'),'true');
main.open=false;setup.open=true;
openSettingsPage('gameplaySettings',true);
assert(!setup.querySelector('.settings-sidebar').children.some(b=>b.textContent==='Layer order'));
console.log('PASS: settings search, empty state, category selection and setup scope preserve live controls.');

const hints=container=>new Map(container.querySelectorAll('.setting-hint').map(h=>[h.dataset.settingPath,h.dataset.sid]));
const refs=hints(main);
const {settingsInventory}=await import('../tools/settings-inventory.mjs');
const {settingReference}=await import('../web/ui/setting-hints.js');
const {groups}=await settingsInventory();
for(const [group,ids] of groups){
 const [scope,,kind]=group.split('|');
 if(['Action','HUD shortcut','Session or command input','Generated command list','Readout'].includes(kind))continue;
 for(const id of ids)assert.ok(settingReference({id},scope)?.sid,'Missing setting ID for '+scope+' '+id);
}
assert.equal(hints(setup).get('game.debugHeld'),'8064');
assert.equal(refs.get('game.debugCurrent'),'8063');
assert.equal(refs.get('controls.turnAnimationSpeed'),'6001');
assert.equal(refs.get('game.poolPiece1'),'8002');
assert.equal(hints(setup).get('game.poolPiece1'),'8002');
assert.equal(refs.get('viewAppearance.familyOuter.palette[1]'),'1007');
assert.equal(refs.get('viewAppearance.family.explodeSpacing'),'1003');
for(const field of ['explodeMenus','explodeOuterGrids']){
 assert.equal(refs.get('viewAppearance.familyOuter.'+field),'1007');
 assert(!refs.has('viewAppearance.family.'+field));
}
setup.open=false;main.open=true;openSettingsPage();
for(const [value,ids] of [['SID 1007 explode',['viewAppearancefamilyOuter-explodeOuterGrids','viewAppearancefamilyOuter-explodeMenus']],['#6001',['turnAnimationSpeed']]]){
 search.value=value;search.listeners.input[0]();
 assert.deepEqual(visibleUnits().flatMap(e=>e.querySelectorAll('input').map(i=>i.id)).sort(),ids.sort());
}
search.value='';search.listeners.input[0]();
console.log('PASS: search by SID and field, outer-only switches and shared New Game IDs.');

setup.open=false;main.open=true;
openSettingsPage();
const appearanceCategory=main.querySelector('.settings-sidebar').children.find(b=>b.textContent==='Cube Appearances');
const activeCategory=main.querySelector('.settings-sidebar').children.find(b=>b.textContent==='Active (Game)');
assert(!appearanceCategory.hidden);assert(activeCategory.hidden);
appearanceCategory.onclick();assert(!activeCategory.hidden);
for(const view of ['active','reconstructed','stack','family','familyOuter','start','target']){
 openSettingsPage('viewAppearance'+view);
 const preset=doc.getElementById('viewAppearance'+view+'-palettePreset');
 assert(visibleUnits().some(e=>e.querySelector('#'+preset.id)===preset),'Palette selector is on the view page');
 assert(preset.children.some(option=>option.value==='standard'));
 for(const category of ['whole','fragments','extras']){
  const control=doc.getElementById('viewAppearance'+view+'-'+category);
  assert(visibleUnits().some(e=>e.querySelector('#'+control.id)===control));
  assert.deepEqual(control.children.map(c=>c.value),['whole','cubies','solids']);
 }
}
console.log('PASS: all seven appearance pages expose three independent composition selectors.');

const {getViewAppearance}=await import('../web/ui/view-appearance.js');
const gain=doc.getElementById('viewAppearancefamily-cubieScale');
const before=getViewAppearance('family').cubieScale;
gain.value=before===65?70:65;
gain.listeners.input[0]();
assert.equal(getViewAppearance('family').cubieScale,before,'Mesh changes wait for commit');
gain.listeners.change[0]();
assert.equal(getViewAppearance('family').cubieScale,Number(gain.value));
main.listeners.focusin.forEach(listener=>listener({target:gain}));
assert.match(main.querySelector('.setting-default').textContent,/Published default/);

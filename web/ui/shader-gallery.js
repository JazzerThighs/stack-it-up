import {shaderFields,shaderPresets,stages} from '../render/shader-settings.js';

// Stable tile order in shader-gallery.png, independent of menu ordering.
export const tiles=`jelly matte cel crystal chrome brushed porcelain
clay velvet wax pearl iridescent fresnel gooch
marble wood plasma lava aurora normals granite
carbon copper xray kintsugi opal caustics galaxy
hologram halftone hatch stipple woodcut pencil contour
blueprint checker riso glass stripes circuit watercolor
tron stitch wash waves deco cmyk tartan
dither ascii pixel crt dots lcd braille
split bloom mosaic vhs oil vector printer
emboss hex ripple mono negative sepia handheld
virtual cga ega thermal synth blacklight poster
cyanotype amber ice noir solar depth duotone
hue splash newsprint etching arcade pocket neon
machined prism film needlework ocean etch porcelainPrint
lacquer tide quilt space letterpress hive tabloid`.split(/\s+/);
const columns=7,rows=Math.ceil(tiles.length/columns);
const combinations=shaderPresets.filter(([id,,group])=>id==='jelly'||group==='Combinations');

export function createShaderGallery(parent,id,profile,change){
  const root=document.createElement('div'),category=document.createElement('select');
  root.className='setting-row shader-gallery';
  category.id='viewAppearance'+id+'-galleryCategory';
  category.setAttribute('aria-label','Shader gallery category');
  for(const key of ['effect',...stages]){
    const option=document.createElement('option');
    option.value=key;option.textContent=shaderFields[key]?.label??'Combinations';
    category.append(option);
  }
  category.value='effect';
  const help=document.createElement('p'),grid=document.createElement('div');
  help.className='muted';grid.className='shader-choices';
  root.append(category,help,grid);parent.append(root);
  const buttons=new Map();
  function sync(latest){
    profile=latest;
    for(const [key,button] of buttons)button.setAttribute('aria-pressed',String(profile[category.value]===key));
  }
  category.onchange=()=>{
    const field=category.value;
    help.textContent=field==='effect'?'Choose all four stages at once. Your tuning stays in place.':
      'Change only this stage. Samples show each effect on its own.';
    grid.replaceChildren();buttons.clear();
    for(const [value,label] of shaderFields[field]?.options??combinations){
      const button=document.createElement('button'),preview=document.createElement('span'),caption=document.createElement('span');
      button.type='button';button.value=value;caption.textContent=label;
      preview.className='shader-thumb';
      const i=Math.max(0,tiles.indexOf(value));
      preview.style.backgroundSize=columns*100+'% '+rows*100+'%';
      preview.style.backgroundPosition=(i%columns)*100/(columns-1)+'% '+Math.floor(i/columns)*100/(rows-1)+'%';
      button.append(preview,caption);button.onclick=()=>change(field,value);
      buttons.set(value,button);grid.append(button);
    }
    sync(profile);
  };
  category.onchange();
  return sync;
}

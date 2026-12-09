/** Profile-only controls. Presets select stages without discarding tuning. */
export const shaderFields={
  surfaceShader:{label:'Surface shader',options:[
    ['jelly','Default'],['matte','Matte'],['cel','Cel shaded'],['crystal','Crystal'],
    ['chrome','Chrome'],['brushed','Brushed metal'],['porcelain','Porcelain'],['clay','Clay'],
    ['velvet','Velvet'],['wax','Wax'],['pearl','Pearlescent'],['iridescent','Iridescent'],
    ['fresnel','Fresnel'],['gooch','Gooch'],['marble','Marble'],['wood','Wood grain'],
    ['plasma','Plasma'],['lava','Lava lamp'],['aurora','Aurora'],['normals','Surface normals'],
    ['granite','Granite'],['carbon','Carbon fiber'],['copper','Hammered copper'],['xray','Radiograph'],
    ['kintsugi','Kintsugi'],['opal','Fire opal'],['caustics','Water caustics'],['galaxy','Galaxy']
  ]},
  illustrationShader:{label:'Illustration shader',options:[
    ['none','None'],['hologram','Hologram'],['halftone','Comic halftone'],['hatch','Crosshatching'],
    ['stipple','Stippling'],['woodcut','Woodcut'],['pencil','Pencil sketch'],['contour','Topographic'],
    ['blueprint','Blueprint'],['checker','Checkerboard'],['riso','Risograph'],['glass','Stained glass'],
    ['stripes','Isometric stripes'],['circuit','Circuit board'],['watercolor','Watercolor'],['tron','Tron'],
    ['stitch','Cross-stitch'],['wash','Ink wash'],['waves','Seigaiha waves'],['deco','Art deco'],
    ['cmyk','CMYK print'],['tartan','Tartan']
  ]},
  screenShader:{label:'Screen shader',options:[
    ['none','None'],['dither','Dithered'],['ascii','ASCII'],['pixel','Pixel art'],['crt','CRT'],
    ['dots','Dot matrix'],['lcd','LCD'],['braille','Braille'],['split','Chromatic aberration'],
    ['bloom','Neon glow'],['mosaic','Mosaic'],['vhs','VHS'],['oil','Oil paint'],['vector','Vector arcade'],
    ['printer','Thermal printer'],['emboss','Emboss'],['hex','Honeycomb'],['ripple','Ripple glass']
  ]},
  colorProcessing:{label:'Color processing',options:[
    ['original','Original palette'],['mono','Monochrome'],['negative','Negative'],['sepia','Sepia'],
    ['handheld','Game Boy green'],['virtual','Virtual Boy'],['cga','CGA'],['ega','EGA'],
    ['thermal','Heat vision'],['synth','Synthwave'],['blacklight','Blacklight'],['poster','Posterize'],
    ['cyanotype','Cyanotype'],['amber','Amber monitor'],['ice','Ice'],['noir','Film noir'],
    ['solar','Solarize'],['depth','Depth gradient'],['duotone','Duotone'],['hue','Hue shift'],['splash','Color splash']
  ]},
  shaderSurfaceStrength:{label:'Surface strength',value:100,min:0,max:100,unit:'%'},
  shaderIllustrationStrength:{label:'Illustration strength',value:80,min:0,max:100,unit:'%'},
  shaderColorStrength:{label:'Color processing strength',value:100,min:0,max:100,unit:'%'},
  shaderHue:{label:'Hue shift angle',value:120,min:-180,max:180,unit:' deg'},
  shaderAccent:{label:'Color splash target',value:'#ff7600',color:true,help:'Color splash keeps hues near this color and desaturates the rest.'},
  shaderScreenSize:{label:'Screen detail size',value:5,min:2,max:16,unit:' px',help:'ASCII and Dithered use their own size controls.'},
  shaderScreenStrength:{label:'Screen effect strength',value:100,min:0,max:100,unit:'%',help:'Adjusts screen effects other than ASCII and Dithered.'},
  shaderInkDensity:{label:'Ink density',value:100,min:20,max:180,step:5,unit:'%'},
  shaderInk:{label:'Drawing ink',value:'#16152a',color:true},
  shaderPaper:{label:'Paper',value:'#fff1d6',color:true},
  shaderSpace:{label:'Pattern coordinates',options:[['piece','Piece'],['cubie','Cubie'],['cube','Cube'],['screen','Screen']]},
  shaderScale:{label:'Pattern scale',value:100,min:25,max:400,step:5,unit:'%'},
  shaderRotation:{label:'Pattern rotation',value:0,min:-180,max:180,unit:'°'},
  shaderSeed:{label:'Pattern seed',value:0,min:0,max:999},
  shaderSpeed:{label:'Animation speed',value:0,min:0,max:3,step:.1,unit:'×',help:'Animates Hologram, Plasma, Lava lamp, Aurora, Water caustics, Galaxy, VHS and Ripple glass. Zero or reduced motion pauses animation.'},
  shaderPreserveColors:{label:'Keep piece hues',value:1,checkbox:true,help:'Turn off to tint materials and illustrations with the filter color.'},
  shaderTint:{label:'Filter color',unless:'shaderPreserveColors',value:'#4deaff',color:true},
  shaderColorInfluence:{label:'Filter color influence',unless:'shaderPreserveColors',value:75,min:0,max:100,unit:'%'},
  shaderBrightness:{label:'Brightness',value:100,min:0,max:200,unit:'%'},
  shaderContrast:{label:'Contrast',value:100,min:0,max:200,unit:'%'}
};
export const shaderDefaults=Object.fromEntries(Object.entries(shaderFields).map(([key,s])=>[key,s.options?.[0][0]??s.value]));
export const stages=['surfaceShader','illustrationShader','screenShader','colorProcessing'];
// The UI, uniform bindings and GLSL share the same stage-local indices.
export const shaderCodes=Object.fromEntries(stages.map(k=>[k,Object.fromEntries(
  shaderFields[k].options.map(([id],i)=>[id,i])
)]));
export function shaderConstants(stage,prefix){
  return Object.entries(shaderCodes[stage]).map(([id,i])=>'const int '+prefix+'_'+id.toUpperCase()+'='+i+';').join('\n');
}
const recipes=[
  ['newsprint','Sunday comics','cel','halftone','none','poster'],
  ['etching','Copperplate','gooch','hatch','none','sepia'],
  ['arcade','Arcade cabinet','chrome','none','crt','ega'],
  ['pocket','Pocket console','cel','none','lcd','handheld'],
  ['neon','Neon nights','fresnel','circuit','bloom','synth'],
  ['machined','Technical drawing','matte','blueprint','none','original'],
  ['prism','Prism','iridescent','glass','none','original'],
  ['film','Old cinema','porcelain','stipple','vhs','noir'],
  ['needlework','Needlepoint','velvet','stitch','none','poster'],
  ['ocean','Deep sea','aurora','contour','bloom','ice'],
  ['etch','Oscilloscope','gooch','none','vector','amber'],
  ['porcelainPrint','Painted tiles','porcelain','watercolor','mosaic','original'],
  ['lacquer','Gold lacquer','kintsugi','deco','none','original'],
  ['tide','Tide pool','caustics','waves','ripple','original'],
  ['quilt','Patchwork','velvet','tartan','none','original'],
  ['space','Starlight','galaxy','none','bloom','original'],
  ['letterpress','Letterpress','matte','woodcut','emboss','duotone'],
  ['hive','Opal hive','opal','none','hex','original'],
  ['tabloid','Sunday supplement','cel','cmyk','none','splash']
];
export const shaderPresets=[['jelly','Default'],...stages.flatMap(k=>shaderFields[k].options.slice(1).map(([id,title])=>[id,title,shaderFields[k].label])),
  ...recipes.map(([id,title])=>[id,title,'Combinations'])];
const presets=new Map(shaderPresets.map(([effect])=>[effect,Object.freeze(Object.fromEntries(
  stages.map(k=>[k,Object.hasOwn(shaderCodes[k],effect)?effect:shaderDefaults[k]])
))]));
for(const [id,,...values] of recipes)presets.set(id,Object.freeze(Object.fromEntries(stages.map((k,i)=>[k,values[i]]))));
export function presetStages(effect){
  return presets.get(effect)??presets.get('jelly');
}
export function shaderPreset(profile){
  const enabled=stages.filter(k=>profile[k]!==shaderDefaults[k]);
  if(!enabled.length)return 'jelly';
  if(enabled.length===1)return profile[enabled[0]];
  return recipes.find(([id])=>stages.every(k=>profile[k]===presets.get(id)[k]))?.[0]??'custom';
}
export function usesPattern(s){
  return s.illustrationShader!=='none'||shaderCodes.surfaceShader[s.surfaceShader]>=3;
}
export function validShaderField(key,value){
  const spec=shaderFields[key];
  if(spec.options)return spec.options.some(([id])=>value===id);
  if(spec.color)return typeof value==='string' && /^#[a-f0-9]{6}$/i.test(value);
  if(spec.checkbox)return value===0||value===1;
  return Number.isFinite(value)&&value>=spec.min&&value<=spec.max&&Math.abs(value/(spec.step||1)-Math.round(value/(spec.step||1)))<1e-6;
}
// An authored or saved legacy effect owns the complete stage selection.
// A partial modern override can still inherit its parent's other stages.
export function shaderOverrides(values){
  return presets.has(values.effect)?{...presetStages(values.effect),...values}:values;
}

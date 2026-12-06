import {CubeStack,moveLabels,explorerMoveLabels} from '../../engine/coordinates.js';
import {kinds,mechanism,reference,schematic,figureImage} from '../../vendor/cube-mechanism/design.js';
import {meshPart} from './mesh.js';
import {partAxes,assembleCube} from './surface.js';
import {package3mf} from './archive.js';

const types='<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="txt" ContentType="text/plain"/><Default Extension="html" ContentType="text/html"/></Types>';
const rels='<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" Target="/3D/3dmodel.model"/></Relationships>';
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const number=v=>String(Number(v.toFixed(8)));

export function makeKitParts(cells,frame){
  if(!Array.isArray(cells)||cells.length!==27)throw Error('A complete 3 by 3 by 3 snapshot is required.');
  return Array.from({length:27},(_,i)=>{
    const cell=cells[i];
    if(!cell || !/^#[0-9a-f]{6}$/i.test(cell.color))throw Error('Invalid color for cube cell '+i+'.');
    const xyz=CubeStack.xyz(i),labels=frame==='game'?moveLabels:explorerMoveLabels;
    const position=CubeStack.moves.slice(0,6).map(([,axis,layer],move)=>xyz[axis]===layer?labels[move]:'').join('');
    const kind=kinds[position.length],tag=position||'origin';
    // Bed placement flips local Y and Z. Record the resulting directions so
    // identical filament doesn't make a center's orientation ambiguous.
    const directions=position?partAxes(i).map((a,k)=>{
      const axis=Math.abs(a)-1,layer=(k===0?a:-a)>0?2:0;
      return labels[CubeStack.moves.findIndex(([,d,l])=>d===axis && l===layer)];
    }).join(' / '):'any';
    return {kind,color:cell.color.toUpperCase(),name:tag+' '+kind+' - '+cell.label,index:i,directions};
  });
}

export async function printableCube({cells,title,width,gap,frame,geometry}){
  const design=mechanism(width);
  if(!Number.isFinite(gap)||gap<0||gap>1000)throw Error('Choose a part spacing from 0 to 1000 mm.');
  const parts=makeKitParts(cells,frame),palette=[...new Set(parts.map(p=>p.color))];
  const assembled=assembleCube(design,geometry);
  const resources=['<basematerials id="1">'+palette.map(color=>'<base name="'+color+'" displaycolor="'+color+'FF"/>').join('')+'</basematerials>'];
  const meshes=new Map(),objects=new Map(),items=[],supported=[];
  let nextId=2,x=0,y=0,rowDepth=0;
  for(const [i,part] of parts.entries()){
    const surface=assembled[i];
    const shape=surface?part.kind+'-'+i:part.kind;
    if(!meshes.has(shape)){
      const {vertices,triangles,size,supported:hasBacking}=meshPart(design,part.kind,surface);
      if(hasBacking)supported.push(i);
      const vertexXml=vertices.map(p=>'<vertex x="'+number(p[0])+'" y="'+number(p[1])+'" z="'+number(p[2])+'"/>').join('');
      const triangleXml=triangles.map(([a,b,c])=>'<triangle v1="'+a+'" v2="'+b+'" v3="'+c+'"/>').join('');
      meshes.set(shape,{size,xml:'<mesh><vertices>'+vertexXml+'</vertices><triangles>'+triangleXml+'</triangles></mesh>'});
    }
    const mesh=meshes.get(shape),key=shape+part.color;
    if(!objects.has(key)){
      const id=nextId++;objects.set(key,id);
      resources.push('<object id="'+id+'" type="model" name="'+key+'" pid="1" pindex="'+palette.indexOf(part.color)+'">'+mesh.xml+'</object>');
    }
    const instance=nextId++;
    resources.push('<object id="'+instance+'" type="model" name="'+escape(part.name)+'" partnumber="cell-'+i+'"><components><component objectid="'+objects.get(key)+'"/></components></object>');
    if(i && i%6===0){x=0;y+=rowDepth+gap;rowDepth=0;}
    items.push('<item objectid="'+instance+'" transform="1 0 0 0 1 0 0 0 1 '+number(x)+' '+number(y)+' 0"/>');
    x+=mesh.size[0]+gap;rowDepth=Math.max(rowDepth,mesh.size[1]);
  }
  const xml='<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">'+escape(title)+'</metadata><metadata name="Description">Captured-foot cube, '+width+' mm. Six M3 x 12 screws. See Metadata/assembly.txt.</metadata><resources>'+resources.join('')+'</resources><build>'+items.join('')+'</build></model>';
  const guide=[title,width+' mm cube. One core, six centers, twelve edges and eight corners.',
    'Print each named object separately. Assign filament using the material colors. Use removable supports where needed, including under the core arms. Clear the tracks and screw bores.',
    'Tap each core pilot M3. Attach five centers with M3 x 12 mm socket-head screws. Leave enough play for each center to rotate. Insert the edges and corners in their labeled positions, then install the last center. Adjust all six screws evenly.',
    'Positions use the active screen\'s face letters. Directions show where the original plate +X / +Y / +Z axes point on the assembled cube. Mark parts before removing them. Empty game cells are neutral cubies.',
    'Assembled clearance between cubie envelopes is 1 mm. '+(supported.length?'Resampled with internal backing at cells '+supported.join(', ')+'.':'All outer parts use direct triangle cuts.'),
    'Design reference: Zeng et al. (2018), '+reference,schematic,'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Local adaptation with new dimensions, clearances and M3 screw seats.',
    '',...parts.map(p=>'Cell '+p.index+' | '+p.name+' | '+p.color+' | '+p.directions)];
  const rows=parts.map(p=>'<tr><td>'+p.index+'</td><td>'+escape(p.name)+'</td><td><span style="display:inline-block;width:2em;background:'+p.color+'">&nbsp;</span> '+p.color+'</td><td>'+p.directions+'</td></tr>').join('');
  const sheet='<!doctype html><meta charset="utf-8"><title>'+escape(title)+' assembly</title><h1>'+escape(title)+'</h1><p>'+width+' mm turning cube</p>'+
    '<ol>'+guide.slice(2,6).map(line=>'<li>'+escape(line)+'</li>').join('')+'</ol><figure><img src="'+figureImage+'" alt="Exploded reference showing the center shaft, center, edge and corner"><figcaption><a href="'+schematic+'">Figure 9, Zeng et al. (2018)</a>, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The print dimensions and screw seats are a local adaptation.</figcaption></figure>'+
    '<table><thead><tr><th>Cell</th><th>Position and identity</th><th>Filament</th><th>Plate +X / +Y / +Z</th></tr></thead><tbody>'+rows+'</tbody></table>';
  return package3mf([['[Content_Types].xml',types],['_rels/.rels',rels],['3D/3dmodel.model',xml],['Metadata/assembly.txt',guide.join('\n')],['Metadata/assembly.html',sheet]]);
}

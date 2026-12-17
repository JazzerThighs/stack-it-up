import assert from 'node:assert/strict';
import {saveDocument,chunkSize} from '../../web/platform/documents.js';

// Inspect exported models after reassembling the production transfer blocks.
// The host picker and disk writes have separate Rust and device checks.
export async function transmittedModel(source,name){
  const original=source instanceof Blob?new Uint8Array(await source.arrayBuffer()):source;
  const copy=new Uint8Array(original.byteLength);
  let next=0,finished=false;
  const result=await saveDocument(source,name,{native:true,async call(command,data,options){
    if(command==='begin_file'){
      assert.deepEqual(data,{name,size:copy.length});
      return 'model';
    }
    if(command==='append_file'){
      assert.deepEqual(options.headers,{'x-transfer':'model','x-offset':String(next)});
      assert(data.length>0&&data.length<=chunkSize);
      copy.set(data,next);next+=data.length;
      return;
    }
    assert.equal(command,'finish_file');
    assert.deepEqual(data,{id:'model'});
    assert.equal(next,copy.length);
    finished=true;
    return 'saved';
  }});
  assert.equal(result.status,'saved',result.message);
  assert(finished);
  assert.deepEqual(copy,original);
  return copy;
}

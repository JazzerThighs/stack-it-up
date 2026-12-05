// OPC (3MF) uses a ZIP container. Include a stored fallback for browsers
// without raw DEFLATE support. All entries have ASCII paths and UTF-8 contents.
const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
  return n>>>0;
});
const utf8=new TextEncoder();
function header(bytes,signature){
  const buffer=new Uint8Array(bytes),view=new DataView(buffer.buffer);
  view.setUint32(0,signature,true);
  return {buffer,u16:(i,v)=>view.setUint16(i,v,true),u32:(i,v)=>view.setUint32(i,v,true)};
}
export async function package3mf(files){
  const local=[],central=[];
  let offset=0;
  for(const [path,text] of files){
    const name=utf8.encode(path),raw=utf8.encode(text);
    let crc=0xffffffff;
    for(const byte of raw)crc=crcTable[(crc^byte)&255]^(crc>>>8);
    crc=(~crc)>>>0;
    let data=raw,method=0,compressor;
    try{compressor=new CompressionStream('deflate-raw');}catch{}
    if(compressor){
      const stream=new Blob([raw]).stream().pipeThrough(compressor);
      data=new Uint8Array(await new Response(stream).arrayBuffer());method=8;
    }
    const file=header(30,0x04034b50),dir=header(46,0x02014b50);
    file.u16(4,20);file.u16(8,method);file.u16(12,33);file.u32(14,crc);
    file.u32(18,data.length);file.u32(22,raw.length);file.u16(26,name.length);
    dir.u16(4,20);dir.u16(6,20);dir.u16(10,method);dir.u16(14,33);dir.u32(16,crc);
    dir.u32(20,data.length);dir.u32(24,raw.length);dir.u16(28,name.length);dir.u32(42,offset);
    local.push(file.buffer,name,data);central.push(dir.buffer,name);
    offset+=30+name.length+data.length;
  }
  const end=header(22,0x06054b50);
  end.u16(8,files.length);end.u16(10,files.length);
  end.u32(12,central.reduce((n,b)=>n+b.length,0));end.u32(16,offset);
  return new Blob([...local,...central,end.buffer],{type:'model/3mf'});
}

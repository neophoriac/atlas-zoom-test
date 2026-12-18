// Temporary benchmark transport. Keep the unmodified renderer's usual
// image validation, decoding, scheduling and GPU work on every tile request.
const original=window.fetch.bind(window);
const prefix=new URL('tiles/',document.baseURI).href;
let hits=0,misses=0,loading;
async function install(){
 const response=await original('./pin-check/course.bin',{signal:AbortSignal.timeout(60000)});
 if(!response.ok)throw Error('Course download failed');
 const data=await response.arrayBuffer();
 const start=4+new DataView(data).getUint32(0,true);
 const entries=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,start-4)));
 const tiles=new Map(entries.map(([name,offset,size])=>[prefix+name,new Uint8Array(data,start+offset,size)]));
 window.fetch=async function(input,init){
  if(typeof input!=='string'||!input.startsWith(prefix)||(init?.method&&init.method!=='GET'))return original(input,init);
  init?.signal?.throwIfAborted();
  const tile=tiles.get(input);
  if(!tile){
   misses++;
   return original(input,init);
  }
  hits++;
  return new Response(tile,{headers:{'Content-Type':'image/jpeg','Content-Length':String(tile.byteLength)}});
 };
}
export function loadPack(){
 return loading??=install().catch(error=>{loading=undefined;throw error});
}
export function packStats(){return {memoryHits:hits,memoryMisses:misses}}


import {openViewer,renderer,showPins,pinsVisible} from './viewer.mjs';
// Same world coordinates, easing and durations as webkit-after.cjs.
const start={zoom:2,center:[0,0],bearing:0,pitch:0};
const trip=[[4,0,1450],[4,240,950],[2,240,1450]];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(test,signal){
 const deadline=performance.now()+35000;
 for(;;){
  signal.throwIfAborted();
  if(test())return;
  if(performance.now()>deadline)throw Error('Map loading timed out. Check Wi-Fi and retry.');
  await sleep(100);
 }
}
async function settle(signal){
 await sleep(500);
 await waitFor(()=>{
  const r=renderer(),art=r.getStats().artwork;
  if(art.failures||art.sources.some(s=>s.shown&&s.nativeError))throw Error('A map tile failed to load. Retry the comparison.');
  return !r.map.isMoving()&&r.map.areTilesLoaded()&&!art.loading&&!art.queued;
 },signal);
}
export async function load(size,pins,view,signal){
 openViewer(size);
 await waitFor(()=>renderer()?.getStats().interactionReady,signal);
 const r=renderer(),art=r.getStats().artwork;
 if(art.tileSize!==size||art.backend!=='maplibre-native-raster')throw Error('Unexpected artwork size. Reload the test.');
 if(pinsVisible()!==pins)showPins(pins);
 r.map.jumpTo(view??start);
 await waitFor(()=>pinsVisible()===pins,signal);
 await settle(signal);
}
function measure(map,[zoom,dx,duration],signal){
 signal.throwIfAborted();
 const lng=dx/8192*180;
 const gaps=[],initial=renderer().getStats().artwork;
 return new Promise((resolve,reject)=>{
  const cancel=()=>finish(signal.reason);
  const timeout=setTimeout(()=>finish(Error('Camera timed out. Try again.')),8000);
  function finish(error){
   clearTimeout(timeout);map.off('render',paint);signal.removeEventListener('abort',cancel);
   if(error)return reject(error);
   if(gaps.length<2||Math.abs(map.getZoom()-zoom)>.001||Math.abs(map.getCenter().lng-lng)>.001||Math.abs(map.getCenter().lat)>.001)
    return reject(Error('Camera moved off course. Leave the map untouched and retry.'));
   const end=renderer().getStats().artwork;
   resolve({gaps,bytes:end.requestBytes-initial.requestBytes,requests:end.requests-initial.requests});
  }
  function paint(){
   const now=performance.now();
   gaps.push(Math.round((now-last)*10)/10);last=now;
   if(!map.isMoving())finish();
  }
  signal.addEventListener('abort',cancel,{once:true});
  map.on('render',paint);
  let last=performance.now();
  try{map.easeTo({zoom,center:[lng,0],bearing:0,pitch:0,duration,easing:t=>t,essential:true})}catch(e){finish(e)}
 });
}
export async function compare(order,pins,controller,progress){
 const {signal}=controller,runs=[];
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const abort=()=>controller.abort(Error('Test stopped. Keep this tab visible and leave the map untouched.'));
 const options={signal,capture:true,passive:true};
 const input=e=>{if(!e.target.closest?.('[data-stop]')&&e.key!=='Tab')abort()};
 for(const event of ['pointerdown','touchstart','wheel','keydown'])document.addEventListener(event,input,options);
 document.addEventListener('visibilitychange',abort,options);
 window.addEventListener('resize',abort,options);
 motion.addEventListener('change',abort,options);
 const canvas=renderer().map.getCanvas(),width=canvas.width,height=canvas.height;
 try{
  for(const size of order){
   const legs=[];
   progress(size,'Loading');
   if(order.length>1)await load(size,pins,start,signal);
   const map=renderer().map;
   for(const label of order.length===1 ? ['First pass','Repeat'] : ['Warm-up','Measuring']){
    progress(size,label);
    map.jumpTo(start);
    await settle(signal);
    if(map.getCanvas().width!==width||map.getCanvas().height!==height||pinsVisible()!==pins||
      Math.abs(map.getZoom()-2)>.001||Math.abs(map.getCenter().lng)>.001||Math.abs(map.getCenter().lat)>.001)
     throw Error('Map settings changed. Retry with the phone upright.');
    for(const step of trip){
     legs.push(await measure(map,step,signal));
     await settle(signal);
    }
   }
   runs.push({size,legs});
  }
  return {runs,pins,width,height};
 }finally{controller.abort()}
}
export function summary(run,index=1){
 const legs=run.legs.slice(index*3,index*3+3),gaps=legs.flatMap(l=>l.gaps);
 const rate=list=>(1000*list.length/list.reduce((a,b)=>a+b,0)).toFixed(1);
 return [rate(gaps),...legs.map(l=>rate(l.gaps)),gaps.filter(g=>g>33.4).length,Math.max(...gaps).toFixed(1)+' ms'];
}

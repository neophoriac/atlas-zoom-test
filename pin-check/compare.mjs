import {load,compare,summary} from '../runner.mjs';
import {renderer} from '../viewer.mjs';
import {loadPack,packStats} from './pack.mjs';

const $=s=>document.querySelector('#trial '+s);
const run=$('#run'), send=$('#send'), progress=$('#progress'), details=$('#details'), note=$('#notice');
const entry=document.querySelector('template[data-atlas-map]').content.querySelector('#atlas-data');
const payload=JSON.parse(entry.textContent);
const local=location.protocol==='http:';
const order=location.hash==='#new-first'?['New','Original']:['Original','New'];
const values={}, report={};
let active;
function expand(on){
 details.hidden=!on;
 $('#options').setAttribute('aria-expanded',String(on));
}
$('#options').onclick=()=>expand(details.hidden);
$('[data-stop]').onclick=()=>active?.abort(new Error('Stopped. Reload to try again.'));
function midpoint(leg){
 let t=0, peak=0;
 for(const gap of leg.gaps){
  if(t<=750 && t+gap>=700)peak=Math.max(gap,peak);
  t+=gap;
 }
 return Math.round(peak);
}
async function prepare(label,signal){
 const folder=label==='Original'?'assets/atlas-lib/':'pin-check/new/';
 payload.config.rendererAssets=folder;
 entry.textContent=JSON.stringify(payload);
 await load(256,true,null,signal);
 const viewer=renderer(), map=viewer.map;
 const sdk=await import(new URL(folder+'maplibre-gl.mjs',document.baseURI).href);
 if(!(map instanceof sdk.Map)||viewer.getStats().places!==16089)throw Error('The expected map or pins did not load. Reload to retry.');
}
async function measure(label,signal){
 const counter=packStats();
 const controller=new AbortController();
 const cancel=()=>controller.abort(signal.reason);
 signal.addEventListener('abort',cancel,{once:true});
 try {
  signal.throwIfAborted();
  const r=await compare([256],true,controller,(_,stage)=>{ progress.querySelector('span').textContent=label+' · '+stage; });
  const a=r.runs[0],pass=summary(a,0),repeat=summary(a,1);
  const hits=packStats().memoryHits-counter.memoryHits;
  if(packStats().memoryMisses||!hits||renderer().getStats().artwork.failures)throw Error('The preloaded tiles did not cover this run. Reload to retry.');
  const gaps=a.legs.flatMap(l=>l.gaps);
  const drawn=renderer().map.queryRenderedFeatures().filter(f=>f.source==='atlas-places').length;
  values[label]=[pass[0],repeat[0],gaps.filter(g=>g>33.4).length,Math.round(Math.max(...gaps)),midpoint(a.legs[2]),midpoint(a.legs[5])];
  report[label]=[r.width,r.height,renderer().getStats().places,drawn,hits,...values[label].map(Number),...pass.slice(1,4).map(Number),...repeat.slice(1,4).map(Number)];
 } finally { signal.removeEventListener('abort',cancel); }
}
function display(){
 const rows=['First · redraws/s','Repeat · redraws/s','Gaps over 33 ms','Longest gap (ms)','Level 3 · first (ms)','Level 3 · repeat (ms)'];
 const body=$('tbody');body.replaceChildren();
 for(const [i,title] of rows.entries()){
  const row=body.insertRow(),th=document.createElement('th');
  th.scope='row';th.textContent=title;row.append(th);
  for(const name of ['Original','New'])row.insertCell().textContent=values[name][i];
 }
 $('#caption').textContent='Level 3 shows the longest gap near halfway through each zoom out. Lower is better for gaps.';
 $('#results').hidden=false;
 send.textContent=local?'Send to PC':'Copy results';
}
run.onclick=async()=>{
 if(run.dataset.done){location.reload();return}
 if(active)return;
 const ctrl=active=new AbortController();
 expand(false);$('#actions').hidden=true;progress.hidden=false;
 $('[data-stop]').focus({preventScroll:true});
 try{
  for(const [i,label] of order.entries()){
   if(i){progress.querySelector('span').textContent='Loading '+label;await prepare(label,ctrl.signal)}
   await measure(label,ctrl.signal);
  }
  report.order=order[0]==='New'?1:0;
  report.screen=[devicePixelRatio,+matchMedia('(pointer:coarse)').matches,+matchMedia('(prefers-reduced-motion:reduce)').matches,+isSecureContext];
  display();
 }catch(e){note.textContent=e.message}
 finally{
  progress.hidden=true;$('#actions').hidden=false;expand(true);active=null;
  run.dataset.done='1';run.textContent='Reload test';
  ($('#results').hidden?run:send).focus({preventScroll:true});
 }
};
send.onclick=async()=>{
 try{
  if(local){
   const r=await fetch('./results',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
   if(!r.ok)throw Error();
   send.textContent='Sent to PC';
  }else{
   await navigator.clipboard.writeText('Atlas pin comparison · Pages\n'+JSON.stringify(report));
   send.textContent='Copied';
  }
 }catch{note.textContent='Take a screenshot of the results to share them.'}
};
async function init(){
 try{
  await loadPack();
  await prepare(order[0],new AbortController().signal);
  run.disabled=false;run.textContent='Run comparison';
 }catch(e){run.disabled=false;run.dataset.done='1';run.textContent='Reload test';note.textContent=e.message}
}
init();

import {load,compare,summary} from './runner.mjs';
import {pose,showPins,renderer} from './viewer.mjs';
const trial=document.querySelector('#trial'),find=s=>trial.querySelector(s);
const toggle=find('#options'),details=find('#details'),notice=find('#notice'),pins=find('#pins');
const run=find('#run'),send=find('#send'),progress=find('#progress'),actions=find('#actions');
let current=256,busy=false,running,reverse=false,last;
const sizes=[...trial.querySelectorAll('[data-size]')];
const first=sizes.length===0;
function expand(open){
 details.hidden=!open;
 toggle.setAttribute('aria-expanded',String(open));
}
function lock(value){
 busy=value;
 for(const el of [...sizes,pins,run,send])el.disabled=value;
}
function mark(size){
 current=size;
 for(const el of sizes)el.setAttribute('aria-pressed',String(+el.dataset.size===size));
}
function display(report){
 const rows=['Overall','Zoom in','Pan','Zoom out','Gaps over 33 ms','Longest gap'];
 const columns=first?[0,1].map(i=>summary(report.runs[0],i)):[256,512].map(size=>summary(report.runs.find(r=>r.size===size)));
 const body=find('tbody');body.replaceChildren();
 for(const [i,title] of rows.entries()){
  const row=body.insertRow(),th=document.createElement('th');th.scope='row';th.textContent=title;row.append(th);
  for(const column of columns)row.insertCell().textContent=column[i];
 }
 find('#caption').textContent=(report.pins?'All pins':'Pins hidden')+(first?' · Same map, 256 px tiles.':' · '+report.runs[0].size+' px first. Only the second pass counts.');
 find('#results').hidden=false;
 send.textContent='Copy results';
}
async function select(size,view){
 lock(true);notice.textContent='';run.textContent='Loading map…';
 mark(size);
 try{
  await load(size,pins.checked,view,new AbortController().signal);
  run.textContent=first?'Run comparison':reverse?'Run again · 512 first':last?'Run again · 256 first':'Run comparison';
 }catch(e){notice.textContent=e.message;run.textContent='Retry loading';expand(true)}
 finally{lock(false)}
}
toggle.onclick=()=>expand(details.hidden);
for(const button of sizes)button.onclick=()=>{
 const next=+button.dataset.size;
 expand(false);
 if(next!==current)select(next,pose());
};
pins.onchange=()=>showPins(pins.checked);
find('[data-stop]').onclick=()=>running?.abort(Error('Test stopped. No partial results were saved.'));
run.onclick=async()=>{
 if(busy)return;
 if(run.textContent==='Retry loading')return select(current);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){
  notice.textContent='Turn off Reduce Motion for the camera test.';return;
 }
 const previous=current,restore=pose();
 lock(true);expand(false);actions.hidden=true;progress.hidden=false;
 running=new AbortController();find('[data-stop]').focus({preventScroll:true});
 let message='';
 try{
  last=await compare(first?[256]:reverse?[512,256]:[256,512],pins.checked,running,(size,stage)=>{
   progress.querySelector('span').textContent=size+' px · '+stage;
  });
  reverse=!reverse;display(last);
 }catch(e){message=e.message}
 finally{
  running=undefined;
  progress.querySelector('span').textContent='Returning to map';
  if(first){
   const map=renderer().map;
   map.stop();map.jumpTo(restore);lock(false);
   run.textContent='Reload for new test';
   run.onclick=()=>location.reload();
  }else await select(previous,restore);
  actions.hidden=false;progress.hidden=true;expand(true);
  if(message)notice.textContent=message;
  run.focus({preventScroll:true});
 }
};
send.onclick=async()=>{
 if(!last||busy)return;
 const report=['Atlas · GitHub Pages · 256 px',last.width+' × '+last.height+' · '+(last.pins?'All pins':'Pins hidden'),...Array.from(find('table').rows,row=>Array.from(row.cells,cell=>cell.textContent).join(' | ')),JSON.stringify(last)].join('\n');
 try{await navigator.clipboard.writeText(report);send.textContent='Copied';notice.textContent='Paste the results into the chat.'}
 catch{notice.textContent='Take a screenshot of the table to share your results.'}
};
select(current);

// Only one Atlas project and WebGL canvas are active at a time.
const project=document.querySelector('[data-atlas-project]');
let owner;
export function openViewer(size){
 owner?.destroy();
 if(size!==256)throw Error('This test uses 256 px tiles.');
 owner=window.mountAtlasProject(project,{state:{map:'hyrule'}});
}
export function renderer(){return project.querySelector('#atlas-map')?.atlasRenderer}
export function pinsVisible(){return !!renderer()?.map.getStyle().sources['atlas-places']?.data?.features?.length}
export function showPins(on){project.querySelector(on?'#atlas-show-all':'#atlas-hide-all').click()}
export function pose(){
 const map=renderer()?.map;
 return map&&{center:map.getCenter().toArray(),zoom:map.getZoom(),bearing:0,pitch:0};
}

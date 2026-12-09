import {shuffle,takeCard} from './session.js';
import {copy} from '../data/copy.js';
import {interpret,format} from './reading.js';
import {spreads,selectionLayout,exhibitionLayout} from './spreads.js';
let spreadId='time';
const $=id=>document.getElementById(id);
const table=$('table'), pieces=$('pieces'), slots=$('slots'), act=$('act');
const viewport=$('viewport'), surface=$('surface');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let catalog=[], remaining=[], placed=[], phase='idle', n=3, cursor=0;
let journal=[];
let epoch=0, timer=0, raf=0, snapping=false, gesture=null, auto=false, opening=[];
let W=0,H=0,bw=0,bh=0,step=0, deck, anchors=[], lastPick=0;
let activeSlot=0;
const nodes=new Map(), poses=new WeakMap();
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const duration=ms=>reduced.matches?0:ms;
const exhibiting=()=>phase==='full'||phase==='reading';
function dimensions(){
  table.classList.toggle('exhibiting',exhibiting());
  $('chart-tools').hidden=!exhibiting();
  W=viewport.clientWidth;
  const shelf=selectionLayout(n,placed.length,W,viewport.clientHeight);
  viewport.style.setProperty('--shelf-min',shelf.minHeight+'px');
  H=viewport.clientHeight;
  deck=shelf.deck;bw=deck.w;bh=deck.h;
  surface.style.setProperty('--deck-y',deck.y+'px');
  step=Math.max(23,Math.min(bw*.36,W/14+7));
  const frame=exhibiting()?exhibitionLayout(spreads[spreadId],W,H):shelf;
  surface.style.width=frame.width+'px';surface.style.height=frame.height+'px';
  anchors=frame.anchors;
  if(exhibiting())buildMap(frame);
}
function buildMap({coords,columns,rows}){
  const map=$('spread-map');
  map.style.setProperty('--columns',columns+1);map.style.setProperty('--rows',rows+1);
  for(const [i,[x,y]] of coords.entries()){
    let button=map.children[i];
    if(!button){
      button=document.createElement('button');button.type='button';
      button.onclick=()=>locate(i);map.append(button);
    }
    button.textContent=spreads[spreadId].positions[i].label;
    button.style.left=((x+.5)/(columns+1)*100)+'%';button.style.top=((y+.5)/(rows+1)*100)+'%';
  }
  while(map.children.length>coords.length)map.lastChild.remove();
  markPosition();
}
function markPosition(){
  for(const [i,button] of Array.from($('spread-map').children).entries()){
    button.setAttribute('aria-current',String(i===activeSlot));
    slots.children[i]?.classList.toggle('current',i===activeSlot);
  }
  $('current-slot').textContent=(activeSlot+1)+' / '+n+' · '+spreads[spreadId].positions[activeSlot].label;
  placed.forEach((v,i)=>{v.el.tabIndex=i===activeSlot?0:-1;});
  $('prev-slot').disabled=activeSlot===0;$('next-slot').disabled=activeSlot===n-1;
}
function locate(index,instant=false){
  if(!exhibiting())return;
  activeSlot=clamp(index,0,n-1);markPosition();
  const p=anchors[activeSlot];
  viewport.scrollTo({left:p.x-viewport.clientWidth/2,top:p.y+12-viewport.clientHeight/2,
    behavior:instant||reduced.matches?'instant':'smooth'});
}
$('prev-slot').onclick=()=>locate(activeSlot-1);
$('next-slot').onclick=()=>locate(activeSlot+1);
function move(el,{x,y,w,r=0},instant=false){
  const t='translate3d('+(x-bw/2)+'px,'+(y-bh/2)+'px,0) rotate('+r+'deg) scale('+w/bw+')';
  el.style.width=bw+'px';el.style.height=bh+'px';
  el.style.transformOrigin='center';el.classList.toggle('live',instant);
  el.style.transform=t;el.style.setProperty('--untilt',(-r*.32)+'deg');
  poses.set(el,{x,y,w,r});
}
function make(card){
  const el=document.createElement('button');el.className='piece';el.type='button';el.tabIndex=-1;
  el.dataset.card=card.id;el.setAttribute('aria-label',copy.controls.select);
  el.innerHTML='<span class="lift"><span class="orientation"><span class="turn"><span class="back"></span><span class="front"></span></span></span></span>';
  pieces.append(el);nodes.set(card.id,el);return el;
}
function slotLayout(){
  while(slots.children.length<n){
    const el=document.createElement('div');el.className='slot';el.setAttribute('aria-hidden','true');el.innerHTML='◇<span></span>';slots.append(el);
  }
  while(slots.children.length>n)slots.lastChild.remove();
  anchors.forEach((p,i)=>{
    const el=slots.children[i];el.hidden=!p.visible;
    el.style.cssText='width:'+p.w+'px;height:'+p.h+'px;transform:translate('+(p.x-p.w/2)+'px,'+(p.y-p.h/2)+'px)';
    el.classList.toggle('next',!exhibiting()&&placed.length===i);
    el.classList.toggle('current',exhibiting()&&activeSlot===i);
    el.firstElementChild.textContent=spreads[spreadId].positions[i].label;
  });
}
function fanPose(d){
  const span=W<620?4.5:7, u=clamp(d/span,-1.2,1.2);
  return {x:W/2+d*step,y:deck.y+u*u*deck.curve,w:bw*(1-.12*Math.min(1,Math.abs(u))),r:u*(W<620?13:21)};
}
function stackPose(d){
  return {x:W/2+d*1.35,y:deck.y-Math.abs(d)*.65,w:bw,r:d*1.15};
}
let layoutKey='';
function layout(instant=false){
  const key=[W,H,n,phase,placed.length].join('/');
  if(key!==layoutKey){dimensions();slotLayout();layoutKey=[W,H,n,phase,placed.length].join('/');}
  const picking=phase==='choose'||phase==='placing', stack=phase==='idle'||phase==='shuffle';
  const focus=clamp(Math.round(cursor),0,remaining.length-1);
  const radius=stack?4:(W<620?6:8);
  const shown=new Set(placed.map(v=>v.card.id));
  if(picking||stack){
    for(let i=Math.max(0,focus-radius);i<Math.min(remaining.length,focus+radius+1);i++){
      const card=remaining[i],d=i-cursor;
      const el=nodes.get(card.id)||make(card);shown.add(card.id);
      if(gesture?.mode==='lift'&&gesture.el===el)continue;
      el.disabled=phase!=='choose';el.tabIndex=picking&&i===focus?0:-1;
      el.classList.toggle('selectable',picking);el.style.zIndex=String(120-Math.round(Math.abs(d)*4)+(d>0?1:0));
      el.style.opacity=picking?String(clamp(radius+.45-Math.abs(d),0,1)):'1';
      move(el,stack?stackPose(d):fanPose(d),instant);
    }
  }
  for(const [id,el] of nodes){
    if(!shown.has(id)){
      nodes.delete(id);
      if(!stack&&!picking&&!reduced.matches){
        el.classList.remove('selectable');el.disabled=true;
        const a=el.animate([{transform:el.style.transform,opacity:1},{transform:'translate('+ (W/2-bw/2)+'px,'+(H*.86-bh/2)+'px) scale(.17)',opacity:0}],{duration:360,fill:'forwards'});
        a.finished.then(()=>el.remove()).catch(()=>el.remove());
      }else el.remove();
    }
  }
  placed.forEach((v,i)=>{v.el.hidden=!anchors[i].visible;v.el.style.zIndex=String(200+i);move(v.el,anchors[i],instant);});
}
function ui(){
  const full=phase==='full'||phase==='reading';
  $('phase').textContent=copy.states.phase[phase];
  $('count').textContent=placed.length+' / '+n;
  $('hint').textContent=copy.states.hint[phase];
  act.textContent=copy.states.action[auto?"auto":phase];
  act.disabled=auto||phase==='placing'||!catalog.length;
  $('restart').hidden=!full&&phase!=='choose';
  $('question').disabled=phase!=='idle';$('spread-select').disabled=phase!=='idle';$('rev').disabled=phase!=='idle';
  placed.forEach((v,i)=>{v.el.disabled=!full;v.el.tabIndex=full&&i===activeSlot?0:-1;});
}
function stopScroll(){cancelAnimationFrame(raf);raf=0;snapping=false;}
function reset(){
  activeSlot=0;$('map-panel').open=false;viewport.scrollTo(0,0);
  $('question').value='';$('reading').hidden=true;$('reading').replaceChildren();
  epoch++;clearTimeout(timer);stopScroll();for(const a of opening)a.cancel();opening=[];
  gesture=null;auto=false;phase='idle';journal=[];placed=[];nodes.clear();pieces.replaceChildren();
  remaining=catalog;cursor=Math.floor(remaining.length/2);layout(true);ui();
}
function begin(){
  if(phase!=='idle'||!catalog.length)return;
  remaining=shuffle(catalog,$('rev').checked);cursor=Math.floor(remaining.length/2);phase='shuffle';journal=[{event:'shuffle',order:remaining.map(({id,reversed})=>({id,reversed}))}];layout(true);ui();
  if(reduced.matches){openFan();return;}
  opening=[...nodes.values()].map((el,i)=>{
    const t=el.style.transform,index=remaining.findIndex(c=>c.id===el.dataset.card),dir=index%2?-1:1;
    el.style.zIndex=String(100+index);
    return el.animate([{transform:t},{transform:t+' translate('+dir*bw*.72+'px,-6px) rotate('+dir*7+'deg)',offset:.32},{transform:t+' translate('+dir*bw*.13+'px,'+(-4-i%3*2)+'px)',offset:.56+i%4*.035},{transform:t}],{duration:645,easing:'cubic-bezier(.3,.05,.25,1)'});
  });
  timer=setTimeout(openFan,650);
}
function openFan(){
  if(phase!=='shuffle')return;
  clearTimeout(timer);for(const a of opening)a.cancel();opening=[];
  phase='choose';
  // Seed newly visible edge cards at the stack before they fan out.
  const radius=W<620?6:8;
  remaining.slice(Math.max(0,cursor-radius),cursor+radius+1).forEach(c=>{if(!nodes.has(c.id))move(make(c),stackPose(0),true)});
  pieces.getBoundingClientRect();layout();
  if(!reduced.matches)for(const [id,el] of nodes){const lag=Math.min(88,Math.abs(remaining.findIndex(c=>c.id===id)-cursor)*10);el.style.transitionDelay=lag+'ms';setTimeout(()=>el.style.transitionDelay='',560);}
  ui();
}
function centerOn(target,ms=220){
  stopScroll();target=clamp(Math.round(target),0,remaining.length-1);
  if(reduced.matches||Math.abs(cursor-target)<.01){cursor=target;layout(true);return;}
  const from=cursor,start=performance.now();snapping=true;
  function tick(now){const p=Math.min(1,(now-start)/ms);cursor=from+(target-from)*(1-(1-p)**3);layout(true);
    if(p<1)raf=requestAnimationFrame(tick);else stopScroll();}
  raf=requestAnimationFrame(tick);
}
function pick(el){
  if(phase!=='choose'||!el||el.dataset.placed!==undefined)return;
  const i=remaining.findIndex(c=>c.id===el.dataset.card);if(i<0)return;neighborShift(el,false);el.style.removeProperty('--neighbor-shift');el.style.transitionDelay='';
  stopScroll();lastPick=performance.now();const card=takeCard(remaining,i);
  journal.push({event:'draw',index:i,id:card.id,reversed:card.reversed,slot:placed.length});
  const v={card,el,shown:false};placed.push(v);el.dataset.placed=String(placed.length-1);el.style.opacity='1';
  el.classList.remove('selectable');el.setAttribute('aria-label',spreads[spreadId].positions[placed.length-1].label+copy.controls.reveal);
  const print=document.createElement('span');print.className='print';
  const img=new Image();img.alt='';img.src='assets/cards/'+card.id+'.webp';
  const mark=document.createElement('span');mark.className='mark';mark.textContent=card.mark;
  const title=document.createElement('small');title.textContent=card.title;
  print.append(img,mark,title);el.querySelector('.front').append(print);v.img=img;
  cursor=clamp(Math.round(cursor)-(i<cursor?1:0),0,remaining.length-1);
  phase='placing';layout();ui();
  const finish=()=>{phase=placed.length===n?'full':'choose';layout();ui();if(exhibiting())locate(0,true);};
  if(reduced.matches)finish();else timer=setTimeout(finish,340);
}
async function reveal(v){
  if(!v||v.shown||v.loading||!['full','reading'].includes(phase))return;
  const id=epoch;v.loading=true;
  try{if(!v.img.complete||!v.img.naturalWidth){if(v.img.complete)v.img.src='assets/cards/'+v.card.id+'.webp';await v.img.decode();}}
  catch{if(id===epoch)$('hint').textContent=copy.controls.imageFailure;return;}
  finally{v.loading=false;}
  if(id!==epoch)return;
  v.shown=true;v.el.classList.toggle('reverse',v.card.reversed);v.el.classList.add('revealed');
  v.el.setAttribute('aria-label',v.card.title+'，'+(v.card.reversed?copy.reader.reversed:copy.reader.upright)+copy.controls.zoom);
  if(placed.every(x=>x.shown)){phase='reading';renderReading();}ui();
}
async function sequence(){
  if(auto)return;const id=epoch;auto=true;ui();
  for(const [i,v] of placed.entries()){if(epoch!==id)return;if(!v.shown){locate(i);await reveal(v);if(epoch!==id)return;if(!v.shown)break;await wait(duration(270));}}
  if(id===epoch){auto=false;ui();}
}
function zoom(v){
  showArt(v.card,v.img.src,true);
}
function showArt(card,src,withDirection){
  const im=new Image();im.src=src;im.alt=card.title+' · '+card.operator;
  im.classList.toggle('inverted',!!card.reversed);
  const parts=[card.mark,card.title,card.operator,card.en];
  if(withDirection)parts.push(copy.reader[card.reversed?'reversed':'upright']);
  $('large').replaceChildren(im);$('caption').textContent=parts.join(' · ');
  $('zoom').showModal();
}
function primaryAction(){if(phase==='idle')begin();else if(phase==='shuffle')openFan();else if(phase==='choose')pick(nodes.get(remaining[Math.round(cursor)].id));else if(phase==='full')sequence();else if(phase==='reading'){$('reading').tabIndex=-1;$('reading').focus();$('reading').scrollIntoView({block:'start'});}}
let touchAction=null,lastTouchAction=-Infinity;
act.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')touchAction={id:e.pointerId,x:e.clientX,y:e.clientY};});
act.addEventListener('pointercancel',()=>touchAction=null);
act.addEventListener('pointerup',e=>{if(touchAction?.id===e.pointerId&&Math.hypot(e.clientX-touchAction.x,e.clientY-touchAction.y)<9){lastTouchAction=performance.now();primaryAction();}touchAction=null;});
act.onclick=e=>{const touchClick=e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents;if(e.detail<2&&(!touchClick||performance.now()-lastTouchAction>700))primaryAction();};
$('restart').onclick=reset;
const selector=$('spread-select');
for(const [id,config] of Object.entries(spreads))selector.add(new Option(config.name,id));
selector.value=spreadId;
selector.onchange=()=>{
  if(phase!=='idle')return;
  spreadId=selector.value;n=spreads[spreadId].positions.length;layoutKey='';layout();ui();
};
$('offline').onclick=async()=>{
  const button=$('offline'),status=$('offline-status');button.disabled=true;
  status.textContent=copy.controls.offlineSaving;
  try{
    const reg=await navigator.serviceWorker.register('./offline.js');
    const worker=reg.installing||reg.waiting||reg.active,channel=new MessageChannel();
    if(!worker)throw Error();
    if(worker.state!=='activated')await new Promise((resolve,reject)=>{
      function changed(){
        if(worker.state==='activated'||worker.state==='redundant'){
          worker.removeEventListener('statechange',changed);
          if(worker.state==='activated')resolve();else reject(Error());
        }
      }
      worker.addEventListener('statechange',changed);changed();
    });
    const saved=new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error()),120000);
      channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data);};
    });
    worker.postMessage('prepare',[channel.port2]);
    if(!await saved)throw Error();
    status.textContent=copy.controls.offlineReady;
  }catch{status.textContent=copy.controls.offlineFailure;}
  finally{button.disabled=false;}
};
$('help').onclick=()=>$('guide').showModal();
table.addEventListener('click',e=>{
  const el=e.target.closest('.piece');if(!el)return;
  if(el.hasAttribute('data-placed')){
    if(performance.now()-lastPick<220)return;
    const i=Number(el.dataset.placed);activeSlot=i;markPosition();
    const v=placed[i];if(v.shown)zoom(v);else reveal(v);
  }else if(e.detail===0)pick(el);
});
function neighborShift(el, active){
  const i=remaining.findIndex(c=>c.id===el?.dataset.card);
  if(i<0)return;
  for(const direction of [-1,1]){
    const neighbor=nodes.get(remaining[i+direction]?.id);
    neighbor?.style.setProperty('--neighbor-shift',active?direction*3+'px':'0px');
  }
}
table.addEventListener('pointerover',e=>{if(phase==='choose'&&e.pointerType==='mouse')neighborShift(e.target.closest('.piece'),true);});
table.addEventListener('pointerout',e=>neighborShift(e.target.closest('.piece'),false));
table.addEventListener('pointerdown',e=>{
  if(phase!=='choose'||gesture||e.button!==0)return;
  const el=e.target.closest('.piece');if(!el||el.dataset.placed!==undefined)return;
  const stopping=snapping;stopScroll();
  gesture={el,id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,time:e.timeStamp,v:0,start:cursor,pose:poses.get(el),mode:stopping?'stop':'pending'};
  table.setPointerCapture(e.pointerId);
});
table.addEventListener('pointermove',e=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(g.mode==='stop')return;
  if(g.mode==='pending'&&Math.max(Math.abs(dx),Math.abs(dy))>7)g.mode=dy < -Math.abs(dx)*1.15?'lift':'pan';
  if(g.mode==='pan'){cursor=clamp(g.start-dx/step,0,remaining.length-1);g.v=.65*g.v+.35*(g.lastX-e.clientX)/Math.max(1,e.timeStamp-g.time)/step;layout(true);}
  if(g.mode==='lift'){g.el.classList.remove('selectable');g.el.style.zIndex='400';move(g.el,{...g.pose,x:g.pose.x+dx,y:g.pose.y+dy,r:0},true);}
  g.lastX=e.clientX;g.time=e.timeStamp;
});
function endPointer(e,cancel=false){
  const g=gesture;if(!g||g.id!==e.pointerId)return;
  gesture=null;if(table.hasPointerCapture(g.id))table.releasePointerCapture(g.id);
  if(cancel){centerOn(cursor);layout();return;}
  if(g.mode==='pending'||(g.mode==='lift'&&g.y-e.clientY>Math.min(64,bh*.25)))pick(g.el);
  else if(g.mode==='pan'){const velocity=e.timeStamp-g.time>80||reduced.matches?0:g.v;centerOn(cursor+clamp(velocity*140,-8,8),velocity?360:180);}
  else if(g.mode==='stop')centerOn(cursor,150);
  else layout();
}
table.onpointerup=e=>endPointer(e);table.onpointercancel=e=>endPointer(e,true);
table.onlostpointercapture=e=>endPointer(e,true);
table.addEventListener('wheel',e=>{
  if(phase!=='choose'||gesture)return;e.preventDefault();stopScroll();clearTimeout(timer);
  const delta=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;
  cursor=clamp(cursor+delta*(e.deltaMode===1?16:1)/step,0,remaining.length-1);layout(true);
  timer=setTimeout(()=>{if(phase==='choose'&&!gesture)centerOn(cursor,180)},110);
},{passive:false});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&gesture){endPointer({pointerId:gesture.id},true);return;}
  if(exhibiting()&&e.target.closest?.('.piece[data-placed]')&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();locate(activeSlot+(e.key==='ArrowRight'?1:-1));
    placed[activeSlot].el.focus({preventScroll:true});return;
  }
  if(phase!=='choose'||document.querySelector('dialog[open]')||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();stopScroll();cursor=clamp(Math.round(cursor)+(e.key==='ArrowRight'?1:-1),0,remaining.length-1);layout(reduced.matches);
  nodes.get(remaining[cursor].id)?.focus({preventScroll:true});
});
window.addEventListener('blur',()=>{if(gesture)endPointer({pointerId:gesture.id},true);stopScroll();});
new ResizeObserver(()=>{layoutKey='';if(gesture)endPointer({pointerId:gesture.id},true);layout(true);if(exhibiting())locate(activeSlot,true)}).observe(viewport);
let meanings={},sources={};
function paragraph(parent,tag,content){
  const el=document.createElement(tag);el.textContent=content;parent.append(el);return el;
}
function sourceLink(parent,text,href){
  const a=paragraph(parent,'a',text);
  a.href=href;a.target='_blank';a.rel='noopener noreferrer';
}
function evidence(parent,row){
  const panel=document.createElement('details');parent.append(panel);
  paragraph(panel,'summary',copy.reader.evidence);
  paragraph(panel,'h4',copy.reader.traditional);
  paragraph(panel,'p',row.record.symbol+' · '+row.keywords.join('、'));
  if(row.record.imageReading)paragraph(panel,'p',row.record.imageReading);
  if(row.position)paragraph(panel,'p',row.position.label+' · '+row.position.meaning);
  paragraph(panel,'h4',copy.reader.historical);
  const quote=paragraph(panel,'blockquote',row.side.historical);quote.lang='en';
  for(const source of [sources.waite,sources.starTarot]){
    sourceLink(panel,source.label,source.url);paragraph(panel,'p',source.note);
    if(source.license)sourceLink(panel,copy.reader.license,source.license);
  }
  paragraph(panel,'h4',copy.reader.modern);
  paragraph(panel,'p',row.record.modern.core);
  for(const sample of row.record.modern.contexts){
    paragraph(panel,'h5',sample.heading);paragraph(panel,'p',sample.text);
  }
  sourceLink(panel,sources.tarovia.label,sources.tarovia.url);
  sourceLink(panel,copy.reader.cardSource,row.record.modern.url);
  sourceLink(panel,copy.reader.license,sources.tarovia.license);
  paragraph(panel,'p',sources.tarovia.note);
}
function renderReading(){
  const target=$('reading');target.replaceChildren();target.hidden=false;
  const result=interpret($('question').value,placed.map(v=>v.card),spreads[spreadId],meanings);
  const intro=document.createElement('div');intro.className='overview';target.append(intro);
  paragraph(intro,'h2',copy.reader.title);
  if($('question').value.trim())paragraph(intro,'p',$('question').value.trim()).className='asked';
  paragraph(intro,'h3',copy.reader.overview);
  for(const b of result.synthesis)paragraph(intro,'p',b.text);
  paragraph(target,'h3',copy.reader.chapters);
  const chapters=document.createElement('div');chapters.className='chapters';target.append(chapters);
  chapters.setAttribute('role','group');chapters.setAttribute('aria-label',copy.reader.chapterList);
  let index=0,mode='deep';
  const buttons=result.rows.map((row,i)=>{
    const button=paragraph(chapters,'button',row.position.label);button.type='button';
    button.onclick=()=>{index=i;showChapter();};return button;
  });
  const folio=document.createElement('div');folio.className='folio';target.append(folio);
  const figure=document.createElement('figure'),art=document.createElement('button'),img=new Image();
  art.type='button';art.append(img);art.onclick=()=>zoom(placed[index]);figure.append(art);
  const caption=paragraph(figure,'figcaption','');folio.append(figure);
  const sheet=document.createElement('div');folio.append(sheet);
  const title=paragraph(sheet,'h3','');title.setAttribute('aria-live','polite');
  const controls=document.createElement('div');controls.className='reading-modes';sheet.append(controls);
  for(const key of ['short','deep']){
    const button=paragraph(controls,'button',copy.reader[key]);button.type='button';button.dataset.mode=key;
    button.onclick=()=>{mode=key;showChapter();};
  }
  const section=document.createElement('article');sheet.append(section);
  const paging=document.createElement('div');paging.className='chapter-paging';sheet.append(paging);
  const previous=paragraph(paging,'button',copy.ui.previous),next=paragraph(paging,'button',copy.ui.next);
  paging.hidden=result.rows.length===1;
  for(const [button,delta] of [[previous,-1],[next,1]]){
    button.type='button';button.onclick=()=>{
      index+=delta;showChapter();title.tabIndex=-1;title.focus({preventScroll:true});folio.scrollIntoView({block:'start'});
    };
  }
  function showChapter(){
    const row=result.rows[index];
    previous.disabled=index===0;next.disabled=index===result.rows.length-1;
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
    for(const btn of controls.children)btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
    const src=placed[index].img.src;
    if(img.src!==src&&!reduced.matches){
      for(const animation of img.getAnimations())animation.cancel();
      img.animate([{opacity:.55},{opacity:1}],{duration:180,easing:'ease-out'});
    }
    img.src=src;img.alt=row.card.title+' · '+row.card.operator;
    img.classList.toggle('inverted',row.card.reversed);art.setAttribute('aria-label',img.alt+copy.controls.zoom);
    caption.textContent=row.card.mark+' · '+row.card.en;
    title.textContent=row.position.label+' · '+row.card.title+' · '+row.card.operator+'｜'+copy.reader[row.dir];
    section.replaceChildren();
    if(mode==='deep'){
      paragraph(section,'h4',copy.reader.terra);paragraph(section,'p',row.blocks[0].text);
      paragraph(section,'h4',copy.reader.orientation);paragraph(section,'p',row.blocks[1].text);
    }
    paragraph(section,'h4',copy.reader.position);paragraph(section,'p',row.blocks[2].text);
    if(mode==='deep')evidence(section,row);
  }
  showChapter();
  const log=document.createElement('details');target.append(log);
  paragraph(log,'summary',copy.reader.log);
  for(const event of journal.slice(1))paragraph(log,'p',format(copy.reader.logLine,{
    slot:spreads[spreadId].positions[event.slot].label,index:event.index+1,id:event.id,
    direction:copy.reader[event.reversed?'reversed':'upright']}));
}
function showEntry(){
  const card=catalog.find(c=>c.id===$('catalog-list').value);
  if(!card)return;
  const entry=$('entry'),record=meanings[card.id];entry.replaceChildren();
  const figure=document.createElement('figure'),button=document.createElement('button'),img=new Image();
  button.type='button';img.alt=card.title+' · '+card.operator;img.src='assets/cards/'+card.id+'.webp';
  button.setAttribute('aria-label',img.alt+copy.controls.zoom);button.onclick=()=>showArt(card,img.src,false);
  button.append(img);figure.append(button);paragraph(figure,'figcaption',card.mark+' · '+card.en);entry.append(figure);
  const notes=document.createElement('div');entry.append(notes);
  paragraph(notes,'h3',card.title+' · '+card.operator);
  const byline=paragraph(notes,'p',copy.suits[record.arcana]+'　');byline.className='byline';
  sourceLink(byline,copy.ui.operatorProfile,record.prts);
  paragraph(notes,'p',record.terra);
  for(const dir of ['upright','reversed']){
    const side=record[dir],keywords=record[dir+'_keywords'];
    const section=document.createElement('section');section.className='direction-note';notes.append(section);
    paragraph(section,'h4',copy.reader[dir]+' · '+keywords.join('、'));
    paragraph(section,'p',side.essay+side.limit);paragraph(section,'p',side.advice);
    evidence(section,{record,side,keywords});
  }
}
function filterCatalog(){
  const select=$('catalog-list'),previous=select.value,suit=$('suit-filter').value;
  const filtered=catalog.filter(c=>!suit||meanings[c.id].arcana===suit);
  select.replaceChildren(...filtered.map(c=>new Option(c.mark+' · '+c.title+' · '+c.operator,c.id)));
  if(filtered.some(c=>c.id===previous))select.value=previous;
  if($('library').open)showEntry();
}
$('suit-filter').onchange=filterCatalog;
$('catalog-list').onchange=showEntry;
$('atlas').onclick=()=>{showEntry();$('library').showModal();};
async function readJSON(path){const r=await fetch(path);if(!r.ok)throw Error(path);return r.json();}
try{
  const [deck,book]=await Promise.all([readJSON('data/deck.json'),readJSON('data/meanings.json')]);
  catalog=deck;meanings=book.cards;sources=book.sources;
  $('suit-filter').add(new Option(copy.ui.allSuits,''));
  for(const [id,label] of Object.entries(copy.suits))$('suit-filter').add(new Option(label,id));
  filterCatalog();
  reset();
}
catch{$('hint').textContent=copy.controls.loadFailure;}


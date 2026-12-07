const deck = [
  ['MA02','II','女祭司','The High Priestess','初雪'],
  ['MA13','XIII','死神','Death','归溟幽灵鲨'],
  ['WA06','VI','权杖六','Six of Wands','耀骑士临光'],
  ['CU07','VII','圣杯七','Seven of Cups','塑心'],
  ['SW10','X','宝剑十','Ten of Swords','黑键'],
  ['PE08','VIII','星币八','Eight of Pentacles','森蚺']
];
const $ = id => document.getElementById(id);
let pool = [...deck], current, state = 'ready';
function card(data, extra, interactive=false) {
  const [id,num,cn,en,operator] = data;
  const el = document.createElement(interactive ? 'button' : 'div');
  el.className = 'card ' + extra;
  el.innerHTML = '<span class="face"><span class="painting"><img src="legacy/art/'+id+'.webp" alt=""><span class="num">'+num+'</span></span><span class="plate"><strong>'+cn+'</strong><small lang="en">'+en+'</small></span></span><span class="back"><span class="seal">✧</span></span>';
  if (interactive) {
    el.classList.add('interactive');
    el.setAttribute('aria-label','翻开抽到的牌');
    el.onclick = () => { if(state === 'drawn') reveal(); };
  } else el.setAttribute('aria-label', cn+' · '+operator);
  return el;
}
function count() {
  $('remaining').textContent = pool.length+' / 6';
  $('pips').innerHTML = deck.map((_,i)=>'<i class="'+(i<pool.length?'':'used')+'"></i>').join('');
}
function label(s){ $('action').innerHTML=s+' <span aria-hidden="true">✧</span>'; }
function draw() {
  if (!pool.length) pool=[...deck];
  const buf=new Uint32Array(1), limit=2**32-(2**32%pool.length);
  do {crypto.getRandomValues(buf);} while(buf[0]>=limit);
  current=pool.splice(buf[0]%pool.length,1)[0];
  state='drawn';
  $('fan').replaceChildren(card(current,'hidden-face',true));
  $('heading').textContent='牌已抽出';
  $('hint').textContent='轻触牌背，翻开这张牌。';
  label('翻开牌面'); count();
}
function reveal(){
  state='shown';
  const el=$('fan').firstElementChild;
  el.classList.remove('hidden-face','interactive');
  el.disabled=true;
  el.setAttribute('aria-label',current[2]+' · '+current[4]);
  $('heading').textContent=current[2];
  $('hint').textContent=current[4]+' · '+current[3];
  label(pool.length?'再抽一张':'重新洗牌并抽取');
}
$('fan').append(card(deck[5],'side left'),card(deck[2],'side right'),card(deck[0],''));
$('action').onclick=()=>state==='drawn'?reveal():draw();
count();

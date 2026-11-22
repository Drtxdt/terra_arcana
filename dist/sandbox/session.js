export const spreads = {
  1: {cols:1, labels:['单牌']}, 3: {cols:3, labels:['过去','现在','未来']},
  8: {cols:4, labels:Array.from({length:8},(_,i)=>'牌位'+('一二三四五六七八'[i]))}
};
function randomBelow(n) {
  const ceiling = 2**32 - 2**32%n, word=new Uint32Array(1);
  do { crypto.getRandomValues(word); } while(word[0]>=ceiling);
  return word[0]%n;
}
export function shuffle(cards, reversible, random=randomBelow) {
  let deck=cards.map(card=>({...card,reversed:false}));
  for(let i=deck.length-1;i>0;i--){const j=random(i+1);[deck[i],deck[j]]=[deck[j],deck[i]];}
  if(reversible) for(let pass=0;pass<5;pass++) {
    const lo=Math.ceil(deck.length/4),hi=Math.floor(3*deck.length/4);
    const left=deck.slice(0,lo+random(hi-lo+1)),right=deck.slice(left.length);
    const turn=random(2)?left:right;
    for(const card of turn)card.reversed=!card.reversed;
    let a=0,b=0;deck=[];
    while(a<left.length||b<right.length){
      const l=left.length-a,r=right.length-b;
      deck.push(random(l+r)<l?left[a++]:right[b++]);
    }
  }
  return deck;
}

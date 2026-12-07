export const spreads = {
  1: {cols:1, labels:['单牌']}, 3: {cols:3, labels:['过去','现在','未来']},
  8: {cols:4, labels:Array.from({length:8},(_,i)=>'牌位'+('一二三四五六七八'[i]))}
};

export function randomBelow(bound, nextWord = secureWord) {
  const range = 2 ** 32;
  if (!Number.isInteger(bound) || bound < 1 || bound > range) throw new RangeError('Invalid bound');
  const limit = range - range % bound;
  let word;
  do { word = nextWord(); } while (word >= limit);
  return word % bound;
}
function secureWord() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}
export function shuffle(cards, reversible, random = randomBelow) {
  if (new Set(cards.map(c => c.id)).size !== cards.length) throw new Error('Duplicate card');
  const deck = cards.slice();
  for (let i = deck.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map(card => ({...card, reversed: reversible && random(2) === 1}));
}
export function takeCard(deck, index) {
  if (!Number.isInteger(index) || index < 0 || index >= deck.length) throw new RangeError('Invalid draw');
  return deck.splice(index, 1)[0];
}

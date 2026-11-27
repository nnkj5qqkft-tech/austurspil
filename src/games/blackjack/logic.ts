/** Blackjack rules — pure functions, no rendering. Single 52-card deck, dealer stands on all 17s. No wagering. */

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';
export interface Card { rank: Rank; suit: Suit; id: string }

export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const RANKS: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const RESHUFFLE_AT = 15;

export function createDeck(): Card[] {
  return SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit, id: `${rank}${suit}` })));
}

/** Fisher–Yates with injectable RNG (returns 0..1). Does not mutate input. */
export function shuffle<T>(arr: readonly T[], rand: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const cardValue = (r: Rank) => (r === 'A' ? 1 : ['J', 'Q', 'K'].includes(r) ? 10 : Number(r));

/** Hand total with aces counted as 1, and one ace promoted to 11 if it doesn't bust. */
export function handValue(cards: readonly Card[]): { total: number; soft: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of cards) { total += cardValue(c.rank); if (c.rank === 'A') aces++; }
  if (aces > 0 && total + 10 <= 21) return { total: total + 10, soft: true };
  return { total, soft: false };
}

export const isBlackjack = (cards: readonly Card[]) => cards.length === 2 && handValue(cards).total === 21;
export const isBust = (cards: readonly Card[]) => handValue(cards).total > 21;
/** Dealer draws below 17 and stands on every 17, soft or hard. */
export const dealerShouldDraw = (cards: readonly Card[]) => handValue(cards).total < 17;

export type Outcome = 'blackjack' | 'win' | 'loss' | 'push';
export type Phase = 'idle' | 'player' | 'dealer' | 'done';

export interface Round {
  deck: Card[];
  player: Card[];
  dealer: Card[];
  phase: Phase;
  outcome: Outcome | null;
  reason: string;
  reshuffled: boolean;
}

export function newShoe(rand: () => number): Card[] { return shuffle(createDeck(), rand); }

export const emptyRound = (deck: Card[]): Round => ({ deck, player: [], dealer: [], phase: 'idle', outcome: null, reason: '', reshuffled: false });

function draw(deck: Card[]): [Card, Card[]] {
  if (deck.length === 0) throw new Error('Deck exhausted');
  return [deck[0], deck.slice(1)];
}

/** Compare finished hands. Assumes dealer has completed drawing. */
export function settle(player: readonly Card[], dealer: readonly Card[]): { outcome: Outcome; reason: string } {
  const p = handValue(player).total;
  const d = handValue(dealer).total;
  const pBJ = isBlackjack(player), dBJ = isBlackjack(dealer);
  if (pBJ && dBJ) return { outcome: 'push', reason: 'Both have Blackjack.' };
  if (pBJ) return { outcome: 'blackjack', reason: 'Natural Blackjack!' };
  if (dBJ) return { outcome: 'loss', reason: 'Dealer has Blackjack.' };
  if (p > 21) return { outcome: 'loss', reason: `Bust with ${p}.` };
  if (d > 21) return { outcome: 'win', reason: `Dealer busts with ${d}.` };
  if (p > d) return { outcome: 'win', reason: `${p} beats ${d}.` };
  if (p < d) return { outcome: 'loss', reason: `Dealer's ${d} beats ${p}.` };
  return { outcome: 'push', reason: `Both on ${p} — push.` };
}

/** Deal a new round: player, dealer, player, dealer. Reshuffles a fresh deck if too few cards remain. */
export function deal(prevDeck: Card[], rand: () => number): Round {
  let deck = prevDeck;
  let reshuffled = false;
  if (deck.length < RESHUFFLE_AT) { deck = newShoe(rand); reshuffled = true; }
  const player: Card[] = [], dealer: Card[] = [];
  let c: Card;
  [c, deck] = draw(deck); player.push(c);
  [c, deck] = draw(deck); dealer.push(c);
  [c, deck] = draw(deck); player.push(c);
  [c, deck] = draw(deck); dealer.push(c);
  const round: Round = { deck, player, dealer, phase: 'player', outcome: null, reason: '', reshuffled };
  if (isBlackjack(player) || isBlackjack(dealer)) {
    const s = settle(player, dealer);
    return { ...round, phase: 'done', ...s };
  }
  return round;
}

export function hit(r: Round): Round {
  if (r.phase !== 'player') return r;
  const [c, deck] = draw(r.deck);
  const player = [...r.player, c];
  const { total } = handValue(player);
  if (total > 21) return { ...r, deck, player, phase: 'done', outcome: 'loss', reason: `Bust with ${total}.` };
  if (total === 21) return { ...r, deck, player, phase: 'dealer' }; // auto-stand on 21
  return { ...r, deck, player };
}

export function stand(r: Round): Round {
  if (r.phase !== 'player') return r;
  return { ...r, phase: 'dealer' };
}

/** Advance the dealer by one card, or settle if the dealer stands. Lets the UI animate each draw. */
export function dealerStep(r: Round): Round {
  if (r.phase !== 'dealer') return r;
  if (dealerShouldDraw(r.dealer)) {
    const [c, deck] = draw(r.deck);
    return { ...r, deck, dealer: [...r.dealer, c] };
  }
  return { ...r, phase: 'done', ...settle(r.player, r.dealer) };
}

/** Run the dealer to completion (used by tests and reduced-motion mode). */
export function playDealer(r: Round): Round {
  let cur = r;
  for (let i = 0; i < 20 && cur.phase === 'dealer'; i++) cur = dealerStep(cur);
  return cur;
}

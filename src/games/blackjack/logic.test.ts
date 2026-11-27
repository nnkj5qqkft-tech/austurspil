import { describe, expect, it } from 'vitest';
import { createDeck, deal, dealerShouldDraw, handValue, hit, isBlackjack, playDealer, settle, shuffle, stand, type Card, type Rank } from './logic';
import { mulberry32 } from '../../lib/rng';

const c = (rank: Rank, suit: Card['suit'] = 'S'): Card => ({ rank, suit, id: `${rank}${suit}${Math.random()}` });
const hand = (...r: Rank[]) => r.map((x) => c(x));
/** Build a deck whose top cards are given in deal order, padded with 2s to avoid reshuffle. */
const stacked = (...r: Rank[]) => [...hand(...r), ...Array.from({ length: 30 }, () => c('2', 'C'))];
const noRand = () => 0;

describe('deck', () => {
  it('has 52 unique cards', () => {
    const d = createDeck();
    expect(d).toHaveLength(52);
    expect(new Set(d.map((x) => x.id)).size).toBe(52);
  });
  it('shuffle is a permutation and does not mutate', () => {
    const d = createDeck();
    const s = shuffle(d, mulberry32(7));
    expect(s).toHaveLength(52);
    expect(new Set(s.map((x) => x.id))).toEqual(new Set(d.map((x) => x.id)));
    expect(d[0].id).toBe('AS');
    expect(s.map((x) => x.id).join()).not.toBe(d.map((x) => x.id).join());
  });
});

describe('hand values', () => {
  it('counts face cards as 10', () => expect(handValue(hand('K', 'Q')).total).toBe(20));
  it('counts a single ace as 11 when safe (soft)', () => expect(handValue(hand('A', '6'))).toEqual({ total: 17, soft: true }));
  it('demotes ace to 1 to avoid busting', () => expect(handValue(hand('A', '6', '9'))).toEqual({ total: 16, soft: false }));
  it('handles multiple aces', () => {
    expect(handValue(hand('A', 'A')).total).toBe(12);
    expect(handValue(hand('A', 'A', '9')).total).toBe(21);
    expect(handValue(hand('A', 'A', 'A', 'A')).total).toBe(14);
    expect(handValue(hand('A', 'A', 'A', 'A', '7')).total).toBe(21);
    expect(handValue(hand('A', 'A', 'K', 'K')).total).toBe(22);
  });
  it('identifies naturals only on two cards', () => {
    expect(isBlackjack(hand('A', 'K'))).toBe(true);
    expect(isBlackjack(hand('A', '5', '5'))).toBe(false);
  });
});

describe('dealer', () => {
  it('stands on all 17s including soft 17', () => {
    expect(dealerShouldDraw(hand('10', '6'))).toBe(true);
    expect(dealerShouldDraw(hand('10', '7'))).toBe(false);
    expect(dealerShouldDraw(hand('A', '6'))).toBe(false);
  });
});

describe('rounds', () => {
  it('player natural wins immediately', () => {
    const r = deal(stacked('A', '9', 'K', '7'), noRand);
    expect(r.phase).toBe('done');
    expect(r.outcome).toBe('blackjack');
  });
  it('dealer natural beats a non-natural player', () => {
    const r = deal(stacked('10', 'A', '9', 'K'), noRand);
    expect(r.phase).toBe('done');
    expect(r.outcome).toBe('loss');
  });
  it('both naturals push', () => {
    const r = deal(stacked('A', 'A', 'K', 'Q'), noRand);
    expect(r.outcome).toBe('push');
  });
  it('player bust loses without dealer drawing', () => {
    let r = deal(stacked('10', '9', '6', '7', 'K'), noRand);
    r = hit(r);
    expect(r.player).toHaveLength(3);
    expect(r.phase).toBe('done');
    expect(r.outcome).toBe('loss');
    expect(r.dealer).toHaveLength(2);
  });
  it('dealer bust gives the player a win', () => {
    // player 10+8=18, dealer 10+6=16 then draws K → 26
    let r = deal(stacked('10', '10', '8', '6', 'K'), noRand);
    r = playDealer(stand(r));
    expect(r.dealer).toHaveLength(3);
    expect(r.outcome).toBe('win');
  });
  it('equal totals push', () => {
    let r = deal(stacked('10', '10', '8', '8'), noRand);
    r = playDealer(stand(r));
    expect(r.outcome).toBe('push');
  });
  it('multi-ace player hand stays alive and can win', () => {
    // player A + A = 12, hits 8 → 20; dealer 10 + 7 = 17 stands
    let r = deal(stacked('A', '10', 'A', '7', '8'), noRand);
    expect(handValue(r.player).total).toBe(12);
    r = hit(r);
    expect(handValue(r.player).total).toBe(20);
    r = playDealer(stand(r));
    expect(r.outcome).toBe('win');
  });
  it('hitting to 21 auto-stands', () => {
    let r = deal(stacked('5', '10', '6', '7', 'K'), noRand);
    r = hit(r);
    expect(handValue(r.player).total).toBe(21);
    expect(r.phase).toBe('dealer');
  });
  it('reshuffles a fresh deck when low', () => {
    const r = deal(hand('2', '3'), mulberry32(3));
    expect(r.reshuffled).toBe(true);
    expect(r.deck).toHaveLength(48);
  });
  it('settle compares totals', () => {
    expect(settle(hand('10', '9'), hand('10', '8')).outcome).toBe('win');
    expect(settle(hand('10', '7'), hand('10', '8')).outcome).toBe('loss');
  });
});

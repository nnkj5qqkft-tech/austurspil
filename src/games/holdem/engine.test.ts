import { describe, expect, it } from 'vitest';
import { bestCategory, bestHand, compareHands, deal, decidingIndex, evaluate5, exampleOf, matchup, winners, type Card, type Category } from './engine';
import { mulberry32 } from '../../lib/rng';

/** Parse "As Kd 10h" → cards. */
const h = (s: string): Card[] => s.trim().split(/\s+/).map((t) => {
  const rank = t.slice(0, -1).toUpperCase() as Card['rank'];
  const suit = t.slice(-1).toUpperCase() as Card['suit'];
  return { rank, suit, id: `${rank}${suit}` };
});
const ids = (cs: Card[]) => cs.map((c) => c.id).sort().join(' ');

describe('all ten rankings (5 cards)', () => {
  const cases: [string, Category][] = [
    ['As Ks Qs Js 10s', 9],
    ['9h 8h 7h 6h 5h', 8],
    ['Qc Qd Qh Qs 3d', 7],
    ['Kc Kd Kh 4s 4d', 6],
    ['Ad Jd 8d 5d 2d', 5],
    ['10c 9d 8h 7s 6c', 4],
    ['7c 7d 7h Ks 2d', 3],
    ['Jc Jd 4h 4s As', 2],
    ['9c 9d Kh 7s 2d', 1],
    ['Ac Jd 8h 5s 3d', 0],
  ];
  for (const [cards, cat] of cases) it(`${cards} → ${cat}`, () => expect(evaluate5(h(cards)).category).toBe(cat));
});

describe('straights', () => {
  it('ace-low wheel is a five-high straight', () => {
    const v = evaluate5(h('As 2d 3h 4c 5s'));
    expect(v.category).toBe(4);
    expect(v.score).toEqual([4, 5]);
    expect(v.cards[v.cards.length - 1].rank).toBe('A'); // ace shown low
  });
  it('wheel loses to a six-high straight', () => {
    expect(compareHands(evaluate5(h('As 2d 3h 4c 5s')), evaluate5(h('2c 3d 4h 5d 6s')))).toBeLessThan(0);
  });
  it('steel wheel is a straight flush, not a royal', () => {
    const v = evaluate5(h('Ah 2h 3h 4h 5h'));
    expect(v.category).toBe(8);
    expect(v.score).toEqual([8, 5]);
  });
  it('broadway is ace-high', () => expect(evaluate5(h('Ac Kd Qh Js 10c')).score).toEqual([4, 14]));
  it('no wrap-around straight (Q K A 2 3)', () => expect(evaluate5(h('Qc Kd Ah 2s 3c')).category).toBe(0));
  it('royal flush outranks every straight flush', () => {
    expect(compareHands(evaluate5(h('As Ks Qs Js 10s')), evaluate5(h('Kh Qh Jh 10h 9h')))).toBeGreaterThan(0);
  });
});

describe('kickers and tie-breaks', () => {
  it('pair: kicker decides', () => {
    const a = evaluate5(h('Kc Kd Ah 7s 2d')), b = evaluate5(h('Ks Kh Qh 7c 2c'));
    expect(compareHands(a, b)).toBeGreaterThan(0);
    expect(decidingIndex(a, b)).toBe(2);
  });
  it('pair: third kicker decides', () => {
    expect(compareHands(evaluate5(h('Kc Kd Ah 7s 3d')), evaluate5(h('Ks Kh Ad 7c 2c')))).toBeGreaterThan(0);
  });
  it('two pair: high pair, then low pair, then kicker', () => {
    expect(compareHands(evaluate5(h('Ac Ad 2h 2s 3d')), evaluate5(h('Kc Kd Qh Qs Ad')))).toBeGreaterThan(0);
    expect(compareHands(evaluate5(h('Ac Ad 9h 9s 3d')), evaluate5(h('Ah As 8c 8d Kd')))).toBeGreaterThan(0);
    expect(compareHands(evaluate5(h('Ac Ad 9h 9s Kd')), evaluate5(h('Ah As 9c 9d Qd')))).toBeGreaterThan(0);
  });
  it('trips: trip rank then kickers', () => {
    expect(compareHands(evaluate5(h('8c 8d 8h As 2d')), evaluate5(h('8s 8c 8h Ks Qd')))).toBeGreaterThan(0);
  });
  it('full house: trips rank before pair rank', () => {
    expect(compareHands(evaluate5(h('3c 3d 3h 2s 2d')), evaluate5(h('2c 2h 2s Ad Ac')))).toBeGreaterThan(0);
  });
  it('quads: kicker decides with equal quads', () => {
    expect(compareHands(evaluate5(h('9c 9d 9h 9s Ad')), evaluate5(h('9c 9d 9h 9s Kd')))).toBeGreaterThan(0);
  });
  it('flush: compares all five cards in order', () => {
    expect(compareHands(evaluate5(h('Ah Jh 8h 5h 3h')), evaluate5(h('Ad Jd 8d 5d 2d')))).toBeGreaterThan(0);
  });
  it('high card: all five cards', () => {
    expect(compareHands(evaluate5(h('Ac Jd 8h 5s 3d')), evaluate5(h('Ad Js 8c 5d 2h')))).toBeGreaterThan(0);
  });
  it('identical ranks in different suits tie exactly', () => {
    expect(compareHands(evaluate5(h('Ac Jd 8h 5s 3d')), evaluate5(h('Ad Js 8c 5d 3h')))).toBe(0);
  });
});

describe('best five of seven', () => {
  it('finds a flush over a straight', () => {
    const v = bestHand(h('2h 7h 8h 9c 10h Jd Kh'));
    expect(v.category).toBe(5);
    expect(ids(v.cards)).toBe(ids(h('2h 7h 8h 10h Kh')));
  });
  it('full house from two sets uses the higher trips', () => {
    const v = bestHand(h('9c 9d 9h 4s 4d 4h Ac'));
    expect(v.category).toBe(6);
    expect(v.score).toEqual([6, 9, 4]);
  });
  it('three pairs → best two pair plus best kicker', () => {
    const v = bestHand(h('Kc Kd 8h 8s 3d 3h Qc'));
    expect(v.category).toBe(2);
    expect(v.score).toEqual([2, 13, 8, 12]);
  });
  it('six-card straight uses the highest five', () => {
    expect(bestHand(h('4c 5d 6h 7s 8d 9h 2c')).score).toEqual([4, 9]);
  });
  it('wheel found among seven cards', () => {
    expect(bestHand(h('Ac 2d 3h 4s 5d Kh Qc')).score).toEqual([4, 5]);
  });
  it('straight flush beats quads available in the same seven', () => {
    expect(bestHand(h('5h 6h 7h 8h 9h 9c 9d')).category).toBe(8);
  });
  it('royal flush found among seven', () => {
    const v = bestHand(h('As Ks Qs Js 10s 2c 2d'));
    expect(v.category).toBe(9);
    expect(ids(v.cards)).toBe(ids(h('As Ks Qs Js 10s')));
  });
  it('quads with the best available kicker', () => {
    expect(bestHand(h('7c 7d 7h 7s 2d 9h Kc')).score).toEqual([7, 7, 13]);
  });
  it('rejects duplicate cards', () => {
    expect(() => bestHand(h('As As Kd Qh Jc'))).toThrow(/Duplicate/);
  });
});

describe('showdown winners and splits', () => {
  it('board plays: both players split', () => {
    const board = h('As Ks Qs Js 10s');
    const a = bestHand([...h('2c 3d'), ...board]);
    const b = bestHand([...h('4c 5d'), ...board]);
    expect(winners([a, b])).toEqual([0, 1]);
  });
  it('counterfeited two pair: kicker on board splits', () => {
    const board = h('Kc Kd 8h 8s Ac');
    const a = bestHand([...h('2c 3d'), ...board]);
    const b = bestHand([...h('Qh Jd'), ...board]);
    expect(winners([a, b])).toEqual([0, 1]);
  });
  it('higher kicker in hand wins when it plays', () => {
    const board = h('Kc 7d 4h 2s 9c');
    const a = bestHand([...h('Kd Qs'), ...board]);
    const b = bestHand([...h('Kh Js'), ...board]);
    expect(winners([a, b])).toEqual([0]);
  });
  it('three-way split with one loser', () => {
    const board = h('Ah Kh Qh Jh 3c');
    const hands = [h('10h 2c'), h('10d 2d'), h('10s 4s'), h('9c 9d')].map((x) => bestHand([...x, ...board]));
    expect(winners(hands)).toEqual([0]); // only the 10♥ makes the royal
    const hands2 = [h('10c 2c'), h('10d 2d'), h('10s 4s'), h('9c 9d')].map((x) => bestHand([...x, ...board]));
    expect(winners(hands2)).toEqual([0, 1, 2]); // three ace-high straights split
  });
});

describe('pre-flop / partial categories', () => {
  it('pocket pair', () => expect(bestCategory(h('8c 8d'))).toBe(1));
  it('unpaired hole cards', () => expect(bestCategory(h('Ac Kd'))).toBe(0));
});

describe('dealing never duplicates', () => {
  it('2–10 players, many seeds', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const players = 2 + (seed % 9);
      const d = deal(players, mulberry32(seed));
      const all = [...d.holes.flat(), ...d.board, ...d.deck];
      expect(d.holes.every((x) => x.length === 2)).toBe(true);
      expect(d.board).toHaveLength(5);
      expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
      expect(all.length).toBe(52 - 3); // three burns
    }
  });
});

describe('generators', () => {
  it('exampleOf builds a valid hand of every category', () => {
    const rand = mulberry32(5);
    for (let cat = 0 as Category; cat <= 9; cat = (cat + 1) as Category) {
      for (let k = 0; k < 40; k++) {
        const cards = exampleOf(cat, rand);
        expect(new Set(cards.map((c) => c.id)).size).toBe(5);
        expect(evaluate5(cards).category).toBe(cat);
      }
      if (cat === 9) break;
    }
  });
  it('easy matchups differ in category; hard ones share it', () => {
    const rand = mulberry32(9);
    for (let i = 0; i < 30; i++) {
      const e = matchup(2, 'easy', rand);
      expect(e.hands[0].category).not.toBe(e.hands[1].category);
      const hd = matchup(2, 'hard', rand);
      expect(hd.hands[0].category).toBe(hd.hands[1].category);
      expect(new Set([...hd.holes.flat(), ...hd.board].map((c) => c.id)).size).toBe(9);
    }
  });
});

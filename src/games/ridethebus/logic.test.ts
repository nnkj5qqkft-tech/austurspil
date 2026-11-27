import { describe, expect, it } from 'vitest';
import { compareRank, currentRound, evaluate, newRun, outs, play, positionOf, rankValue, roundHint, roundReached, type Card, type Rank, type Run, type Suit } from './logic';
import { mulberry32 } from '../../lib/rng';

const c = (rank: Rank, suit: Suit = 'S'): Card => ({ rank, suit, id: `${rank}${suit}` });
/** A run whose deck is stacked in the given order. */
const stacked = (...cards: Card[]): Run => ({ deck: cards, revealed: [], guesses: [], verdicts: [], status: 'playing' });

describe('ranks', () => {
  it('orders 2 through Ace with Ace high', () => {
    expect(rankValue('2')).toBe(2);
    expect(rankValue('10')).toBe(10);
    expect(rankValue('J')).toBe(11);
    expect(rankValue('K')).toBe(13);
    expect(rankValue('A')).toBe(14);
    expect(compareRank(c('A'), c('K'))).toBe('higher');
    expect(compareRank(c('2'), c('A'))).toBe('lower');
    expect(compareRank(c('Q', 'H'), c('Q', 'S'))).toBe('equal');
  });
});

describe('inside / outside edges', () => {
  it('strictly between is inside', () => expect(positionOf(c('7'), c('5'), c('J'))).toBe('inside'));
  it('order of the first two cards does not matter', () => expect(positionOf(c('7'), c('J'), c('5'))).toBe('inside'));
  it('below the low card is outside', () => expect(positionOf(c('3'), c('5'), c('J'))).toBe('outside'));
  it('above the high card is outside', () => expect(positionOf(c('A'), c('5'), c('J'))).toBe('outside'));
  it('matching the low edge is an edge (loses)', () => expect(positionOf(c('5', 'H'), c('5'), c('J'))).toBe('edge'));
  it('matching the high edge is an edge (loses)', () => expect(positionOf(c('J', 'D'), c('5'), c('J'))).toBe('edge'));
  it('adjacent ranks leave nothing inside', () => {
    for (const r of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as Rank[]) {
      expect(positionOf(c(r), c('5'), c('6'))).not.toBe('inside');
    }
  });
  it('2 and Ace: only 3–K are inside; nothing is outside', () => {
    expect(positionOf(c('3'), c('2'), c('A'))).toBe('inside');
    expect(positionOf(c('K'), c('2'), c('A'))).toBe('inside');
    expect(positionOf(c('2', 'H'), c('2'), c('A'))).toBe('edge');
    expect(positionOf(c('A', 'H'), c('2'), c('A'))).toBe('edge');
  });
});

describe('evaluate', () => {
  it('round 1 colour', () => {
    expect(evaluate({ round: 1, pick: 'red' }, [], c('3', 'H')).correct).toBe(true);
    expect(evaluate({ round: 1, pick: 'red' }, [], c('3', 'D')).correct).toBe(true);
    expect(evaluate({ round: 1, pick: 'red' }, [], c('3', 'C')).correct).toBe(false);
    expect(evaluate({ round: 1, pick: 'black' }, [], c('3', 'S')).correct).toBe(true);
  });
  it('round 2 tie loses whichever way you guessed', () => {
    expect(evaluate({ round: 2, pick: 'higher' }, [c('8')], c('8', 'H')).correct).toBe(false);
    expect(evaluate({ round: 2, pick: 'lower' }, [c('8')], c('8', 'H')).correct).toBe(false);
    expect(evaluate({ round: 2, pick: 'lower' }, [c('8')], c('8', 'H')).reason).toMatch(/equal rank loses/);
  });
  it('round 2 higher/lower', () => {
    expect(evaluate({ round: 2, pick: 'higher' }, [c('8')], c('9')).correct).toBe(true);
    expect(evaluate({ round: 2, pick: 'lower' }, [c('8')], c('9')).correct).toBe(false);
    expect(evaluate({ round: 2, pick: 'lower' }, [c('A')], c('K')).correct).toBe(true);
  });
  it('round 3 edge loses whichever way you guessed', () => {
    expect(evaluate({ round: 3, pick: 'inside' }, [c('5'), c('J')], c('5', 'H')).correct).toBe(false);
    expect(evaluate({ round: 3, pick: 'outside' }, [c('5'), c('J')], c('J', 'H')).correct).toBe(false);
  });
  it('round 3 inside/outside', () => {
    expect(evaluate({ round: 3, pick: 'inside' }, [c('5'), c('J')], c('8')).correct).toBe(true);
    expect(evaluate({ round: 3, pick: 'outside' }, [c('J'), c('5')], c('2')).correct).toBe(true);
    expect(evaluate({ round: 3, pick: 'outside' }, [c('5'), c('J')], c('8')).correct).toBe(false);
  });
  it('round 4 suit', () => {
    expect(evaluate({ round: 4, pick: 'D' }, [c('2'), c('3'), c('4')], c('9', 'D')).correct).toBe(true);
    expect(evaluate({ round: 4, pick: 'H' }, [c('2'), c('3'), c('4')], c('9', 'D')).correct).toBe(false);
  });
});

describe('run state machine', () => {
  it('a fresh run is a full shuffled deck with no duplicates', () => {
    const r = newRun(mulberry32(1));
    expect(r.deck).toHaveLength(52);
    expect(new Set(r.deck.map((x) => x.id)).size).toBe(52);
    expect(currentRound(r)).toBe(1);
  });
  it('different runs are shuffled differently', () => {
    expect(newRun(mulberry32(1)).deck.map((x) => x.id).join()).not.toBe(newRun(mulberry32(2)).deck.map((x) => x.id).join());
  });
  it('four correct predictions complete the ride', () => {
    let r = stacked(c('3', 'H'), c('9', 'S'), c('5', 'C'), c('K', 'D'));
    r = play(r, { round: 1, pick: 'red' });
    r = play(r, { round: 2, pick: 'higher' });
    r = play(r, { round: 3, pick: 'inside' });
    expect(r.status).toBe('playing');
    expect(currentRound(r)).toBe(4);
    r = play(r, { round: 4, pick: 'D' });
    expect(r.status).toBe('won');
    expect(roundReached(r)).toBe(4);
    expect(r.verdicts.every((v) => v.correct)).toBe(true);
  });
  it('a wrong prediction ends the run immediately', () => {
    let r = stacked(c('3', 'H'), c('9', 'S'), c('5', 'C'), c('K', 'D'));
    r = play(r, { round: 1, pick: 'red' });
    r = play(r, { round: 2, pick: 'lower' });
    expect(r.status).toBe('lost');
    expect(roundReached(r)).toBe(2);
    expect(r.revealed).toHaveLength(2);
    const after = play(r, { round: 3, pick: 'inside' });
    expect(after).toBe(r);
  });
  it('ignores a duplicate or out-of-turn guess (double-click safety)', () => {
    const r0 = stacked(c('3', 'H'), c('9', 'S'), c('5', 'C'), c('K', 'D'));
    const r1 = play(r0, { round: 1, pick: 'red' });
    expect(play(r1, { round: 1, pick: 'red' })).toBe(r1); // second click on round 1
    expect(play(r1, { round: 3, pick: 'inside' })).toBe(r1); // skipping ahead
    expect(r1.revealed).toHaveLength(1);
    expect(r1.deck).toHaveLength(3);
  });
  it('never deals the same card twice in a run', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let r = newRun(mulberry32(seed));
      // play the most likely option each round; collect what gets revealed
      for (const round of [1, 2, 3, 4] as const) {
        if (r.status !== 'playing') break;
        const o = outs(r);
        const pick = Object.entries(o).sort((a, b) => b[1] - a[1])[0][0];
        r = play(r, { round, pick } as never);
      }
      expect(new Set(r.revealed.map((x) => x.id)).size).toBe(r.revealed.length);
      expect(r.deck.length + r.revealed.length).toBe(52);
      expect(r.deck.some((d) => r.revealed.some((x) => x.id === d.id))).toBe(false);
    }
  });
});

describe('hints and outs', () => {
  it('round 2 hint warns that equal ranks lose', () => {
    const r = play(stacked(c('8', 'H'), c('2')), { round: 1, pick: 'red' });
    expect(roundHint(r)).toMatch(/equal rank loses/i);
  });
  it('round 3 hint calls out adjacent ranks with no inside', () => {
    let r = stacked(c('5', 'H'), c('6', 'S'), c('2'));
    r = play(r, { round: 1, pick: 'red' });
    r = play(r, { round: 2, pick: 'higher' });
    expect(roundHint(r)).toMatch(/no ranks between/);
    expect(outs(r).inside).toBe(0);
  });
  it('outs count only unseen cards, and edges count for neither option', () => {
    let r = stacked(c('5', 'H'), c('J', 'S'), c('2'));
    r = play(r, { round: 1, pick: 'red' });
    r = play(r, { round: 2, pick: 'higher' });
    const o = outs(r);
    // inside: 6–10 → 5 ranks × 4 = 20; outside: 2,3,4,Q,K,A → 6 × 4 = 24; edges: 3 fives + 3 jacks = 6 unseen
    expect(o.inside).toBe(20);
    expect(o.outside).toBe(24);
    expect(o.inside + o.outside + 6).toBe(50);
  });
  it('round 2 outs exclude equal ranks', () => {
    const r = play(stacked(c('8', 'H'), c('2')), { round: 1, pick: 'red' });
    const o = outs(r);
    expect(o.higher).toBe(24); // 9–A
    expect(o.lower).toBe(24); // 2–7
  });
});

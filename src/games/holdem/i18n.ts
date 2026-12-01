/** Icelandic (default) and English text for Texas Hold'em, plus hand descriptions. */
import { CATEGORY_KEYS, decidingIndex, RANK_BY_VALUE, type Category, type HandValue } from './engine';
import type { Suit } from '../blackjack/logic';

export type Lang = 'is' | 'en';

const STR = {
  is: {
    title: 'Texas Hold’em',
    subtitle: 'Lærðu að lesa hendur — ókeypis, án veðmála.',
    modes: { practice: 'Æfingaborð', challenge: 'Handaáskorun', academy: 'Pókerskólinn', showdown: 'Uppgjör' },
    modeBlurb: {
      practice: 'Spilin birtast eitt borð í einu. Hver er besta höndin þín núna?',
      challenge: 'Tvær hendur, eitt borð. Hvor vinnur — eða er jafnt?',
      academy: 'Lærðu röðun handa með dæmum og æfingum á þremur erfiðleikastigum.',
      showdown: 'Margir leikmenn, fullt borð. Spáðu fyrir um sigurvegarann.',
    },
    stages: { preflop: 'Fyrir flopp', flop: 'Flopp', turn: 'Turn', river: 'River' },
    categories: ['Hæsta spil', 'Par', 'Tvö pör', 'Þrenna', 'Röð', 'Litur', 'Fullt hús', 'Ferna', 'Litaröð', 'Konungleg litaröð'],
    categoryInfo: [
      'Ekkert af ofantöldu. Hæsta spilið ræður, síðan það næsthæsta o.s.frv.',
      'Tvö spil af sömu tölu. Hliðarspil skera úr ef pörin eru jöfn.',
      'Tvö mismunandi pör. Hærra parið fyrst, síðan lægra, svo hliðarspil.',
      'Þrjú spil af sömu tölu.',
      'Fimm spil í röð, óháð lit. Ás getur verið lágur (A-2-3-4-5).',
      'Fimm spil í sama lit, ekki í röð.',
      'Þrenna og par. Þrennan ræður fyrst.',
      'Fjögur spil af sömu tölu.',
      'Fimm spil í röð í sama lit.',
      'Ás, kóngur, drottning, gosi og tía í sama lit — besta mögulega höndin.',
    ],
    you: 'Þú', handA: 'Hönd A', handB: 'Hönd B', player: 'Leikmaður', split: 'Jafnt — skipt',
    board: 'Borð', yourBest: 'Hver er besta höndin þín?', whoWins: 'Hvor höndin vinnur?', predict: 'Hver vinnur? Spáðu áður en river kemur.',
    correct: 'Rétt!', wrong: 'Rangt.', answer: 'Svarið', best: 'Besta höndin',
    next: { flop: 'Sýna flopp', turn: 'Sýna turn', river: 'Sýna river', done: 'Ný hönd' },
    newHand: 'Ný hönd', nextSpot: 'Næsta', reveal: 'Sýna úrslit', skipPredict: 'Sleppa spá', deal: 'Gefa',
    players: 'Leikmenn', difficulty: 'Erfiðleiki',
    diff: { easy: 'Létt', medium: 'Miðlungs', hard: 'Erfitt' },
    diffHint: { easy: 'Hendurnar eru ólíkar að gerð.', medium: 'Hvað sem er getur gerst.', hard: 'Sama gerð — hliðarspilin skera úr.' },
    levels: ['Byrjandi', 'Lengra kominn', 'Sérfræðingur'],
    levelBlurb: ['Skoðaðu hverja hönd með dæmum.', 'Þekktu höndina af fimm spilum.', 'Berðu saman tvær hendur — líka hliðarspil.'],
    learn: 'Læra', quiz: 'Æfing', anotherExample: 'Annað dæmi', whichHand: 'Hvaða hönd er þetta?', whichStronger: 'Hvor höndin er sterkari?',
    mastery: 'Leikni', masteredHint: '5 rétt í röð = náð tökum á stiginu',
    reference: 'Röðun handa', strongest: 'Sterkast', weakest: 'Veikast',
    stats: 'Tölfræði', accuracy: 'Nákvæmni', streak: 'Röð', bestStreak: 'Besta röð', history: 'Saga', noHistory: 'Engar umferðir enn.',
    settings: 'Stillingar', language: 'Tungumál', speed: 'Hraði hreyfinga', sound: 'Hljóð',
    speeds: { slow: 'Hægt', normal: 'Venjulegt', fast: 'Hratt', instant: 'Strax' },
    on: 'Kveikt', off: 'Slökkt',
    free: 'Ókeypis að spila. Engin veðmál, spilapeningar eða verðlaun — bara þekking.',
    beats: 'vinnur', bothHave: 'Báðar með', decidedBy: 'vinnur á', exactTie: 'Nákvæmlega jafnt — potturinn skiptist.',
    kicker: 'hliðarspil', high: 'hæst', full: 'yfir', and: 'og',
    winningCards: 'Vinningsspilin eru auðkennd.', reachedPredictionStage: 'Spá skráð.',
    yourPrediction: 'Þín spá', winnerIs: 'Sigurvegari',
  },
  en: {
    title: 'Texas Hold’em',
    subtitle: 'Learn to read hands — free, no betting.',
    modes: { practice: 'Practice Table', challenge: 'Hand Challenge', academy: 'Poker Academy', showdown: 'Showdown' },
    modeBlurb: {
      practice: 'The board comes one street at a time. What’s your best hand right now?',
      challenge: 'Two hands, one board. Which wins — or is it a split?',
      academy: 'Learn the hand rankings with examples and drills at three levels.',
      showdown: 'Several players, a full board. Predict the winner.',
    },
    stages: { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' },
    categories: ['High Card', 'One Pair', 'Two Pair', 'Three of a Kind', 'Straight', 'Flush', 'Full House', 'Four of a Kind', 'Straight Flush', 'Royal Flush'],
    categoryInfo: [
      'None of the above. Highest card decides, then the next, and so on.',
      'Two cards of the same rank. Kickers break ties between equal pairs.',
      'Two different pairs. Higher pair first, then lower pair, then kicker.',
      'Three cards of the same rank.',
      'Five cards in sequence, any suits. Ace can play low (A-2-3-4-5).',
      'Five cards of one suit, not in sequence.',
      'Three of a kind plus a pair. The three decide first.',
      'Four cards of the same rank.',
      'Five cards in sequence, all one suit.',
      'A-K-Q-J-10 of one suit — the best possible hand.',
    ],
    you: 'You', handA: 'Hand A', handB: 'Hand B', player: 'Player', split: 'Split pot',
    board: 'Board', yourBest: 'What’s your best hand?', whoWins: 'Which hand wins?', predict: 'Who wins? Predict before the river.',
    correct: 'Correct!', wrong: 'Not quite.', answer: 'Answer', best: 'Best hand',
    next: { flop: 'Deal the flop', turn: 'Deal the turn', river: 'Deal the river', done: 'New hand' },
    newHand: 'New hand', nextSpot: 'Next', reveal: 'Reveal result', skipPredict: 'Skip prediction', deal: 'Deal',
    players: 'Players', difficulty: 'Difficulty',
    diff: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    diffHint: { easy: 'Hands differ in type.', medium: 'Anything goes.', hard: 'Same hand type — kickers decide.' },
    levels: ['Beginner', 'Intermediate', 'Advanced'],
    levelBlurb: ['Explore each hand with examples.', 'Name the hand from five cards.', 'Compare two hands — kickers included.'],
    learn: 'Learn', quiz: 'Drill', anotherExample: 'Another example', whichHand: 'Which hand is this?', whichStronger: 'Which hand is stronger?',
    mastery: 'Mastery', masteredHint: '5 correct in a row = level mastered',
    reference: 'Hand rankings', strongest: 'Strongest', weakest: 'Weakest',
    stats: 'Statistics', accuracy: 'Accuracy', streak: 'Streak', bestStreak: 'Best streak', history: 'History', noHistory: 'No rounds yet.',
    settings: 'Settings', language: 'Language', speed: 'Animation speed', sound: 'Sound',
    speeds: { slow: 'Slow', normal: 'Normal', fast: 'Fast', instant: 'Instant' },
    on: 'On', off: 'Off',
    free: 'Free to play. No bets, chips or prizes — just knowledge.',
    beats: 'beats', bothHave: 'Both have', decidedBy: 'decided by', exactTie: 'Exactly equal — the pot is split.',
    kicker: 'kicker', high: 'high', full: 'full of', and: 'and',
    winningCards: 'Winning cards are highlighted.', reachedPredictionStage: 'Prediction locked in.',
    yourPrediction: 'Your pick', winnerIs: 'Winner',
  },
} as const;

export type Strings = (typeof STR)['is'];
export const strings = (lang: Lang): Strings => STR[lang] as unknown as Strings;

export const categoryName = (lang: Lang, c: Category) => STR[lang].categories[c];
export { CATEGORY_KEYS };

const RANK_NAMES: Record<Lang, Record<number, string>> = {
  en: { 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine', 10: 'Ten', 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' },
  is: { 2: 'Tvistur', 3: 'Þristur', 4: 'Fjarki', 5: 'Fimma', 6: 'Sexa', 7: 'Sjöa', 8: 'Átta', 9: 'Nía', 10: 'Tía', 11: 'Gosi', 12: 'Drottning', 13: 'Kóngur', 14: 'Ás' },
};
const PLURAL_EN: Record<number, string> = { 2: 'Twos', 3: 'Threes', 4: 'Fours', 5: 'Fives', 6: 'Sixes', 7: 'Sevens', 8: 'Eights', 9: 'Nines', 10: 'Tens', 11: 'Jacks', 12: 'Queens', 13: 'Kings', 14: 'Aces' };
export const rankName = (lang: Lang, v: number) => RANK_NAMES[lang][v];
/** Short rank label (A, K, Q, J, 10…). In Icelandic face cards use Á/K/D/G. */
export const rankShort = (lang: Lang, v: number) => (lang === 'is' ? ({ 14: 'Á', 13: 'K', 12: 'D', 11: 'G' } as Record<number, string>)[v] ?? String(v) : RANK_BY_VALUE[v]);

export const SUIT_NAME: Record<Lang, Record<Suit, string>> = {
  en: { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' },
  is: { S: 'spaða', H: 'hjarta', D: 'tígli', C: 'laufi' },
};

/** A short human description of a made hand, e.g. "Two Pair — Kings and Sevens, Ace kicker". */
export function describe(lang: Lang, hv: HandValue): string {
  const s = hv.score;
  const name = categoryName(lang, hv.category);
  const R = (v: number) => rankName(lang, v);
  const P = (v: number) => (lang === 'en' ? PLURAL_EN[v] : rankName(lang, v).toLowerCase());
  const k = STR[lang].kicker;
  if (lang === 'en') {
    switch (hv.category) {
      case 9: return `${name} in ${SUIT_NAME.en[hv.cards[0].suit]}`;
      case 8: return `${name}, ${R(s[1])} high`;
      case 7: return `${name} — ${P(s[1])}, ${R(s[2])} kicker`;
      case 6: return `${name} — ${P(s[1])} full of ${P(s[2])}`;
      case 5: return `${name}, ${R(s[1])} high`;
      case 4: return `${name}, ${R(s[1])} high`;
      case 3: return `${name} — ${P(s[1])}`;
      case 2: return `${name} — ${P(s[1])} and ${P(s[2])}, ${R(s[3])} kicker`;
      case 1: return `${name} — ${P(s[1])}, ${R(s[2])} kicker`;
      default: return `${name} — ${R(s[1])}`;
    }
  }
  switch (hv.category) {
    case 9: return `${name} í ${SUIT_NAME.is[hv.cards[0].suit]}`;
    case 8: return `${name}, ${P(s[1])} ${STR.is.high}`;
    case 7: return `${name} (${P(s[1])}), ${k} ${P(s[2])}`;
    case 6: return `${name}: ${P(s[1])} ${STR.is.full} ${P(s[2])}`;
    case 5: return `${name}, ${P(s[1])} ${STR.is.high}`;
    case 4: return `${name}, ${P(s[1])} ${STR.is.high}`;
    case 3: return `${name} (${P(s[1])})`;
    case 2: return `${name}: ${P(s[1])} ${STR.is.and} ${P(s[2])}, ${k} ${P(s[3])}`;
    case 1: return `${name} (${P(s[1])}), ${k} ${P(s[2])}`;
    default: return `${name}: ${R(s[1])}`;
  }
}

/** Why `a` beats (or ties) `b`, in one sentence. */
export function explainComparison(lang: Lang, a: HandValue, b: HandValue, aLabel: string, bLabel: string): string {
  const t = STR[lang];
  const i = decidingIndex(a, b);
  if (i === -1) return t.exactTie;
  const [w, l, wl, ll] = (a.score[i] ?? 0) > (b.score[i] ?? 0) ? [a, b, aLabel, bLabel] : [b, a, bLabel, aLabel];
  if (i === 0) return `${wl}: ${categoryName(lang, w.category)} ${t.beats} ${categoryName(lang, l.category)} (${ll}).`;
  const kick = (w.category === 1 && i >= 2) || (w.category === 2 && i === 3) || (w.category === 3 && i >= 2) || (w.category === 7 && i === 2) || ((w.category === 0 || w.category === 5) && i >= 2);
  const what = `${rankName(lang, w.score[i])} > ${rankName(lang, l.score[i])}`;
  const cat = categoryName(lang, w.category).toLowerCase();
  return lang === 'is'
    ? `${t.bothHave} ${cat} — ${wl} vinnur á ${kick ? 'hliðarspili' : 'hærra spili'}: ${what}.`
    : `${t.bothHave} ${cat} — ${wl} wins on ${kick ? 'the kicker' : 'rank'}: ${what}.`;
}

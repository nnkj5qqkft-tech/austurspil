import { motion } from 'framer-motion';
import { SUIT_PATHS } from '../../components/GameArt';
import type { Card, Rank, Suit } from './logic';

const RED: Suit[] = ['H', 'D'];
const SUIT_NAME: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
const RANK_NAME: Partial<Record<Rank, string>> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' };
export const cardLabel = (c: Card) => `${RANK_NAME[c.rank] ?? c.rank} of ${SUIT_NAME[c.suit]}`;

// Pip layouts in a unit box (x: .3/.5/.7, y: .2–.8)
const L = .3, M = .5, R = .7;
const PIPS: Record<string, [number, number][]> = {
  '2': [[M, .2], [M, .8]],
  '3': [[M, .2], [M, .5], [M, .8]],
  '4': [[L, .2], [R, .2], [L, .8], [R, .8]],
  '5': [[L, .2], [R, .2], [M, .5], [L, .8], [R, .8]],
  '6': [[L, .2], [R, .2], [L, .5], [R, .5], [L, .8], [R, .8]],
  '7': [[L, .2], [R, .2], [M, .35], [L, .5], [R, .5], [L, .8], [R, .8]],
  '8': [[L, .2], [R, .2], [M, .35], [L, .5], [R, .5], [M, .65], [L, .8], [R, .8]],
  '9': [[L, .2], [R, .2], [L, .4], [R, .4], [M, .5], [L, .6], [R, .6], [L, .8], [R, .8]],
  '10': [[L, .2], [R, .2], [M, .3], [L, .4], [R, .4], [L, .6], [R, .6], [M, .7], [L, .8], [R, .8]],
};

function Pip({ suit, x, y, s, flip, fill }: { suit: Suit; x: number; y: number; s: number; flip?: boolean; fill: string }) {
  return <path d={SUIT_PATHS[suit]} fill={fill} transform={`translate(${x} ${y}) rotate(${flip ? 180 : 0}) scale(${s / 20}) translate(-10 -10)`} />;
}

/** Original court-card art: an art-deco cartouche with a geometric emblem per rank. */
function Court({ rank, suit, color }: { rank: 'J' | 'Q' | 'K'; suit: Suit; color: string }) {
  const panel = RED.includes(suit) ? '#2a0709' : '#16171c';
  const emblem = {
    K: 'M-14 8 L-14 -6 -7 1 0 -12 7 1 14 -6 14 8Z', // crown
    Q: 'M0 -13 C8 -6 8 4 0 12 C-8 4 -8 -6 0 -13Z M0 -6 A5 5 0 1 1 0 4 A5 5 0 1 1 0 -6', // lotus/eye
    J: 'M0 -14 L3 -3 14 0 3 3 0 14 -3 3 -14 0 -3 -3Z', // star-blade
  }[rank];
  return (
    <g>
      <rect x="20" y="24" width="60" height="92" rx="6" fill={panel} />
      <rect x="23" y="27" width="54" height="86" rx="4" fill="none" stroke={color} strokeOpacity=".7" strokeWidth=".8" />
      <path d="M28 106 L40 84 L46 90 L56 74 L72 106Z" fill="none" stroke="#dadde1" strokeOpacity=".35" strokeWidth=".8" />
      {[0.3, 0.5, 0.7].map((t) => <line key={t} x1="23" x2="77" y1={27 + t * 86} y2={27 + t * 86} stroke={color} strokeOpacity=".12" strokeWidth=".6" />)}
      <g transform="translate(50 62)"><path d={emblem} fill={color} fillRule="evenodd" /></g>
      <text x="50" y="96" textAnchor="middle" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="15" fill={color}>{rank}</text>
      <Pip suit={suit} x={50} y={84} s={8} fill="#f3f4f5" />
    </g>
  );
}

export function CardFace({ card }: { card: Card }) {
  const red = RED.includes(card.suit);
  const color = red ? '#d10f1a' : '#111216';
  const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
  return (
    <svg viewBox="0 0 100 140" className="h-full w-full" role="img" aria-label={cardLabel(card)}>
      <rect x=".5" y=".5" width="99" height="139" rx="6" fill="#f3f4f5" stroke="#000" strokeOpacity=".15" />
      <rect x="4" y="4" width="92" height="132" rx="6.5" fill="none" stroke={color} strokeOpacity=".09" />
      <g fill={color}>
        <text x="9" y="22" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize={card.rank === '10' ? 15 : 17} letterSpacing="-1">{card.rank}</text>
        <Pip suit={card.suit} x={15} y={32} s={10} fill={color} />
        <g transform="rotate(180 50 70)">
          <text x="9" y="22" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize={card.rank === '10' ? 15 : 17} letterSpacing="-1">{card.rank}</text>
          <Pip suit={card.suit} x={15} y={32} s={10} fill={color} />
        </g>
      </g>
      {card.rank === 'A' ? (
        <g>
          <circle cx="50" cy="70" r="24" fill="none" stroke={color} strokeOpacity=".2" />
          <circle cx="50" cy="70" r="29" fill="none" stroke={color} strokeOpacity=".08" strokeDasharray="2 3" />
          <Pip suit={card.suit} x={50} y={70} s={30} fill={color} />
        </g>
      ) : isCourt ? (
        <Court rank={card.rank as 'J' | 'Q' | 'K'} suit={card.suit} color={red ? '#ff4a52' : '#dadde1'} />
      ) : (
        PIPS[card.rank].map(([x, y], i) => <Pip key={i} suit={card.suit} x={32 + ((x - 0.3) / 0.4) * 36} y={30 + ((y - 0.2) / 0.6) * 80} s={14} flip={y > 0.5} fill={color} />)
      )}
    </svg>
  );
}

export function CardBack() {
  return (
    <svg viewBox="0 0 100 140" className="h-full w-full" aria-label="Face-down card" role="img">
      <defs>
        <pattern id="cb-lattice" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 5 H10 M5 0 V10" stroke="rgb(var(--steel))" strokeOpacity=".35" strokeWidth=".6" />
        </pattern>
        <linearGradient id="cb-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1f2026" />
          <stop offset="1" stopColor="#0a0a0c" />
        </linearGradient>
      </defs>
      <rect x=".5" y=".5" width="99" height="139" rx="6" fill="url(#cb-g)" stroke="#fff" strokeOpacity=".12" />
      <rect x="7" y="7" width="86" height="126" rx="5" fill="url(#cb-lattice)" stroke="rgb(var(--crimson))" strokeOpacity=".5" />
      <path d="M50 38 L76 70 50 102 24 70Z" fill="#0a0a0c" stroke="#dadde1" strokeOpacity=".8" strokeWidth="1.2" />
      <path d="M32 82 A20 20 0 0 1 68 82" fill="none" stroke="rgb(var(--crimson))" strokeWidth="1.6" />
      <path d="M34 86 L44 74 L48 78 L54 70 L66 86Z" fill="#dadde1" fillOpacity=".85" />
      <path d="M50 50 l1.4 5.2 5.2 1.4 -5.2 1.4 -1.4 5.2 -1.4 -5.2 -5.2 -1.4 5.2 -1.4z" fill="#ffffff" />
    </svg>
  );
}

export function PlayingCard({ card, faceDown, delay, reduced, index }: { card: Card; faceDown: boolean; delay: number; reduced: boolean; index: number }) {
  return (
    <motion.div
      className="relative aspect-[5/7] w-[clamp(58px,15vw,112px)] shrink-0 [perspective:800px]"
      style={{ marginLeft: index === 0 ? 0 : 'clamp(-40px, -6vw, -26px)', zIndex: index }}
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: 260, y: -220, rotate: 18 }}
      animate={{ opacity: 1, x: 0, y: 0, rotate: (index % 2 ? 1.5 : -1.5) }}
      transition={reduced ? { duration: 0.15, delay } : { type: 'spring', stiffness: 220, damping: 24, delay }}
    >
      <motion.div
        className="relative h-full w-full [transform-style:preserve-3d]"
        initial={false}
        animate={{ rotateY: faceDown ? 180 : 0 }}
        transition={{ duration: reduced ? 0 : 0.45, ease: [0.3, 0.7, 0.2, 1] }}
      >
        <div className="absolute inset-0 rounded-[6%] shadow-[0_12px_30px_-10px_rgba(0,0,0,.8)] [backface-visibility:hidden]"><CardFace card={card} /></div>
        <div className="absolute inset-0 rounded-[6%] shadow-[0_12px_30px_-10px_rgba(0,0,0,.8)] [backface-visibility:hidden] [transform:rotateY(180deg)]"><CardBack /></div>
      </motion.div>
    </motion.div>
  );
}

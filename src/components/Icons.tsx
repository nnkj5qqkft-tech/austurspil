import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = ({ size = 20, ...p }: P) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p,
});

export const IconLobby = (p: P) => (<svg {...base(p)}><path d="M3 10.5 12 4l9 6.5" /><path d="M5 9.5V20h14V9.5" /><path d="M10 20v-5h4v5" /></svg>);
export const IconTrophy = (p: P) => (<svg {...base(p)}><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" /><path d="M12 13v4M8.5 20h7M10 17h4" /></svg>);
export const IconPalette = (p: P) => (<svg {...base(p)}><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.2-1.6-1.2-2.8 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3Z" /><circle cx="7.5" cy="11" r="1" fill="currentColor" /><circle cx="10.5" cy="7" r="1" fill="currentColor" /><circle cx="15.5" cy="7.5" r="1" fill="currentColor" /></svg>);
export const IconUser = (p: P) => (<svg {...base(p)}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>);
export const IconSettings = (p: P) => (<svg {...base(p)}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>);
export const IconSearch = (p: P) => (<svg {...base(p)}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>);
export const IconSound = (p: P) => (<svg {...base(p)}><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>);
export const IconMute = (p: P) => (<svg {...base(p)}><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></svg>);
export const IconPause = (p: P) => (<svg {...base(p)}><rect x="6.5" y="5" width="3.5" height="14" rx="1" /><rect x="14" y="5" width="3.5" height="14" rx="1" /></svg>);
export const IconPlay = (p: P) => (<svg {...base(p)}><path d="M7 4.5v15l12.5-7.5z" /></svg>);
export const IconRestart = (p: P) => (<svg {...base(p)}><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></svg>);
export const IconBack = (p: P) => (<svg {...base(p)}><path d="M15 5l-7 7 7 7" /></svg>);
export const IconClose = (p: P) => (<svg {...base(p)}><path d="M6 6l12 12M18 6 6 18" /></svg>);
export const IconInfo = (p: P) => (<svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></svg>);
export const IconLock = (p: P) => (<svg {...base(p)}><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>);
export const IconCheck = (p: P) => (<svg {...base(p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>);
export const IconPlus = (p: P) => (<svg {...base(p)}><path d="M12 5v14M5 12h14" /></svg>);
export const IconTrash = (p: P) => (<svg {...base(p)}><path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13" /></svg>);
export const IconClock = (p: P) => (<svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>);
export const IconArrowRight = (p: P) => (<svg {...base(p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>);

/* Game glyphs for nav */
export const GlyphBaron = (p: P) => (<svg {...base(p)}><path d="M3 13h12l3-2h3" /><path d="M7 9.5h7M7 16.5h7" /><path d="M8.5 9.5v7M12.5 9.5v7" /><path d="M21 9v4" /></svg>);
export const GlyphCards = (p: P) => (<svg {...base(p)}><rect x="3.5" y="6" width="10" height="14" rx="1.8" transform="rotate(-8 8.5 13)" /><rect x="10" y="4" width="10" height="14" rx="1.8" transform="rotate(8 15 11)" /></svg>);
export const GlyphReaction = (p: P) => (<svg {...base(p)}><circle cx="12" cy="13" r="7.5" /><path d="M12 13V9M10 2.5h4M18.5 6.5l1.5-1.5" /></svg>);
export const GlyphLab = (p: P) => (<svg {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M12 12V3.5M12 12l7.4 4.2M12 12l-7.4 4.2" /></svg>);
export const GlyphMemory = (p: P) => (<svg {...base(p)}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><path d="M16.5 14.5l1.5 2-1.5 2-1.5-2z" /></svg>);

export const GlyphPlinko = (p: P) => (<svg {...base(p)}><circle cx="12" cy="4.5" r="2" fill="currentColor" stroke="none" /><path d="M12 9.5v.01M9 13v.01M15 13v.01M6 16.5v.01M12 16.5v.01M18 16.5v.01" strokeWidth="2.6" /><path d="M3 21h18M7 21v-2M12 21v-2M17 21v-2" /></svg>);

export const GlyphBus = (p: P) => (<svg {...base(p)}><rect x="2.5" y="7" width="4.4" height="10" rx="1" /><rect x="7.4" y="7" width="4.4" height="10" rx="1" /><rect x="12.3" y="7" width="4.4" height="10" rx="1" /><rect x="17.2" y="7" width="4.4" height="10" rx="1" /><path d="M4.7 20.5h14.6" /></svg>);

export const GlyphHoldem = (p: P) => (<svg {...base(p)}><rect x="3" y="5" width="9" height="13" rx="1.5" transform="rotate(-10 7.5 11.5)" /><rect x="11" y="5" width="9" height="13" rx="1.5" transform="rotate(8 15.5 11.5)" /><path d="M15.6 9.2c1.6 1.4 2.5 2.2 2.5 3.1 0 .7-.6 1.2-1.2 1.2-.5 0-.9-.3-1.1-.6.1.6.3 1 .7 1.4h-1.8c.4-.4.6-.8.7-1.4-.2.3-.6.6-1.1.6-.7 0-1.2-.5-1.2-1.2 0-.9.9-1.7 2.5-3.1z" fill="currentColor" stroke="none" /></svg>);

export const GAME_GLYPHS = {
  'red-baron': GlyphBaron,
  blackjack: GlyphCards,
  reaction: GlyphReaction,
  probability: GlyphLab,
  memory: GlyphMemory,
  plinko: GlyphPlinko,
  'ride-the-bus': GlyphBus,
  holdem: GlyphHoldem,
} as const;

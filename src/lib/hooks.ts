import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../store/store';

function useMedia(query: string) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

/** Resolves the in-app setting against the OS preference. */
export function useReducedMotion(): boolean {
  const { reducedMotion } = useSettings();
  const os = useMedia('(prefers-reduced-motion: reduce)');
  return reducedMotion === 'on' || (reducedMotion === 'system' && os);
}

/** requestAnimationFrame loop with delta time in seconds (clamped). */
export function useRaf(cb: (dt: number, now: number) => void, active: boolean) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ref.current(dt, now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

export function usePageVisible(onHidden: () => void) {
  const ref = useRef(onHidden);
  ref.current = onHidden;
  useEffect(() => {
    const h = () => { if (document.hidden) ref.current(); };
    document.addEventListener('visibilitychange', h);
    const b = () => ref.current();
    window.addEventListener('blur', b);
    return () => { document.removeEventListener('visibilitychange', h); window.removeEventListener('blur', b); };
  }, []);
}

/** True if a key event originated inside an element matching `selector` (safe for non-Element targets). */
export function targetWithin(e: Event, selector: string): boolean {
  const t = e.target;
  return t instanceof Element && t.closest(selector) !== null;
}

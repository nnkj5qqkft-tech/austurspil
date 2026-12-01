/** Hold'em UI context — kept in its own module so hot reloads of components don't re-create it. */
import { createContext, useContext } from 'react';
import type { Lang, Strings } from './i18n';

export interface HoldemCtx { lang: Lang; t: Strings; speed: number; reduced: boolean }
export const Ctx = createContext<HoldemCtx | null>(null);
export function useH(): HoldemCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('Hold’em components must be rendered inside <Ctx.Provider>');
  return v;
}
export const SPEED_FACTOR = { slow: 1.7, normal: 1, fast: 0.5, instant: 0 } as const;

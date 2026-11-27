/**
 * Austurspil brand pieces.
 *
 * - `LOGO_SRC` is the ORIGINAL logo artwork (public/brand/austurspil-logo.webp), used unaltered
 *   at its native 2:1 proportions wherever there is room for it.
 * - `BrandMark` + `Wordmark` are an ADAPTATION for compact spaces (header, mobile menu, favicon):
 *   the full logo's black backdrop and fine detail don't survive at 32px tall, so this redraws the
 *   star-over-peaks emblem as a simple vector and sets "AUSTUR" / "SPIL" in Exo 2 Black Italic,
 *   silver + crimson, echoing the original lettering. It is not a recreation of the logo itself.
 */
export const LOGO_SRC = `${import.meta.env.BASE_URL}brand/austurspil-logo.webp`;

export function BrandMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="bm-silver" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".55" stopColor="#b9bdc3" />
          <stop offset="1" stopColor="#e6e8ea" />
        </linearGradient>
      </defs>
      {/* crimson arc */}
      <path d="M5 26 A16 16 0 0 1 35 26" fill="none" stroke="rgb(var(--crimson))" strokeWidth="2" strokeLinecap="round" />
      {/* peaks */}
      <path d="M3 33 L13 20 L17 24 L23 15 L37 33 Z" fill="#0b0b0d" stroke="url(#bm-silver)" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M23 15 L26.5 19.5 L24 19 L22 21 L20.6 19.2 Z M13 20 L15 22.6 L13.4 22.2 L12 23.4 Z" fill="url(#bm-silver)" />
      {/* four-point star */}
      <path d="M20 2 L21.3 8.7 L26 10 L21.3 11.3 L20 18 L18.7 11.3 L14 10 L18.7 8.7 Z" fill="url(#bm-silver)" />
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`title-brand select-none whitespace-nowrap text-[17px] leading-none tracking-[0.02em] ${className}`} aria-label="Austurspil">
      <span className="text-metal">AUSTUR</span>
      <span className="text-crimson">SPIL</span>
    </span>
  );
}

/** The original logo, proportions preserved, edges feathered into the page so its black backdrop disappears. */
export function LogoImage({ className = '', eager }: { className?: string; eager?: boolean }) {
  return (
    <img
      src={LOGO_SRC}
      alt="Austurspil"
      width={1774}
      height={887}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      className={`aspect-[2/1] h-auto select-none ${className}`}
      style={{
        WebkitMaskImage: 'radial-gradient(ellipse 72% 70% at 50% 50%, #000 58%, transparent 100%)',
        maskImage: 'radial-gradient(ellipse 72% 70% at 50% 50%, #000 58%, transparent 100%)',
      }}
      draggable={false}
    />
  );
}

/** Spade divider — the logo's crimson rule broken by a silver spade. */
export function SpadeRule({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden>
      <span className="h-[2px] flex-1 bg-gradient-to-r from-transparent to-crimson" />
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 text-silver" fill="currentColor">
        <path d="M10 0.8 C16 6.4 19.5 9.2 19.5 12.2 19.5 14.8 17.5 16.6 15.2 16.6 13.6 16.6 12.2 15.8 11.3 14.6 11.6 16.6 12.6 18 14 19.3 H6 C7.4 18 8.4 16.6 8.7 14.6 7.8 15.8 6.4 16.6 4.8 16.6 2.5 16.6 0.5 14.8 0.5 12.2 0.5 9.2 4 6.4 10 0.8Z" />
      </svg>
      <span className="h-[2px] flex-1 bg-gradient-to-l from-transparent to-crimson" />
    </div>
  );
}

/** Angular mountain silhouette used as a recurring horizon motif. */
export function Peaks({ className = '', snow = true }: { className?: string; snow?: boolean }) {
  return (
    <svg viewBox="0 0 1200 160" preserveAspectRatio="none" className={className} aria-hidden>
      <path d="M0 160 L0 128 L120 104 L210 120 L330 70 L420 96 L520 34 L600 64 L690 22 L790 78 L880 58 L990 104 L1080 92 L1200 120 L1200 160Z" fill="rgb(var(--ink-950))" />
      {snow && (
        <g fill="rgb(var(--silver))" opacity=".75">
          <path d="M520 34 L548 52 L532 50 L520 60 L506 50 L494 54Z" />
          <path d="M690 22 L722 46 L704 44 L690 56 L676 44 L662 46Z" />
          <path d="M330 70 L350 84 L338 82 L330 88 L320 82 L312 84Z" />
          <path d="M880 58 L898 70 L888 69 L880 74 L870 69 L862 70Z" />
        </g>
      )}
      <path d="M0 128 L120 104 L210 120 L330 70 L420 96 L520 34 L600 64 L690 22 L790 78 L880 58 L990 104 L1080 92 L1200 120" fill="none" stroke="rgb(var(--silver) / .35)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

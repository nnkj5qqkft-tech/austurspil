import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { arcs, chiSquare, pick, PRESETS, probabilities, targetRotation, tvd, type Segment } from './logic';
import { play } from '../../lib/sound';
import { useReducedMotion } from '../../lib/hooks';
import { recordPlay, touchRecent, updateRecords, useActiveProfile } from '../../store/store';
import { Segmented } from '../../components/ui';

// Validated categorical palette (dark surface): fixed order, never cycled
const BASE: Omit<Segment, 'weight'>[] = [
  { id: 'A', label: 'Crimson', color: '#e0204a' },
  { id: 'B', label: 'Teal', color: '#1f9e8a' },
  { id: 'C', label: 'Violet', color: '#8a5cff' },
  { id: 'D', label: 'Amber', color: '#c27c18' },
];
const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32; };
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

function Wheel({ probs, rotation, controls }: { probs: number[]; rotation: number; controls: ReturnType<typeof useAnimationControls> }) {
  const a = arcs(probs);
  const R = 100;
  const pt = (deg: number, r = R) => { const t = ((deg - 90) * Math.PI) / 180; return [Math.cos(t) * r, Math.sin(t) * r]; };
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[360px]">
      <svg viewBox="-120 -130 240 250" className="absolute inset-0 h-full w-full" aria-hidden>
        <circle r="112" fill="none" stroke="rgb(255 255 255 / .06)" />
        {Array.from({ length: 40 }).map((_, i) => { const [x1, y1] = pt(i * 9, 106); const [x2, y2] = pt(i * 9, i % 5 ? 109 : 112); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(255 255 255 / .2)" />; })}
      </svg>
      <motion.svg viewBox="-120 -130 240 250" className="absolute inset-0 h-full w-full" animate={controls} initial={{ rotate: rotation }} style={{ originX: '50%', originY: `${(130 / 250) * 100}%` }} role="img" aria-label="Spinner wheel">
        {a.map((s, i) => {
          if (probs[i] <= 0) return null;
          if (probs[i] >= 0.9999) return <circle key={i} r={R} fill={BASE[i].color} />;
          const [x0, y0] = pt(s.start), [x1, y1] = pt(s.end);
          const large = s.end - s.start > 180 ? 1 : 0;
          const [lx, ly] = pt((s.start + s.end) / 2, 68);
          return (
            <g key={i}>
              <path d={`M0 0 L${x0} ${y0} A${R} ${R} 0 ${large} 1 ${x1} ${y1}Z`} fill={BASE[i].color} stroke="rgb(var(--ink-950))" strokeWidth="2" />
              {s.end - s.start > 16 && <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontFamily="'Exo 2', sans-serif" fontStyle="italic" fontWeight="800" fontSize="13" fill="#fff" fillOpacity=".9" transform={`rotate(${(s.start + s.end) / 2} ${lx} ${ly})`}>{BASE[i].id}</text>}
            </g>
          );
        })}
        <circle r="26" fill="rgb(var(--ink-950))" stroke="rgb(255 255 255 / .1)" />
        <circle r="4" fill="rgb(var(--silver))" />
      </motion.svg>
      {/* pointer */}
      <svg viewBox="-120 -130 240 250" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <path d="M0 -96 L-9 -122 H9Z" fill="rgb(var(--silver))" stroke="rgb(var(--ink-950))" strokeWidth="2" />
      </svg>
    </div>
  );
}

function CompareChart({ probs, counts }: { probs: number[]; counts: number[] }) {
  const n = counts.reduce((s, x) => s + x, 0);
  const obs = counts.map((c) => (n ? c / n : 0));
  const max = Math.max(0.25, ...probs, ...obs) * 1.1;
  const [hover, setHover] = useState<number | null>(null);
  const H = 180;
  return (
    <figure className="relative">
      <div className="flex h-[200px] items-end gap-3 border-b border-line/15 sm:gap-6" role="img" aria-label="Predicted versus observed frequency per colour">
        {/* gridlines */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[200px]">
          {[0.25, 0.5, 0.75].map((t) => t < max && (
            <div key={t} className="absolute inset-x-0 border-t border-line/[0.06]" style={{ bottom: (t / max) * H }}>
              <span className="num absolute -top-2 right-0 text-[10px] text-fg-faint">{t * 100}%</span>
            </div>
          ))}
        </div>
        {BASE.map((s, i) => (
          <div key={s.id} className="relative flex h-full flex-1 items-end justify-center gap-[2px]" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${s.label}: predicted ${pct(probs[i])}, observed ${pct(obs[i])}`}>
            <div className="w-1/3 max-w-[28px] rounded-t-[4px] border-2 border-b-0" style={{ height: (probs[i] / max) * H, borderColor: s.color, background: `repeating-linear-gradient(45deg, ${s.color}33 0 3px, transparent 3px 7px)` }} />
            <motion.div className="w-1/3 max-w-[28px] rounded-t-[4px]" style={{ background: s.color }} animate={{ height: (obs[i] / max) * H }} transition={{ type: 'spring', stiffness: 200, damping: 26 }} />
            {hover === i && (
              <div className="absolute bottom-full z-10 mb-2 w-40 rounded-lg border border-line/15 bg-ink-800 p-2.5 text-xs shadow-lift">
                <div className="mb-1 flex items-center gap-1.5 font-semibold"><span className="h-2 w-2 rounded-sm" style={{ background: s.color }} />{s.label} ({s.id})</div>
                <div className="flex justify-between text-fg-muted"><span>Predicted</span><span className="num text-fg">{pct(probs[i])}</span></div>
                <div className="flex justify-between text-fg-muted"><span>Observed</span><span className="num text-fg">{pct(obs[i])}</span></div>
                <div className="flex justify-between text-fg-muted"><span>Count</span><span className="num text-fg">{counts[i]} / {n}</span></div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3 sm:gap-6">
        {BASE.map((s, i) => (
          <div key={s.id} className="flex-1 text-center">
            <div className="text-xs font-semibold">{s.label}</div>
            <div className="num text-[11px] text-fg-muted">{pct(probs[i], 0)} → {n ? pct(obs[i], 0) : '—'}</div>
          </div>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-4 text-xs text-fg-muted">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border-2 border-fg-muted" style={{ background: 'repeating-linear-gradient(45deg, rgb(255 255 255 / .2) 0 2px, transparent 2px 5px)' }} /> Predicted (outlined)</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-fg-muted" /> Observed (solid)</span>
      </figcaption>
    </figure>
  );
}

function Convergence({ series }: { series: { n: number; d: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  if (series.length < 2) return <div className="grid h-[140px] place-items-center rounded-xl border border-dashed border-line/10 text-xs text-fg-faint">Spin a few times to plot convergence</div>;
  const W = 400, H = 140, pad = 4;
  const maxN = series[series.length - 1].n;
  const maxD = Math.max(0.1, ...series.map((p) => p.d));
  const x = (n: number) => pad + (Math.log10(n) / Math.log10(Math.max(10, maxN))) * (W - pad * 2);
  const y = (d: number) => H - pad - (d / maxD) * (H - pad * 2);
  const path = series.map((p, i) => `${i ? 'L' : 'M'}${x(p.n).toFixed(1)} ${y(p.d).toFixed(1)}`).join(' ');
  const hp = hover != null ? series[hover] : null;
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    series.forEach((p, i) => { const dd = Math.abs(x(p.n) - px); if (dd < bd) { bd = dd; best = i; } });
    setHover(best);
  };
  return (
    <div className="relative">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="h-[140px] w-full" preserveAspectRatio="none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label="Distance between observed and predicted distribution, shrinking as spins increase">
        {[0.25, 0.5, 0.75].map((t) => <line key={t} x1="0" x2={W} y1={y(maxD * t)} y2={y(maxD * t)} stroke="rgb(255 255 255 / .06)" vectorEffect="non-scaling-stroke" />)}
        <path d={path} fill="none" stroke="rgb(var(--silver))" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        {hp && <line x1={x(hp.n)} x2={x(hp.n)} y1="0" y2={H} stroke="rgb(255 255 255 / .3)" vectorEffect="non-scaling-stroke" />}
      </svg>
      {hp && (
        <div className="pointer-events-none absolute top-1 rounded-lg border border-line/15 bg-ink-800 px-2.5 py-1.5 text-xs shadow-lift" style={{ left: `clamp(0px, calc(${(x(hp.n) / W) * 100}% - 60px), calc(100% - 130px))` }}>
          <div className="num">After {hp.n} spins</div>
          <div className="num text-fg-muted">Off by {pct(hp.d)}</div>
        </div>
      )}
      <div className="mt-1 flex justify-between text-[10px] text-fg-faint"><span>1 spin</span><span>log scale</span><span>{maxN} spins</span></div>
    </div>
  );
}

export default function ProbabilityLab() {
  const reduced = useReducedMotion();
  const profile = useActiveProfile();
  const [weights, setWeights] = useState<number[]>(PRESETS[1].weights);
  const [counts, setCounts] = useState<number[]>([0, 0, 0, 0]);
  const [log, setLog] = useState<number[]>([]);
  const [series, setSeries] = useState<{ n: number; d: number }[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [mode, setMode] = useState<'chart' | 'table'>('chart');
  const controls = useAnimationControls();
  const segs = useMemo(() => BASE.map((b, i) => ({ ...b, weight: weights[i] })), [weights]);
  const probs = useMemo(() => probabilities(segs), [segs]);
  const total = counts.reduce((s, x) => s + x, 0);
  const totalWeight = weights.reduce((s, x) => s + x, 0);

  useEffect(() => { touchRecent('probability'); }, []);
  // Log the experiment when leaving the page if any spins were made
  const expRef = useRef({ total, probs, counts });
  expRef.current = { total, probs, counts };
  useEffect(() => () => {
    const e = expRef.current;
    if (e.total > 0) {
      recordPlay('probability', { summary: `${e.total} spins · ${pct(tvd(e.counts, e.probs))} off prediction`, value: e.total, outcome: 'complete' }, (r) => { r.probability.experiments++; return r; });
    }
  }, []);

  const resetObs = () => { setCounts([0, 0, 0, 0]); setLog([]); setSeries([]); };

  const applyOutcomes = (outs: number[]) => {
    // spins are serialised by `spinning`, so `counts` here is current
    const next = counts.slice();
    const pts: { n: number; d: number }[] = [];
    let n = total;
    for (const o of outs) {
      next[o]++; n++;
      if (n <= 20 || n % Math.ceil(n / 40) === 0 || n === total + outs.length) pts.push({ n, d: tvd(next, probs) });
    }
    setCounts(next);
    setSeries((sr) => [...sr, ...pts].slice(-400));
    setLog((l) => [...outs.slice().reverse(), ...l].slice(0, 30));
    updateRecords((r) => { r.probability.totalSpins += outs.length; return r; });
  };

  const spin = async (times: number) => {
    if (spinning || totalWeight === 0) return;
    setSpinning(true);
    const outs = Array.from({ length: times }, () => pick(probs, rand()));
    const last = outs[outs.length - 1];
    const target = targetRotation(probs, last, rotation, rand(), times === 1 ? 5 : 2);
    play('spin');
    await controls.start({ rotate: target }, reduced ? { duration: 0 } : { duration: times === 1 ? 2.6 : 0.9, ease: [0.12, 0.8, 0.18, 1] });
    setRotation(target);
    applyOutcomes(outs);
    play('land');
    setSpinning(false);
  };

  const setWeight = (i: number, w: number) => {
    const v = Math.max(0, Math.min(99, Math.round(w)));
    setWeights((ws) => ws.map((x, j) => (j === i ? v : x)));
    resetObs();
  };

  const chi = chiSquare(counts, probs);
  const dof = probs.filter((p) => p > 0).length - 1;

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6 3xl:max-w-[1600px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Experiment</div>
          <h1 className="title-brand text-metal mt-1 text-3xl sm:text-4xl">Probability Lab</h1>
          <p className="mt-1 max-w-xl text-sm text-fg-muted">Set the odds, predict the split, then spin. Over many trials, observed frequencies drift toward the maths — the law of large numbers in action.</p>
        </div>
        <div className="text-right">
          <div className="eyebrow">Lifetime spins</div>
          <div className="num text-lg font-bold">{profile.records.probability.totalSpins.toLocaleString()}</div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
        {/* Wheel + controls */}
        <section className="panel flex flex-col gap-5 p-5">
          <Wheel probs={probs} rotation={rotation} controls={controls} />
          <div className="grid grid-cols-3 gap-2">
            <button className="btn-primary" onClick={() => spin(1)} disabled={spinning || totalWeight === 0}>Spin</button>
            <button className="btn-ghost" onClick={() => spin(10)} disabled={spinning || totalWeight === 0}>×10</button>
            <button className="btn-ghost" onClick={() => spin(100)} disabled={spinning || totalWeight === 0}>×100</button>
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="title-brand text-sm text-silver">Odds</h2>
              <div className="flex flex-wrap justify-end gap-1">
                {PRESETS.map((p) => (
                  <button key={p.id} className="chip h-7 px-2.5 text-[11px]" aria-pressed={p.weights.every((w, i) => w === weights[i])} disabled={spinning} onClick={() => { setWeights(p.weights); resetObs(); }}>{p.name}</button>
                ))}
              </div>
            </div>
            <ul className="space-y-2">
              {segs.map((s, i) => (
                <li key={s.id} className="flex items-center gap-3 rounded-xl border border-line/[0.07] bg-ink-850 px-3 py-2">
                  <span className="grid h-6 w-6 place-items-center rounded-md font-display text-[11px] font-bold text-white" style={{ background: s.color }}>{s.id}</span>
                  <span className="flex-1 text-sm font-semibold">{s.label}</span>
                  <div className="flex items-center gap-1">
                    <button className="grid h-8 w-8 place-items-center rounded-lg text-fg-muted hover:bg-ink-700 hover:text-fg disabled:opacity-30" onClick={() => setWeight(i, s.weight - 1)} disabled={spinning || s.weight <= 0} aria-label={`Decrease ${s.label} weight`}>−</button>
                    <input
                      className="num h-8 w-11 rounded-lg border border-line/10 bg-ink-900 text-center text-sm focus:border-silver/60 focus:outline-none"
                      type="number" min={0} max={99} value={s.weight} disabled={spinning}
                      onChange={(e) => setWeight(i, Number(e.target.value))}
                      aria-label={`${s.label} weight`}
                    />
                    <button className="grid h-8 w-8 place-items-center rounded-lg text-fg-muted hover:bg-ink-700 hover:text-fg disabled:opacity-30" onClick={() => setWeight(i, s.weight + 1)} disabled={spinning || s.weight >= 99} aria-label={`Increase ${s.label} weight`}>+</button>
                  </div>
                  <span className="num w-14 text-right text-sm font-bold">{pct(probs[i])}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-fg-faint">{totalWeight === 0 ? 'Give at least one colour some weight to spin.' : 'Changing the odds starts a fresh set of observations.'}</p>
          </div>
        </section>

        {/* Results */}
        <section className="flex flex-col gap-4">
          <div className="panel p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="title-brand text-sm text-silver">Predicted vs observed <span className="num ml-1 text-fg-faint">n={total}</span></h2>
              <div className="flex items-center gap-2">
                <Segmented size="sm" label="View" value={mode} onChange={setMode} options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]} />
                <button className="text-xs font-semibold text-fg-muted hover:text-fg disabled:opacity-40" onClick={resetObs} disabled={total === 0 || spinning}>Reset</button>
              </div>
            </div>
            {mode === 'chart' ? <CompareChart probs={probs} counts={counts} /> : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-fg-faint"><th className="py-2 font-semibold">Colour</th><th className="font-semibold">Predicted</th><th className="font-semibold">Expected</th><th className="font-semibold">Observed</th><th className="text-right font-semibold">Frequency</th></tr></thead>
                <tbody className="num">
                  {segs.map((s, i) => (
                    <tr key={s.id} className="border-t hairline">
                      <td className="py-2 font-sans font-semibold"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />{s.label}</td>
                      <td>{pct(probs[i])}</td><td>{(probs[i] * total).toFixed(1)}</td><td>{counts[i]}</td><td className="text-right">{total ? pct(counts[i] / total) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-[1fr_260px]">
            <div className="panel p-5">
              <h2 className="mb-1 title-brand text-sm text-silver">Convergence</h2>
              <p className="mb-3 text-xs text-fg-muted">How far the observed split is from the prediction (total variation distance).</p>
              <Convergence series={series} />
            </div>
            <div className="panel flex flex-col gap-4 p-5">
              <div>
                <div className="eyebrow">Off by</div>
                <div className="num mt-1 text-2xl font-bold">{total ? pct(tvd(counts, probs)) : '—'}</div>
              </div>
              <div>
                <div className="eyebrow">Chi-square</div>
                <div className="num mt-1 text-lg font-bold">{total ? chi.toFixed(2) : '—'}<span className="ml-1 text-xs font-normal text-fg-faint">{dof} dof</span></div>
                <p className="mt-1 text-[11px] leading-snug text-fg-faint">Values near {Math.max(dof, 1)} are what chance alone produces; much larger suggests the wheel isn&apos;t behaving as predicted.</p>
              </div>
              <div>
                <div className="eyebrow mb-2">Last spins</div>
                {log.length === 0 ? <div className="text-xs text-fg-faint">None yet</div> : (
                  <div className="flex flex-wrap gap-1">
                    {log.map((o, i) => <span key={i} className="grid h-5 w-5 place-items-center rounded font-display text-[9px] font-bold text-white" style={{ background: BASE[o].color, opacity: 1 - i / 40 }} title={BASE[o].label}>{BASE[o].id}</span>)}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

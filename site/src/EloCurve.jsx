// Curva de elo partida a partida, com as divisões ao fundo. Passe o mouse (ou toque) para ver cada partida.
// `only`: ids das partidas em destaque (as da formação escolhida); o resto da curva fica apagado.
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { asset, rankPT, rName } from './data.js';
import { EASE, colorOf, dayMonth, nickOf, sign, useWidth } from './parts.jsx';

const WORD = { W: 'Vitória', L: 'Derrota', T: 'Empate' };

export default function EloCurve({ matches, ids, height = 220, act, only }) {
  const [ref, W] = useWidth();
  const [hit, setHit] = useState(null);
  const series = useMemo(() => ids.map(id => ({
    id, pts: [...(matches || [])].reverse().filter(m => (!act || m.act === act) && m.p[id]?.de != null).map(m => ({ m, s: m.p[id], t: Date.parse(m.at) })),
  })).filter(x => x.pts.length > 1), [matches, ids.join(), act]);
  if (!series.length) return null;

  const all = series.flatMap(x => x.pts), t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t));
  const vals = all.flatMap(p => [p.s.elo, p.s.eb]), lo = Math.floor((Math.min(...vals) - 20) / 100) * 100, hi = Math.ceil((Math.max(...vals) + 20) / 100) * 100;
  const small = W < 520, L = small ? 34 : 44, R = 14, T = 10, B = 24, H = height;
  const x = t => L + ((t - t0) / (t1 - t0 || 1)) * (W - L - R), y = e => T + (1 - (e - lo) / (hi - lo)) * (H - T - B);
  const tiers = []; for (let e = lo; e < hi; e += 100) tiers.push(e);
  const every = tiers.length > 7 ? 2 : 1;
  const days = []; { const n = small ? 3 : 5; for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * i) / n, d = dayMonth(new Date(t).toISOString()); if (d !== days[days.length - 1]?.d) days.push({ t, d }); } }

  const onMove = e => {
    const r = e.currentTarget.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = null;
    for (const q of series) for (const p of q.pts) { const d = Math.abs(x(p.t) - mx) + Math.abs(y(p.s.elo) - my) * 0.35; if (!best || d < best.d) best = { d, id: q.id, p }; }
    setHit(best);
  };
  return (
    <div className="curve" ref={ref} style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={`Elo de ${ids.map(nickOf).join(', ')} partida a partida`} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHit(null)}>
          {tiers.map(e => (
            <g key={e}>
              <rect x={L} y={y(e + 100)} width={W - L - R} height={y(e) - y(e + 100)} className={'cv-band' + (Math.round(e / 100) % 2 ? ' b' : '') + (e % 300 === 0 ? ' major' : '')} />
              {(Math.round(e / 100) % every === 0) && <image href={asset.rank(rName(e / 100))} x={small ? 2 : 6} y={(y(e) + y(e + 100)) / 2 - (small ? 11 : 13)} width={small ? 22 : 26} height={small ? 22 : 26}><title>{rankPT(rName(e / 100))}</title></image>}
            </g>
          ))}
          {days.map(({ t, d }, i) => <text key={d} x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : t === t1 ? 'end' : 'middle'} className="cv-day">{d}</text>)}
          {series.map(({ id, pts }, si) => {
            // Partida sem RR registrado no meio: o trecho vira tracejado em vez de fingir uma linha contínua.
            let d = '', gaps = '';
            pts.forEach((p, i) => { const q = pts[i - 1], broke = q && Math.abs(p.s.eb - q.s.elo) > 0; if (broke) gaps += `M${x(q.t).toFixed(1)} ${y(q.s.elo).toFixed(1)}L${x(p.t).toFixed(1)} ${y(p.s.elo).toFixed(1)}`; d += `${i && !broke ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.s.elo).toFixed(1)}`; });
            const end = pts[pts.length - 1], mine = only ? pts.map((p, i) => [p, pts[i - 1]]).filter(([p]) => only.has(p.m.id)) : [];
            return (
              <g key={id} style={{ color: colorOf(id) }}>
                {gaps && <path d={gaps} fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 5" opacity={only ? 0.3 : 0.6} />}
                {mine.length > 0 && <path d={mine.map(([p, q]) => `M${x(q && q.s.elo === p.s.eb ? q.t : p.t).toFixed(1)} ${y(p.s.eb).toFixed(1)}L${x(p.t).toFixed(1)} ${y(p.s.elo).toFixed(1)}`).join('')} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />}
                {mine.map(([p]) => <circle key={p.m.id} cx={x(p.t)} cy={y(p.s.elo)} r="3.2" fill="currentColor" stroke="#0b0f1a" strokeWidth="1" />)}
                <motion.path d={d} opacity={only ? 0.32 : 1} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease: EASE, delay: si * 0.15 }} />
                <circle cx={x(end.t)} cy={y(end.s.elo)} r="5" fill="currentColor" stroke="#0b0f1a" strokeWidth="2" />
              </g>
            );
          })}
          {hit && <g pointerEvents="none"><line x1={x(hit.p.t)} x2={x(hit.p.t)} y1={T} y2={H - B} className="cv-cross" /><circle cx={x(hit.p.t)} cy={y(hit.p.s.elo)} r="6" fill={colorOf(hit.id)} stroke="#fff" strokeWidth="2" /></g>}
        </svg>
      )}
      {hit && (
        <div className="cv-tip" style={{ left: Math.min(Math.max(x(hit.p.t), 92), W - 92), top: y(hit.p.s.elo) > 92 ? y(hit.p.s.elo) - 12 : y(hit.p.s.elo) + 14, translate: y(hit.p.s.elo) > 92 ? '-50% -100%' : '-50% 0' }}>
          <b style={{ color: colorOf(hit.id) }}>{ids.length > 1 ? nickOf(hit.id) + ' · ' : ''}{rankPT(rName(hit.p.s.elo / 100))}, {hit.p.s.elo % 100} RR</b>
          <span>{dayMonth(hit.p.m.at)} · {WORD[hit.p.s.res]} {hit.p.s.us}:{hit.p.s.them} · {hit.p.m.map}</span>
          <span>{sign(hit.p.s.de)} RR{hit.p.s.de !== hit.p.s.rr && hit.p.s.res === 'L' ? ' (protegido da queda)' : ''}</span>
        </div>
      )}
    </div>
  );
}

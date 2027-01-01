import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { asset, rankPT, rIdx, rName, actKey, actLabel, fmt } from './data.js';
import EloCurve from './EloCurve.jsx';
import { Goals, Feats } from './Goals.jsx';
import { Seg, useWidth } from './parts.jsx';

const EASE = [0.16, 1, 0.3, 1];
const TIER_PT = ['Ferro', 'Bronze', 'Prata', 'Ouro', 'Platina', 'Diamante', 'Ascendente', 'Imortal', 'Radiante'];

function Reveal({ className = '', children, delay = 0 }) {
  return (
    <motion.section className={'panel ' + className} initial={{ opacity: 0, y: 30 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.8, ease: EASE, delay }}>
      {children}
    </motion.section>
  );
}

/* ---------------- histórico de elo ---------------- */
const RECENT_ACTS = 10;

function EloChart({ players }) {
  const [hidden, setHidden] = useState(() => new Set());
  // no celular o gráfico começa só com os últimos atos, para os rótulos ficarem legíveis
  const [showAll, setShowAll] = useState(() => !window.matchMedia?.('(max-width: 820px)').matches);
  const allActs = useMemo(() => [...new Set(players.flatMap(p => (p.history || []).map(h => h[0])))].sort((a, b) => actKey(a) - actKey(b)), [players]);
  const acts = showAll ? allActs : allActs.slice(-RECENT_ACTS);
  const series = players.map(p => ({ p, pts: (p.history || []).map(h => ({ act: h[0], r: rIdx(h[1]), rank: h[1], wr: h[2] })).filter(x => x.r != null && acts.includes(x.act)).sort((a, b) => actKey(a.act) - actKey(b.act)) }));
  const all = series.flatMap(s => s.pts.map(x => x.r));
  const lo = Math.max(0, Math.floor((Math.min(...all) - 1) / 3) * 3), hi = Math.min(24, Math.ceil((Math.max(...all) + 2) / 3) * 3);
  // Desenhado na largura real da tela: no celular some o nome do elo (fica o ícone) e os textos não encolhem.
  const [ref, width] = useWidth(1000), small = width < 560, W = Math.max(width, showAll ? 640 : 0);
  const H = small ? 270 : 380, L = small ? 40 : 146, R = small ? 16 : 24, T = 18, B = small ? 34 : 44, ico = small ? 26 : 32;
  useEffect(() => { if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth; }, [showAll, W, ref]);
  const x = a => L + (acts.length === 1 ? (W - L - R) / 2 : (acts.indexOf(a) / (acts.length - 1)) * (W - L - R));
  const y = r => T + (1 - (r + 0.5 - lo) / (hi - lo)) * (H - T - B);
  const ticks = []; for (let t = lo; t < hi; t += 3) ticks.push(t);
  const labelEvery = Math.ceil(acts.length / Math.max(2, Math.floor((W - L - R) / (small ? 54 : 92))));

  return (
    <div className="elo">
      <div className="elo-legend" role="group" aria-label="Mostrar ou esconder jogador">
        {players.map(p => (
          <button key={p.id} type="button" className={hidden.has(p.id) ? 'off' : ''} style={{ '--pc': p.color }} aria-pressed={!hidden.has(p.id)}
            onClick={() => setHidden(h => { const n = new Set(h); n.has(p.id) ? n.delete(p.id) : n.add(p.id); return n; })}>
            <i />{p.nick}<em>{rankPT(p.rank)} · pico {rankPT(p.peak)}</em>
          </button>
        ))}
        {allActs.length > RECENT_ACTS && (
          <button type="button" className="elo-range" onClick={() => setShowAll(v => !v)}>
            {showAll ? `Só os últimos ${RECENT_ACTS} atos` : `Ver todos os ${allActs.length} atos`}
          </button>
        )}
      </div>
      <div className="elo-wrap" ref={ref}>
        <svg key={showAll ? 'all' : 'recent'} width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="elo-svg" role="img" aria-label="Elo de cada jogador ao longo dos atos">
          {ticks.map(t => (
            <g key={t}>
              <rect x={L} y={y(t + 2.5)} width={W - L - R} height={y(t - 0.5) - y(t + 2.5)} className={(t / 3) % 2 ? 'band b' : 'band'} />
              <image href={asset.rank(rName(t))} x={small ? 2 : 8} y={(y(t - 0.5) + y(t + 2.5)) / 2 - ico / 2} width={ico} height={ico} />
              {!small && <text x={46} y={(y(t - 0.5) + y(t + 2.5)) / 2 + 4} className="elo-tier">{TIER_PT[t / 3]}</text>}
            </g>
          ))}
          {acts.map((a, i) => (acts.length - 1 - i) % labelEvery === 0 ? (
            <text key={a} x={Math.min(x(a), W - 22)} y={H - 12} textAnchor="middle" className="elo-act">{a.replace(': ', ' ')}</text>
          ) : null)}
          {series.map(({ p, pts }, si) => {
            if (hidden.has(p.id) || !pts.length) return null;
            const d = pts.map((q, i) => `${i ? 'L' : 'M'}${x(q.act).toFixed(1)} ${y(q.r).toFixed(1)}`).join(' ');
            return (
              <g key={p.id} style={{ color: p.color }}>
                <motion.path d={d} fill="none" stroke="currentColor" strokeWidth={small ? 2.5 : 3} strokeLinejoin="round" strokeLinecap="round"
                  initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.8, ease: EASE, delay: si * 0.2 }}
                  style={{ filter: `drop-shadow(0 0 6px ${p.color})` }} />
                {pts.map((q, i) => (
                  <motion.circle key={q.act} cx={x(q.act)} cy={y(q.r)} r={i === pts.length - 1 ? (small ? 5.5 : 7) : small ? 3.5 : 4.5} fill={i === pts.length - 1 ? 'currentColor' : '#0b0f1a'} stroke="currentColor" strokeWidth="2.5"
                    className="elo-pt" tabIndex={0}
                    data-tip={`${p.nick} · ${q.act}: ${rankPT(q.rank)}${q.wr != null ? ` · ${fmt(q.wr, 0)}% de vitórias` : ''}`}
                    initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.4 + si * 0.2 + (i / pts.length) * 1.4, type: 'spring', stiffness: 300, damping: 18 }} />
                ))}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="note">Cada ponto é o maior elo alcançado no ato. Passe o mouse (ou toque) num ponto para ver o detalhe. Atos sem ranqueada não aparecem.</p>
    </div>
  );
}

/* ---------------- forma recente ---------------- */
function Arrow({ now, base, low }) {
  if (now == null || base == null) return null;
  const up = low ? now < base : now > base;
  const same = Math.abs(now - base) <= Math.abs(base) * 0.02;
  return <span className={'arrow ' + (same ? 'eq' : up ? 'up' : 'down')}>{same ? '＝' : up ? '▲' : '▼'}</span>;
}

function Form({ p }) {
  const f = p.form;
  if (!f) return null;
  const rows = [...f.rows].reverse(); // mais antiga -> mais recente
  return (
    <div className="form-row" style={{ '--pc': p.color }}>
      <div className="form-id">
        <img src={asset.portrait(p.card.n)} alt="" />
        <div><b>{p.nick}</b><small>{f.wins}V em {f.n} · {f.streak > 1 ? `${f.streak} ${f.streakRes === 'w' ? 'vitórias' : 'derrotas'} seguidas` : f.streakRes === 'w' ? 'venceu a última' : 'perdeu a última'}</small></div>
      </div>
      <motion.div className="form-dots" initial="h" whileInView="s" viewport={{ once: true }} variants={{ s: { transition: { staggerChildren: 0.035 } } }}>
        {rows.map((r, i) => (
          <motion.a key={i} className={'dot-' + r.res} href={r.id ? `#/partida/${r.id}` : undefined} aria-label={`${r.map}, ${r.us} a ${r.them}`}
            data-tip={`${r.map} ${r.us}:${r.them} · ${r.k}/${r.dth}/${r.a} · ACS ${r.acs}`}
            variants={{ h: { opacity: 0, scaleY: 0.2 }, s: { opacity: 1, scaleY: 1, transition: { duration: 0.35, ease: EASE } } }} />
        ))}
      </motion.div>
      <dl className="form-stats">
        <div data-tip="ACS médio nas últimas partidas, comparado à média do ato"><dt>ACS</dt><dd>{fmt(f.acs, 0)}<Arrow now={f.acs} base={p.d.acs} /></dd><small>ato {fmt(p.d.acs, 0)}</small></div>
        <div data-tip="K/D nas últimas partidas, comparado ao do ato"><dt>K/D</dt><dd>{fmt(f.kd, 2)}<Arrow now={f.kd} base={p.d.kd} /></dd><small>ato {fmt(p.d.kd, 2)}</small></div>
        <div data-tip="HS% médio nas últimas partidas, comparado ao do ato"><dt>HS%</dt><dd>{fmt(f.hs, 1)}%<Arrow now={f.hs} base={p.d.hs} /></dd><small>ato {fmt(p.d.hs, 1)}%</small></div>
        <div data-tip="DDΔ médio nas últimas partidas, comparado ao do ato"><dt>DDΔ</dt><dd>{f.dd > 0 ? '+' : ''}{fmt(f.dd, 0)}<Arrow now={f.dd} base={p.d.dd} /></dd><small>ato {fmt(p.d.dd, 1)}</small></div>
      </dl>
    </div>
  );
}

export default function Evolucao({ squad, visit }) {
  const { players } = squad, [who, setWho] = useState('all');
  const ids = who === 'all' ? players.map(p => p.id) : [who];
  // Começo de ato, ainda sem RR: a curva continua sendo a do que acabou.
  const act = !squad.prevAct || players.some(p => squad.matches.filter(m => m.act === squad.act && m.p[p.id]?.de != null).length > 2) ? squad.act : squad.prevAct;
  return (
    <motion.main className="evo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <div className="rk-head">
        <p className="eyebrow"><span className="eyebrow-line" /> Evolução · elo, metas da semana e conquistas</p>
        <h1 className="title rk-title">
          <span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: EASE }}>DE ONDE VIEMOS,</motion.span></span>
          <span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}>PRA ONDE VAMOS</motion.span></span>
        </h1>
      </div>

      {squad.matches && <Goals squad={squad} me={visit.me} />}

      {squad.matches && (
        <Reveal className="evo-curve">
          <header className="panel-h"><h2>Elo no ato</h2><span>partida a partida, {actLabel(act)}</span></header>
          <Seg label="Jogador" value={who} options={[['all', 'Todos'], ...players.map(p => [p.id, p.nick])]} onChange={setWho} />
          <EloCurve matches={squad.matches} ids={ids} act={act} height={300} />
        </Reveal>
      )}

      <Reveal className="evo-elo">
        <header className="panel-h"><h2>Histórico de elo</h2><span>pico de cada ato</span></header>
        <EloChart players={players} />
      </Reveal>

      <Reveal className="evo-form">
        <header className="panel-h"><h2>Forma recente</h2><span>últimas partidas, da mais antiga à mais recente</span></header>
        {players.map(p => <Form key={p.id} p={p} />)}
      </Reveal>

      {squad.matches && <Feats squad={squad} me={visit.me} />}
    </motion.main>
  );
}

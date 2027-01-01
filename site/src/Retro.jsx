// Retrospectiva do ato em quadros, no estilo dos stories: toque na direita para avançar e na esquerda para voltar.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { actLabel, asset, go, makeSquad } from './data.js';
import { retroActs, slides } from './retro.js';
import { RankIcon } from './ui.jsx';
import { H, ShareButton, W, frame, img } from './share.jsx';
import { EASE, Face, Seg } from './parts.jsx';

const TONE = { w: '#3fe0a8', l: '#ff5d6c' };

async function drawSlide(ctx, s, squad) {
  const agent = s.agent || squad.players.find(p => p.id === s.agentOf)?.card.n, color = s.rows.find(r => r.id)?.color || '#ff4655';
  const p = await frame(ctx, { bg: s.map && asset.map(s.map), color: TONE[s.tone] || color });
  if (agent) { ctx.globalAlpha = 0.6; p.fit(await img(asset.pose(agent)), 250, 120, 980, 760); ctx.globalAlpha = 1; const f = ctx.createLinearGradient(0, 380, 0, 830); f.addColorStop(0, 'rgba(11,15,26,0)'); f.addColorStop(1, 'rgba(11,15,26,.97)'); p.rect(0, 380, W, H - 380, f); }
  let y = 230;
  p.t(s.eyebrow.toUpperCase(), 64, y, { font: '600 28px "Chakra Petch"', fill: '#aab1c2', spacing: 4, max: 950 }); y += 124;
  p.t(s.title.toUpperCase(), 58, y, { font: 'italic 800 132px "Barlow Condensed"', max: 960 });
  if (s.big) { y += 205; p.t(s.big, 56, y, { font: 'italic 800 230px "Barlow Condensed"', fill: TONE[s.tone] || '#ece8e1', max: 960 }); y += 56; p.t(s.label, 64, y, { font: '500 34px Inter', fill: '#ced3de', max: 950 }); } else y = Math.max(y, agent ? 640 : 380);
  if (s.text) { y += 64; p.t(s.text, 64, y, { font: '500 32px Inter', fill: '#aab1c2', max: 950 }); }
  const n = s.rows.length, top = Math.max(y + 56, H - 150 - n * 142), h = Math.min(142, (H - 130 - top) / Math.max(n, 1));
  for (let i = 0; i < n; i++) {
    const r = s.rows[i], ry = top + i * h; p.cut(60, ry, W - 120, h - 16, 20, 'rgba(18,26,43,.9)', r.color + '66'); p.rect(60, ry, 84, 5, r.color);
    let x = 92; if (r.face) { p.cover(await img(asset.portrait(r.face)), 62, ry + 6, h - 24, h - 24, 1, 0.1); x = 62 + h; } else if (r.rank) { p.fit(await img(asset.rank(r.rank)), 76, ry + 14, h - 44, h - 44); x = 62 + h; }
    const vw = p.t(r.value + (r.unit ? ` ${r.unit}` : ''), W - 92, ry + h / 2 + 12, { font: '700 58px "Barlow Condensed"', fill: TONE[r.tone] || '#ece8e1', align: 'right', max: 430 });
    p.t(r.name.toUpperCase(), x, ry + h / 2 - 12, { font: 'italic 800 46px "Barlow Condensed"', max: W - 130 - x - vw }); p.t(r.sub, x, ry + h / 2 + 30, { font: '500 24px Inter', fill: '#aab1c2', max: W - 130 - x - vw });
  }
}

export default function Retro({ squad }) {
  const { acts, open } = useMemo(() => retroActs(squad), [squad]);
  const [act, setAct] = useState(open);
  const view = useMemo(() => (act === squad.act ? squad : makeSquad(squad.raw, { period: 'prev', form: 'all' })), [squad, act]);
  const list = useMemo(() => (act ? slides(squad, view, act) : []), [squad, view, act]), [i, setI] = useState(0), s = list[i], box = useRef(null), touch = useRef(null);
  const move = useCallback(d => setI(v => Math.max(0, Math.min(list.length - 1, v + d))), [list]);
  useEffect(() => { const on = e => { if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); move(1); } if (e.key === 'ArrowLeft') move(-1); }; window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on); }, [move]);
  useEffect(() => { list.slice(i + 1, i + 3).forEach(x => { if (x.map) new Image().src = asset.map(x.map); }); }, [i, list]);
  if (!s) return <motion.main className="state-msg" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>Ainda há poucas partidas para uma retrospectiva. <a href="#/">Voltar</a></motion.main>;
  const agent = s.agent || squad.players.find(p => p.id === s.agentOf)?.card.n;
  const tap = e => { if (e.target.closest('a, button')) return; const r = box.current.getBoundingClientRect(); move(e.clientX - r.left < r.width * 0.32 ? -1 : 1); };
  return (
    <motion.main className="retro" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {acts.length > 1 && <Seg label="Ato" value={act} options={acts.map(a => [a, actLabel(a)])} onChange={a => { setAct(a); setI(0); }} />}
      <div className="rt-box" ref={box} onClick={tap} onTouchStart={e => { touch.current = e.touches[0].clientX; }} onTouchEnd={e => { const d = e.changedTouches[0].clientX - (touch.current ?? e.changedTouches[0].clientX); if (Math.abs(d) > 50) { e.preventDefault(); move(d < 0 ? 1 : -1); } }}>
        <div className="rt-bars" role="progressbar" aria-valuemin={1} aria-valuemax={list.length} aria-valuenow={i + 1} aria-label={`Quadro ${i + 1} de ${list.length}`}>{list.map((x, k) => <i key={x.k} className={k <= i ? 'on' : ''} />)}</div>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.section key={act + s.k} className={'rt ' + (s.tone || '') + (agent ? ' has-art' : '')} initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.45, ease: EASE }} aria-live="polite">
            {s.map && <motion.span className="rt-bg" style={{ backgroundImage: `url(${asset.map(s.map)})` }} initial={{ scale: 1.15 }} animate={{ scale: 1 }} transition={{ duration: 6, ease: 'easeOut' }} />}
            {agent && <motion.img className="rt-art" src={asset.pose(agent)} alt="" initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }} />}
            <div className="rt-in">
              <p className="eyebrow"><span className="eyebrow-line" /> {s.eyebrow}</p>
              <h1><span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.8, ease: EASE, delay: 0.1 }}>{s.title}</motion.span></span></h1>
              {s.big && <motion.b className="rt-big" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 16, delay: 0.25 }}>{s.big}</motion.b>}
              {s.label && <p className="rt-label">{s.label}</p>}
              {s.text && <p className="rt-text">{s.text}</p>}
              {s.href && <a className="rt-link" href={s.href}>Ver os detalhes →</a>}
              <ul>
                {s.rows.map((r, k) => (
                  <motion.li key={r.name} style={{ '--pc': r.color }} initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.55, ease: EASE, delay: 0.4 + k * 0.1 }}>
                    {r.face ? <Face n={r.face} /> : r.rank ? <RankIcon rank={r.rank} className="face" /> : null}
                    <span><b>{r.name}</b><small>{r.sub}</small></span><strong className={r.tone || ''}>{r.value}{r.unit && <em>{r.unit}</em>}</strong>
                  </motion.li>
                ))}
              </ul>
            </div>
          </motion.section>
        </AnimatePresence>
      </div>
      <div className="rt-act">
        <button type="button" className="btn-ghost" onClick={() => move(-1)} disabled={!i} aria-label="Quadro anterior">←</button>
        <ShareButton key={s.k} draw={ctx => drawSlide(ctx, s, squad)} name={`retrospectiva-${s.k}`} title={`${s.title}: ${s.eyebrow}`} label="Mandar no grupo" />
        {s.last ? <button type="button" className="btn-ghost" onClick={() => go('#/')}>Fechar</button> : <button type="button" className="btn-ghost" onClick={() => move(1)} aria-label="Próximo quadro">→</button>}
      </div>
    </motion.main>
  );
}

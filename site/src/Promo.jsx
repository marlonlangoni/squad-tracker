// Tela cheia quando alguém sobe de elo desde a última visita. No perfil dá para rever a última subida.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { asset, rIdx, rName, rankPT, rated } from './data.js';
import { H, ShareButton, W, frame, img } from './share.jsx';
import { EASE, dayMonth, useOverlay } from './parts.jsx';
import { get, put } from './Me.jsx';

// Última partida em que a divisão subiu: {from, to, m}.
export function lastPromotion(ms, id) {
  for (const m of ms || []) { const s = m.p[id]; if (s?.de == null) continue; const a = Math.floor(s.eb / 100), b = Math.floor(s.elo / 100); if (b > a) return { id, from: rName(a), to: rName(b), m }; }
  return null;
}
export const replayPromo = p => window.dispatchEvent(new CustomEvent('promo', { detail: p }));

async function drawPromo(ctx, x, p) {
  const q = await frame(ctx, { bg: asset.map(x.m?.map || p.bestMap.n), color: p.color });
  const g = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 620); g.addColorStop(0, p.color + '99'); g.addColorStop(1, p.color + '00'); q.rect(0, 0, W, H, g);
  ctx.globalAlpha = 0.5; q.fit(await img(asset.pose(p.card.n)), -40, 130, W + 80, 900); ctx.globalAlpha = 1;
  const f = ctx.createLinearGradient(0, 560, 0, 1000); f.addColorStop(0, 'rgba(11,15,26,0)'); f.addColorStop(1, 'rgba(11,15,26,.96)'); q.rect(0, 560, W, H - 560, f);
  q.fit(await img(asset.rank(x.to)), W / 2 - 190, 470, 380, 380);
  q.t('SUBIU DE ELO', W / 2, 950, { font: '600 34px "Chakra Petch"', align: 'center', spacing: 10, fill: p.color });
  q.t(rankPT(x.to).toUpperCase(), W / 2, 1080, { font: 'italic 800 150px "Barlow Condensed"', align: 'center', max: 980 });
  q.t(`${p.nick} saiu de ${rankPT(x.from)}${x.m ? ` · ${x.m.map}, ${dayMonth(x.m.at)}` : ''}`, W / 2, 1150, { font: '500 32px Inter', align: 'center', fill: '#ced3de', max: 960 });
}

const SEEN = 'squad-elo-visto';
export default function Promo({ squad }) {
  const [queue, setQueue] = useState([]), x = queue[0], p = x && squad.players.find(q => q.id === x.id);
  const close = useCallback(() => setQueue(q => q.slice(1)), []);
  useOverlay(!!p, close);
  useEffect(() => {
    // Compara com o último elo que este aparelho já viu. Guarda na hora, para a mesma subida não aparecer de novo ao recarregar.
    const was = get(SEEN) || {};
    const up = squad.players.filter(q => rated(q.rank) && rated(was[q.id]) && rIdx(q.rank) > rIdx(was[q.id])).map(q => ({ id: q.id, from: was[q.id], to: q.rank, m: lastPromotion(squad.matches, q.id)?.m }));
    put(SEEN, { ...was, ...Object.fromEntries(squad.players.filter(q => rated(q.rank)).map(q => [q.id, q.rank])) });
    if (up.length) setQueue(l => [...l, ...up]);
  }, [squad]);
  useEffect(() => { const on = e => setQueue([e.detail]); window.addEventListener('promo', on); return () => window.removeEventListener('promo', on); }, []);
  const sparks = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * 360 + (i % 3) * 5, d: 180 + ((i * 53) % 190), s: 3 + (i % 4), t: 0.5 + (i % 5) * 0.05 })), []);
  return (
    <AnimatePresence>
      {p && (
        <motion.div key={x.id + x.to} className="promo" role="dialog" aria-modal="true" aria-label={`${p.nick} subiu para ${rankPT(x.to)}`} style={{ '--pc': p.color }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} onClick={close}>
          <motion.img className="promo-art" src={asset.pose(p.card.n)} alt="" initial={{ opacity: 0, scale: 1.25 }} animate={{ opacity: 0.38, scale: 1 }} transition={{ duration: 1.6, ease: EASE }} />
          <span className="promo-rays" aria-hidden="true" />
          <div className="promo-in">
            <div className="promo-emblem">
              <motion.img src={asset.rank(x.from)} alt="" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: [0, 1, 1, 0], scale: [0.6, 0.85, 0.9, 1.5], filter: ['brightness(1)', 'brightness(1)', 'brightness(1.6)', 'brightness(6)'] }} transition={{ duration: 1.25, times: [0, 0.3, 0.75, 1], ease: 'easeIn' }} />
              <motion.img src={asset.rank(x.to)} alt="" initial={{ opacity: 0, scale: 0.2, rotate: -14 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 190, damping: 13, delay: 1.15 }} />
              {[0, 1, 2].map(i => <motion.i key={i} className="promo-ring" initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: [0, 0.9, 0], scale: [0.3, 1.2 + i * 0.5, 2 + i * 0.7] }} transition={{ duration: 1.3, delay: 1.15 + i * 0.13, ease: 'easeOut' }} />)}
              {sparks.map((s, i) => <motion.i key={'s' + i} className="promo-spark" style={{ width: s.s, height: s.s, rotate: s.a }} initial={{ opacity: 0, x: 0, y: 0 }} animate={{ opacity: [0, 1, 0], x: Math.cos((s.a * Math.PI) / 180) * s.d, y: Math.sin((s.a * Math.PI) / 180) * s.d }} transition={{ duration: 1.1 + s.t, delay: 1.15, ease: 'easeOut' }} />)}
            </div>
            <motion.p className="promo-eye" initial={{ opacity: 0, letterSpacing: '0.8em' }} animate={{ opacity: 1, letterSpacing: '0.34em' }} transition={{ delay: 1.35, duration: 0.8, ease: EASE }}>{p.nick} subiu de elo</motion.p>
            <h2><span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ delay: 1.45, duration: 0.9, ease: EASE }}>{rankPT(x.to)}</motion.span></span></h2>
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.75, duration: 0.6, ease: EASE }}>
              <p className="muted">Antes: {rankPT(x.from)}{x.m ? ` · ${x.m.map}, ${dayMonth(x.m.at)}` : ''}</p>
              <div className="promo-act" onClick={e => e.stopPropagation()}>
                <ShareButton draw={ctx => drawPromo(ctx, x, p)} name={`promocao-${p.id}`} title={`${p.nick} subiu para ${rankPT(x.to)}`} />
                <button type="button" className="btn-ghost" onClick={close} autoFocus>Continuar</button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

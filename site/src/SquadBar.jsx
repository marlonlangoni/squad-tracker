// Barra da tela inicial: quatro atalhos, cada um já com a resposta mais útil daquela tela.
import { useMemo } from 'react';
import { motion } from 'motion/react';
import { actLabel, asset, slug } from './data.js';
import { DUOS, TRIO, select } from './matches.js';
import { weeks } from './goals.js';
import { retroActs } from './retro.js';
import { CountUp } from './ui.jsx';
import { EASE, formName, plural } from './parts.jsx';

export default function SquadBar({ squad }) {
  const m = squad.squadMap, { top, goals, recap } = useMemo(() => {
    if (!squad.matches) return {};
    const t = [...DUOS, TRIO].map(f => { const l = select(squad.matches, { period: '30', form: f }, squad.ctx), id = f.split('+')[0]; return { f, n: l.length, w: l.filter(x => x.p[id].res === 'W').length }; }).sort((a, b) => b.n - a.n)[0];
    const cur = weeks(squad.matches).pop(), all = cur?.now ? [...Object.values(cur.p).flat(), ...(cur.duo?.goals || [])] : [];
    return { recap: retroActs(squad).open, top: t?.n ? t : null, goals: all.length ? { hit: all.filter(g => g.hit).length, n: all.length } : null };
  }, [squad]);
  return (
    <motion.nav className="squadbar" aria-label="Atalhos do squad" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05, duration: 0.9, ease: EASE }}>
      {top && (
        <a className="sb-item" href={`#/juntos/${top.f}`}>
          <small>Juntos, últimos 30 dias</small>
          <b>{formName(top.f)}</b>
          <span className="muted">{plural(top.n, 'partida', 'partidas')} · {Math.round((top.w / top.n) * 100)}% de vitórias</span>
        </a>
      )}
      {m && (
        <a className="sb-item sb-map" href={`#/mapas/${slug(m.n)}`} style={{ backgroundImage: `url(${asset.mapThumb(m.n)})` }}>
          <small>Melhor mapa do squad</small>
          <b>{m.n}</b>
          <span className="muted">{Math.round((m.w / (m.w + m.l)) * 100)}% de vitórias no ato{m.prev ? ' passado' : ''}</span>
        </a>
      )}
      {goals && (
        <a className="sb-item" href="#/evolucao">
          <small>Metas da semana</small>
          <b><CountUp value={goals.hit} delay={1.1} /> de {goals.n}</b>
          <span className="muted">{goals.hit === goals.n ? 'todas batidas' : 'batidas até agora'}</span>
        </a>
      )}
      {recap && (
        <a className="sb-item" href="#/retrospectiva">
          <small>Retrospectiva</small>
          <b>{actLabel(recap)}</b>
          <span className="muted">{recap !== squad.act || squad.next ? 'o ato acabou: veja como foi' : 'o ato de vocês até agora'}</span>
        </a>
      )}
    </motion.nav>
  );
}

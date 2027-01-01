import { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';
import { asset, rankPT, actLabel, ROLES_PT } from './data.js';
import { daysSince } from './matches.js';
import { CountUp, Corners, RankIcon } from './ui.jsx';
import Idle, { canWarp } from './Idle.jsx';
import Mood from './Mood.jsx';

const EASE = [0.16, 1, 0.3, 1];
const SPRING = { stiffness: 220, damping: 22, mass: 0.6 };

// Vídeo com transparência (WebM VP9) não funciona no Safari: lá, e para quem pede menos movimento, fica a imagem parada.
const canIdle = typeof window !== 'undefined'
  && !/^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent)
  && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function PlayerCard({ p, index, dim, locked, onHover, onLock }) {
  const ref = useRef(null);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, SPRING), sy = useSpring(my, SPRING);
  const rotY = useTransform(sx, [-0.5, 0.5], [-9, 9]);
  const rotX = useTransform(sy, [-0.5, 0.5], [7, -7]);
  const artX = useTransform(sx, [-0.5, 0.5], [-14, 14]);
  const artY = useTransform(sy, [-0.5, 0.5], [-8, 8]);
  const glareX = useTransform(sx, [-0.5, 0.5], ['20%', '80%']);

  const fine = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

  const onMove = e => {
    if (!fine) return;
    const r = ref.current.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  };
  const reset = () => { mx.set(0); my.set(0); onHover(null); };

  const d = p.d, ag = p.card || p.main;
  const idle = asset.idle(ag.n), warp = !(idle && canIdle) && canWarp;
  // Sequência atual: brasas a partir de 3 vitórias, gelo a partir de 3 derrotas. Quem não joga há dias fica com o aviso.
  const mood = p.streak?.n >= 3 ? (p.streak.k === 'W' ? 'hot' : 'cold') : null, away = p.lastAt ? daysSince(p.lastAt) : 0;
  const artProps = {
    className: 'pcard-art' + (idle ? ' is-idle' : ''), draggable: 'false', style: { x: artX, y: artY },
    initial: { opacity: 0, scale: 1.08 }, animate: { opacity: 1, scale: 1 },
    transition: { delay: 0.7 + index * 0.13, duration: 1.2, ease: EASE },
  };
  const mmrUp = d.mmr?.verdict === 'acima', mmrDown = d.mmr?.verdict === 'abaixo';
  // Começo de ato: quantas partidas já fez no ato novo e quantas faltam para sair o elo.
  const need = p.novo?.need ?? (d.rated ? null : p.need);

  return (
    <motion.div
      role="listitem"
      className={'pcard' + (locked ? ' is-locked' : '') + (dim ? ' is-dim' : '') + (mood ? ' is-' + mood : '') + (away >= 5 ? ' is-away' : '')}
      style={{ '--pc': p.color, '--ac': ag.c }}
      initial={{ opacity: 0, y: 60, clipPath: 'inset(100% 0 0 0)' }}
      animate={{ opacity: 1, y: 0, clipPath: 'inset(-40% -10% 0 -10%)' }}
      transition={{ delay: 0.45 + index * 0.13, duration: 1, ease: EASE }}
    >
      <motion.button
        ref={ref}
        type="button"
        className="pcard-btn"
        aria-pressed={locked}
        aria-label={`${p.name} (${p.nick}#${p.tag}), ${rankPT(p.rank)}. Abrir resumo.`}
        onPointerMove={onMove}
        onPointerEnter={() => onHover(p.id)}
        onPointerLeave={reset}
        onFocus={() => onHover(p.id)}
        onBlur={() => onHover(null)}
        onClick={() => onLock(p.id)}
        style={{ rotateX: rotX, rotateY: rotY }}
        whileHover={{ y: -10 }}
        whileTap={{ scale: 0.98 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      >
        <span className="pcard-frame">
          <span className="pcard-glow" />
          <span className="pcard-agentname" aria-hidden="true">{ag.n}</span>
          <motion.span className="pcard-glare" style={{ left: glareX }} aria-hidden="true" />
          <Corners />
        </span>

        {idle && canIdle
          ? <motion.video {...artProps} src={idle} poster={asset.idlePoster(ag.n)} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
          : warp ? <motion.span {...artProps} className="pcard-art is-idle is-warp"><Idle agent={ag.n} src={asset.pose(ag.n)} /></motion.span>
          : <motion.img {...artProps} src={idle ? asset.idlePoster(ag.n) : asset.pose(ag.n)} alt="" />}

        <span className="pcard-top">
          <span className="pcard-slot">0{index + 1}</span>
          <span className="pcard-role">
            <img src={asset.role(ag.r)} alt="" />
            {ag.n} · {ROLES_PT[ag.r] || ag.r}
          </span>
        </span>
        {mood && <Mood kind={mood} n={p.streak.n} />}

        <span className="pcard-info">
          <span className="pcard-tags">
            {p.hot && <span>em alta: {p.hot.w}V {p.hot.l}D</span>}
            {mood && <span className={mood}>{p.streak.n} {mood === 'hot' ? 'vitórias' : 'derrotas'} seguidas</span>}
            {away >= 5 && <span>ausente há {away} dias</span>}
          </span>
          <span className="pcard-rank">
            <RankIcon rank={p.rank} className="rank-ico" />
            <span>
              <span className="pcard-rank-name">{rankPT(p.rank)}</span>
              {d.rated
                ? d.mmr && <span className={'pcard-mmr' + (mmrUp ? ' up' : mmrDown ? ' down' : '')}>MMR ≈ {d.mmr.rankPT}{mmrUp ? ' ▲' : mmrDown ? ' ▼' : ''}</span>
                : <span className="pcard-mmr">{need ? `${need === 1 ? 'falta 1 partida' : `faltam ${need} partidas`}` : 'em colocação'}{p.lastRank ? ` · antes, ${rankPT(p.lastRank)}` : ''}</span>}
              {d.prog && <>
                <span className="rr-bar" aria-hidden="true">
                  <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: d.prog.rr / 100 }} transition={{ delay: 1 + index * 0.13, duration: 1.2, ease: EASE }} />
                </span>
                <span className="pcard-rr">{d.prog.rr}/100 RR · faltam {d.prog.left}</span>
              </>}
            </span>
          </span>
          <span className="pcard-nick">{p.nick}</span>
          <span className="pcard-name">{p.name} <span>#{p.tag}</span>{p.novo && <em className="pcard-novo">{actLabel(p.novo.act)}: {p.novo.w}V {p.novo.l}D</em>}</span>
          <span className="pcard-stats">
            <span><b><CountUp value={d.kd} decimals={2} delay={0.9 + index * 0.13} /></b><small>K/D</small></span>
            <span><b><CountUp value={d.win} decimals={0} suffix="%" delay={0.9 + index * 0.13} /></b><small>Vitórias</small></span>
            {d.imp != null
              ? <span title="De quantos % dos outros 9 jogadores da partida ele fica na frente, em média"><b><CountUp value={d.imp} suffix="%" delay={0.9 + index * 0.13} /></b><small>Impacto</small></span>
              : <span><b><CountUp value={d.acs} delay={0.9 + index * 0.13} /></b><small>ACS</small></span>}
          </span>
          <span className="pcard-cta">{locked ? 'Selecionado' : 'Selecionar'}<i aria-hidden="true">→</i></span>
        </span>
      </motion.button>
    </motion.div>
  );
}

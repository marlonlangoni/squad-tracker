import { motion, AnimatePresence } from 'motion/react';
import { useMemo, useState } from 'react';
import { asset, rankPT, rated, actNote, actLabel, ROLES_PT, METRICS, fmt, rName, go, slug } from './data.js';
import { DEFAULT_FILTER, TRIO, isDefault, select } from './matches.js';
import { CountUp, PctBar, Corners, RankIcon } from './ui.jsx';
import { Empty, FilterBar, nickOf, tone } from './parts.jsx';
import EloCurve from './EloCurve.jsx';
import { lastPromotion, replayPromo } from './Promo.jsx';

const EASE = [0.16, 1, 0.3, 1];

function Reveal({ as = 'section', className = '', children, delay = 0, ...rest }) {
  const C = motion[as];
  return (
    <C className={'panel ' + className}
      initial={{ opacity: 0, y: 32 }} whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.8, delay, ease: EASE }} {...rest}>
      {children}
    </C>
  );
}

function PanelHead({ title, hint }) {
  return <header className="panel-h"><h2>{title}</h2>{hint && <span>{hint}</span>}</header>;
}

/* ---------------- topo ---------------- */
function Hero({ p, squad, period }) {
  const d = p.d, note = actNote(p, squad);
  return (
    <section className="hero" style={{ '--ac': p.card.c }}>
      <div className="hero-bg" style={{ backgroundImage: `url(${asset.map(p.bestMap.n)})` }} />
      <span className="hero-agentname" aria-hidden="true">{p.card.n}</span>
      <motion.img className="hero-art" src={asset.pose(p.card.n)} alt="" draggable="false"
        initial={{ opacity: 0, x: 60, scale: 1.05 }} animate={{ opacity: 1, x: 0, scale: 1 }} transition={{ duration: 1.1, ease: EASE, delay: 0.15 }} />
      <Corners />

      <div className="hero-info">
        <nav className="switcher" aria-label="Trocar jogador">
          <a href="#/" className="switch-back" aria-label="Voltar para o squad">←</a>
          {squad.players.map(o => (
            <a key={o.id} href={`#/perfil/${o.id}`} className={'switch' + (o.id === p.id ? ' on' : '')} style={{ '--pc': o.color }} aria-current={o.id === p.id ? 'page' : undefined} aria-label={o.nick}>
              <img src={asset.portrait(o.card.n)} alt="" />
              <span>{o.nick}</span>
            </a>
          ))}
        </nav>

        <motion.p className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
          <span className="eyebrow-line" /> <span><span className="hide-sm">Perfil do jogador · </span>{p.read?.role || 'Competitivo'}</span>
        </motion.p>
        <h1 className="hero-nick">
          <span className="title-line"><motion.span initial={{ y: '110%' }} animate={{ y: 0 }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }}>{p.nick}</motion.span></span>
        </h1>
        <p className="hero-sub">{p.name} <b>#{p.tag}</b> · nível {p.level} · {p.playtime} h jogadas {period}</p>
        {note && <p className="act-note">{note}</p>}

        <div className="hero-record">
          <div><b className="w"><CountUp value={d.wins} /></b><small>Vitórias</small></div>
          <div><b className="l"><CountUp value={d.losses} /></b><small>Derrotas</small></div>
          {d.ties ? <div><b className="t"><CountUp value={d.ties} /></b><small>Empates</small></div> : null}
          {d.imp != null ? <div data-tip={METRICS.imp.g}><b><CountUp value={d.imp} suffix="%" /></b><small>Impacto</small></div> : <div><b><CountUp value={d.acs} /></b><small>ACS</small></div>}
        </div>

        <div className="hero-agents">
          {p.hot && <AgentLine lab={`Em alta, últimos ${p.hot.days} dias`} n={p.hot.n} sub={`${p.hot.w}V ${p.hot.l}D · ACS ${fmt(p.hot.acs)}`} tip="Agente que mais rendeu nos últimos dias em que jogou: metade vitórias, metade desempenho contra a sala. É ele que aparece no card." on />}
          <AgentLine lab={`Mais jogado ${period}`} n={p.main.n} sub={`${p.main.m} partidas · ${fmt(p.main.wr)}% de vitórias`} />
          {p.form?.best5 && <AgentLine lab="Melhor nas últimas 5" n={p.form.best5.n} sub={`${p.form.best5.w}V ${p.form.best5.l}D · ACS ${fmt(p.form.best5.acs)}`} tip="Maior ACS médio nas últimas 5 partidas ranqueadas" />}
        </div>
      </div>
    </section>
  );
}

const AgentLine = ({ lab, n, sub, tip, on }) => (
  <div className={'hero-ag' + (on ? ' on' : '')} data-tip={tip}>
    <img src={asset.portrait(n)} alt="" />
    <span><small>{lab}</small><b>{n}</b><em>{sub}</em></span>
  </div>
);

/* ---------------- visão geral ---------------- */
function Ring({ value, color }) {
  const r = 52, c = 2 * Math.PI * r;
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="ring-track" />
        <motion.circle cx="60" cy="60" r={r} className="ring-val" stroke={color}
          strokeDasharray={c} initial={{ strokeDashoffset: c }} whileInView={{ strokeDashoffset: c * (1 - value / 100) }}
          viewport={{ once: true }} transition={{ duration: 1.6, ease: EASE, delay: 0.2 }} />
      </svg>
      <span><b><CountUp value={value} decimals={1} suffix="%" /></b><small>Vitórias</small></span>
    </div>
  );
}

// Setinha de comparação: só aparece quando o número muda do jeito que está escrito na tela.
const Versus = ({ now, was, d }) => (fmt(now, d) === fmt(was, d) ? null : now > was ? <i className="w" aria-label="acima">▲</i> : <i className="l" aria-label="abaixo">▼</i>);

const TILES = ['kd', 'adr', 'dd', 'hs', 'kast', 'acs', 'rwin', 'esr'];
// Curva de elo no período do filtro. Com uma formação escolhida, as partidas dela ficam em destaque.
function useCurve(squad, filter, id) {
  return useMemo(() => {
    const now = curveOf(squad, filter, id);
    // Começo de ato, ainda sem RR: mostra a do que acabou.
    return now || (filter.period !== 'ato' || !squad.prevAct ? null : (o => o && { ...o, act: squad.prevAct })(curveOf(squad, { ...filter, period: 'prev' }, id)));
  }, [squad, filter, id]);
}
function curveOf(squad, filter, id) {
  if (!squad.matches) return null;
  const rated = m => m.p[id].de != null, mine = select(squad.matches, filter, squad.ctx, id).filter(rated), all = filter.form === 'all';
  if (!mine.length) return null;
  const since = mine[mine.length - 1].at;
  const list = all ? mine : select(squad.matches, filter.period === 'u20' ? { period: 'tudo', form: 'all' } : { ...filter, form: 'all' }, squad.ctx, id).filter(m => rated(m) && (filter.period !== 'u20' || m.at >= since));
  return list.length > 2 ? { list, only: all ? null : new Set(mine.map(m => m.id)) } : null;
}

function Overview({ p, squad, filter, period, mates }) {
  const d = p.d, total = d.wins + d.losses + d.ties, curve = useCurve(squad, filter, p.id);
  // Com filtro, cada número mostra ao lado quanto ele faz no ato inteiro.
  const act = isDefault(filter) ? null : squad.players.find(x => x.id === p.id)?.d;
  return (
    <Reveal className="span-8 overview">
      <PanelHead title="Visão geral competitiva" hint={`${d.matches} partidas · ${d.rounds} rounds${d.acsP != null ? ' · barras: à frente de quantos % da sala' : ''}`} />
      <div className="ov-top">
        <Ring value={d.win} color={p.color} />
        <div className="ov-wl">
          <div className="wl-bar" aria-label={`${d.wins} vitórias, ${d.losses} derrotas`}>
            <motion.span className="w" initial={{ width: 0 }} whileInView={{ width: `${(d.wins / total) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
            <motion.span className="t" initial={{ width: 0 }} whileInView={{ width: `${(d.ties / total) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
            <motion.span className="l" initial={{ width: 0 }} whileInView={{ width: `${(d.losses / total) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
          </div>
          <div className="ov-mini">
            <span><b><CountUp value={d.kills} /></b><small>Abates</small></span>
            <span><b><CountUp value={d.deaths} /></b><small>Mortes</small></span>
            <span><b><CountUp value={d.assists} /></b><small>Assistências</small></span>
            <span><b><CountUp value={d.mostKills} /></b><small>Mais abates num jogo</small></span>
            <span><b><CountUp value={d.aces} /></b><small>Aces</small></span>
            <span><b><CountUp value={d.mvps} /></b><small>MVPs</small></span>
          </div>
        </div>
      </div>
      <motion.div className="tiles" initial="h" whileInView="s" viewport={{ once: true, amount: 0.2 }}
        variants={{ s: { transition: { staggerChildren: 0.06 } } }}>
        {TILES.map(k => {
          const m = METRICS[k], pc = m.pk ? d[m.pk] : null;
          return (
            <motion.div key={k} className="tile" data-tip={m.g} variants={{ h: { opacity: 0, y: 14 }, s: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } } }}>
              <small>{m.l}</small>
              <b><CountUp value={d[k]} decimals={m.d} suffix={m.u || ''} /></b>
              {pc != null && <PctBar value={pc} color="var(--pc)" />}
              {act?.[k] != null ? <em>{filter.period === 'prev' ? 'ato atual' : 'no ato'} {fmt(act[k], m.d)}{m.u || ''} <Versus now={d[k]} was={act[k]} d={m.d} /></em>
                : pc != null ? <em>à frente de {Math.round(pc)}%</em> : <em>{m.g.split('(')[0]}</em>}
            </motion.div>
          );
        })}
      </motion.div>
      {curve && <div className="ov-curve"><h3 className="mini-h">Elo partida a partida <span className="muted">· {filter.period === 'ato' ? actLabel(curve.act || squad.act) : period}{curve.only ? `, com destaque para as partidas ${mates}` : ''}</span></h3><EloCurve matches={curve.list} ids={[p.id]} only={curve.only} height={250} /></div>}
    </Reveal>
  );
}

/* ---------------- MMR ---------------- */
function Placement({ p }) {
  const need = p.need;
  return (
    <Reveal className="span-4 mmr" delay={0.1}>
      <PanelHead title="Elo" hint={actLabel(p.act)} />
      <div className="mmr-top">
        <RankIcon rank={null} width="76" height="76" />
        <div>
          <small>Elo do ato</small>
          <b>Em colocação</b>
          <span className="verdict">{need ? (need === 1 ? 'Falta 1 partida para sair o elo' : `Faltam ${need} partidas para sair o elo`) : 'O elo sai depois das partidas de colocação'}</span>
        </div>
      </div>
      <ul className="mmr-facts">
        {rated(p.lastRank) && <li><span>Terminou o ato anterior em</span><b>{rankPT(p.lastRank)}</b></li>}
        <li><span>Pico</span><b>{rankPT(p.peak)}</b><em>{actLabel(p.peakAct)}</em></li>
      </ul>
      <p className="note">A estimativa de MMR volta quando o elo novo sair e houver partidas com RR.</p>
    </Reveal>
  );
}

function MMR({ p, squad }) {
  const d = p.d, m = d.mmr, up = lastPromotion(squad.matches, p.id);
  if (!d.rated || !m) return <Placement p={p} />;
  const lo = Math.max(0, Math.floor(Math.min(m.base, m.est)) - 2), hi = Math.min(24, Math.max(lo + 6, Math.ceil(Math.max(m.base, m.est)) + 2));
  const steps = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const pos = x => `${((x - lo) / (hi - lo + 1)) * 100}%`;
  const verdict = m.src === 'rr'
    ? (m.verdict === 'acima' ? 'MMR acima do elo: ganha mais RR do que perde' : m.verdict === 'abaixo' ? 'MMR abaixo do elo: perde mais RR do que ganha' : 'MMR perto do elo: ganha e perde parecido')
    : (m.verdict === 'acima' ? 'MMR acima do elo: tendência de subir rápido' : m.verdict === 'abaixo' ? 'MMR abaixo do elo: ganha pouco RR por vitória' : 'MMR perto do elo atual');
  return (
    <Reveal className="span-4 mmr" delay={0.1}>
      <PanelHead title="Elo e MMR" hint="estimativa" />
      <div className="mmr-top">
        <motion.img src={asset.rank(m.rank)} alt="" initial={{ scale: 0.6, opacity: 0, rotate: -12 }} whileInView={{ scale: 1, opacity: 1, rotate: 0 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 180, damping: 14, delay: 0.2 }} />
        <div>
          <small>MMR estimado</small>
          <b>{m.rankPT}</b>
          <span className={'verdict ' + m.verdict}>{verdict}</span>
        </div>
      </div>
      {d.prog && (
        <div className="rr-next">
          <div className="rr-next-h">
            <span>Até {d.prog.nextPT}</span>
            <b>{d.prog.rr}<small>/100 RR</small></b>
          </div>
          {/* o gatilho fica no trilho: o preenchimento começa com largura zero e nunca "entraria" na tela */}
          <motion.span className="rr-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={d.prog.rr} aria-label={`RR em ${rankPT(p.rank)}`}
            initial="h" whileInView="s" viewport={{ once: true }}>
            <motion.i variants={{ h: { scaleX: 0 }, s: { scaleX: d.prog.rr / 100, transition: { duration: 1.4, ease: EASE, delay: 0.3 } } }} />
          </motion.span>
          <p className="rr-next-f">Faltam <b>{d.prog.left} RR</b>{d.prog.left > 0 && (d.prog.wins === 1
            ? <>: uma vitória já deve bastar, pelo RR médio que ganha.</>
            : <>: umas {d.prog.wins} vitórias seguidas, pelo RR médio que ganha.</>)}</p>
        </div>
      )}
      <div className="ladder" aria-hidden="true">
        {steps.map(i => (
          <span key={i} className={'step' + (i === m.base ? ' cur' : '')} style={{ left: pos(i) , width: `${100 / (hi - lo + 1)}%` }}>
            {(i % 3 === 0 || i === m.base) && <img src={asset.rank(rName(i))} alt="" />}
          </span>
        ))}
        <span className="ladder-track" />
        <motion.span className="ladder-dot" initial={{ left: pos(m.base + 0.5) }} whileInView={{ left: pos(m.est) }} viewport={{ once: true }} transition={{ duration: 1.6, ease: EASE, delay: 0.4 }} />
      </div>
      <ul className="mmr-facts">
        <li><span>Elo atual</span><b>{rankPT(p.rank)}</b></li>
        <li><span>Pico</span><b>{rankPT(p.peak)}</b><em>{actLabel(p.peakAct)}</em></li>
        {m.src === 'rr' && <>
          <li><span>RR por vitória</span><b className="w">+{fmt(m.rrW, 1)}</b></li>
          <li><span>RR por derrota</span><b className="l">−{fmt(m.rrL, 1)}</b></li>
          <li data-tip="Com esse ganho e essa perda de RR, é a porcentagem de vitórias que deixa o elo parado."><span>Vitórias para manter o elo</span><b>{fmt(m.keep, 0)}%</b></li>
        </>}
        <li><span>Posição estimada</span><b>{m.pos} de {m.rankPT.replace(/ \d$/, '')}</b></li>
      </ul>
      {up && <button type="button" className="btn-ghost mmr-replay" onClick={() => replayPromo(up)}>Rever a subida para {rankPT(up.to)}</button>}
      <p className="note">{m.src === 'rr'
        ? `Estimativa feita com o RR ganho e perdido em ${m.n} partidas do ato. A Riot não mostra o MMR; quem ganha mais RR do que perde tem MMR acima do elo. Até Diamante o desempenho na partida também mexe no RR.`
        : 'Estimativa feita com vitórias, desempenho em duelo e o histórico de elo. Ainda não há partidas com RR suficientes no ato.'}</p>
    </Reveal>
  );
}

/* ---------------- fortes e fracos ---------------- */
function SW({ p }) {
  const col = (list, kind) => (
    <motion.ul className={'sw-list ' + kind} initial="h" whileInView="s" viewport={{ once: true }} variants={{ s: { transition: { staggerChildren: 0.08 } } }}>
      {list.map(it => (
        <motion.li key={it.k} variants={{ h: { opacity: 0, x: kind === 'good' ? -16 : 16 }, s: { opacity: 1, x: 0, transition: { duration: 0.6, ease: EASE } } }}>
          <span className="sw-ico" aria-hidden="true">{kind === 'good' ? '▲' : '▼'}</span>
          <span><b>{it.label}</b> <em>{it.val}</em><small>{it.why}</small></span>
        </motion.li>
      ))}
    </motion.ul>
  );
  return (
    <Reveal className="span-7 sw">
      <PanelHead title="Pontos fortes e onde melhorar" hint="comparado à sala e ao squad" />
      <div className="sw-cols">
        <div><h3 className="good">Pontos fortes</h3>{col(p.sw.strengths, 'good')}</div>
        <div><h3 className="bad">Onde melhorar</h3>{col(p.sw.weaknesses, 'bad')}</div>
      </div>
      {p.read && <p className="sw-read"><b>{p.read.role}.</b> {p.read.text}</p>}
    </Reveal>
  );
}

/* ---------------- duelos ---------------- */
function Duel({ p }) {
  const d = p.d;
  const maxKD = Math.max(d.atkKD, d.defKD, 1.4);
  const side = (lab, kd, win, cls) => (
    <div className={'side ' + cls}>
      <span className="side-lab">{lab}</span>
      <span className="side-bar"><motion.span initial={{ width: 0 }} whileInView={{ width: `${(kd / maxKD) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE }} /></span>
      <b>{fmt(kd, 2)}</b>
      <small>{fmt(win, 0)}% rounds</small>
    </div>
  );
  const fbShare = (d.fb / (d.fb + d.fd)) * 100;
  return (
    <Reveal className="span-5 duel" delay={0.1}>
      <PanelHead title="Duelos" hint="ataque, defesa, entrada e clutch" />
      <h3 className="mini-h">K/D por lado</h3>
      {side('Ataque', d.atkKD, d.atkWin, 'atk')}
      {side('Defesa', d.defKD, d.defWin, 'def')}

      <h3 className="mini-h">Duelo de entrada <span className="muted">· quem abre o round</span></h3>
      <div className="entry">
        <div className="entry-bar">
          <motion.span className="fb" initial={{ width: '50%' }} whileInView={{ width: `${fbShare}%` }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }} />
        </div>
        <div className="entry-legend">
          <span><b className="w">{d.fb}</b> First Bloods</span>
          <span className="muted">{fmt(d.esr, 0)}% de sucesso</span>
          <span><b className="l">{d.fd}</b> First Deaths</span>
        </div>
      </div>

      <h3 className="mini-h">Clutches <span className="muted">· {d.clutchesWon} vencidos de {d.clutchesWon + d.clutchesLost}</span></h3>
      <div className="clutches">
        {d.clutchBy.map(c => {
          const t = c.w + c.l, pct = t ? (c.w / t) * 100 : 0;
          return (
            <div key={c.n} className="clutch" title={`1v${c.n}: ${c.w} de ${t}`}>
              <span className="clutch-col"><motion.span initial={{ height: 0 }} whileInView={{ height: `${Math.max(pct, t ? 4 : 0)}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: EASE, delay: c.n * 0.06 }} /></span>
              <b>{t ? fmt(pct, 0) + '%' : '—'}</b>
              <small>1v{c.n}</small>
            </div>
          );
        })}
      </div>
    </Reveal>
  );
}

/* ---------------- agentes ---------------- */
function Agents({ p }) {
  return (
    <Reveal className="span-12 agents">
      <PanelHead title="Agentes" hint={`${p.agentCount || p.agents.length} jogados`} />
      <motion.div className="agent-row" initial="h" whileInView="s" viewport={{ once: true, amount: 0.2 }} variants={{ s: { transition: { staggerChildren: 0.07 } } }}>
        {p.agents.map((a, i) => (
          <motion.article key={a.n} className={'agent' + (i === 0 ? ' main' : '')} style={{ '--ac': a.c }}
            variants={{ h: { opacity: 0, y: 24 }, s: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } } }}
            whileHover={{ y: -6 }}>
            <img className="agent-portrait" src={asset.portrait(a.n)} alt="" loading="lazy" />
            <div className="agent-body">
              <span className="agent-role"><img src={asset.role(a.r)} alt="" />{ROLES_PT[a.r] || a.r}</span>
              <b className="agent-name">{a.n}</b>
              <dl>
                <div><dt>Partidas</dt><dd>{a.m}</dd></div>
                <div><dt>Vitórias</dt><dd className={tone(a.wr)}>{fmt(a.wr, 0)}%</dd></div>
                <div><dt>K/D</dt><dd>{fmt(a.kd, 2)}</dd></div>
                <div><dt>ACS</dt><dd>{fmt(a.acs, 0)}</dd></div>
              </dl>
            </div>
            {i === 0 && <span className="agent-badge">Principal</span>}
          </motion.article>
        ))}
      </motion.div>
    </Reveal>
  );
}

/* ---------------- mapas ---------------- */
function Maps({ p }) {
  const maps = [...p.maps].sort((a, b) => b.w + b.l - (a.w + a.l));
  return (
    <Reveal className="span-7 maps">
      <PanelHead title="Mapas" hint="toque para ver onde ele morre em cada um" />
      <div className="map-grid">
        {maps.map((m, i) => (
          <motion.a key={m.n} href={`#/mapas/${slug(m.n)}`} className="map" initial={{ opacity: 0, scale: 0.96 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ duration: 0.6, ease: EASE, delay: i * 0.05 }}>
            <span className="map-img" style={{ backgroundImage: `url(${asset.mapThumb(m.n)})` }} />
            <span className="map-body">
              <b>{m.n}</b>
              <span className={'map-wr ' + tone(m.wr)}>{fmt(m.wr, 0)}%</span>
              <small>{m.w}V · {m.l}D</small>
              <span className="map-bar"><motion.span initial={{ width: 0 }} whileInView={{ width: `${m.wr}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: EASE, delay: 0.2 + i * 0.05 }} /></span>
            </span>
          </motion.a>
        ))}
      </div>
    </Reveal>
  );
}

/* ---------------- armas ---------------- */
function Weapons({ p }) {
  const [top, ...rest] = p.weapons || [];
  const d = p.d;
  if (!top) return null;
  return (
    <Reveal className="span-5 weapons" delay={0.1}>
      <PanelHead title="Armas e mira" />
      <div className="wpn-top">
        <motion.img src={asset.weapon(top.n)} alt="" initial={{ x: 40, opacity: 0 }} whileInView={{ x: 0, opacity: 1 }} viewport={{ once: true }} transition={{ duration: 0.9, ease: EASE }} />
        <div><small>Arma principal</small><b>{top.n}</b><span className="muted">{top.k} abates{top.h != null ? ` · ${top.h}% na cabeça` : ''}</span></div>
      </div>
      <ul className="wpn-list">
        {rest.map(w => (
          <li key={w.n}><img src={asset.weapon(w.n)} alt="" /><b>{w.n}</b><span className="muted">{w.k} abates</span>{w.h != null && <span>{w.h}% cabeça</span>}</li>
        ))}
      </ul>
      <h3 className="mini-h">Onde os tiros pegam <span className="muted">· todas as armas</span></h3>
      <div className="hits">
        {[['Cabeça', d.head, 'head'], ['Corpo', d.body, 'body'], ['Pernas', d.leg, 'leg']].map(([l, v, c]) => (
          <motion.span key={c} className={'hit ' + c} initial={{ flexGrow: 0.0001 }} whileInView={{ flexGrow: v }} viewport={{ once: true }} transition={{ duration: 1.2, ease: EASE }}>
            <b>{fmt(v, 0)}%</b><small>{l}</small>
          </motion.span>
        ))}
      </div>
    </Reveal>
  );
}

/* ---------------- partidas ---------------- */
function Spark({ values, color }) {
  if (values.length < 2) return null;
  const w = 600, h = 80, min = Math.min(...values) - 20, max = Math.max(...values) + 20;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / (max - min)) * h]);
  const dPath = pts.map((pt, i) => (i ? 'L' : 'M') + pt[0].toFixed(1) + ' ' + pt[1].toFixed(1)).join(' ');
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <motion.path d={dPath + ` L ${w} ${h} L 0 ${h} Z`} fill={color} initial={{ opacity: 0 }} whileInView={{ opacity: 0.12 }} viewport={{ once: true }} transition={{ duration: 1, delay: 0.8 }} />
      <motion.path d={dPath} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round"
        initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease: EASE }} />
    </svg>
  );
}

function Matches({ p }) {
  const rows = (p.recent || []).map(r => ({ map: r[0], us: r[1], them: r[2], place: r[3], k: r[4], dd: r[5], a: r[6], ddd: r[7], hs: r[8], acs: r[9], rr: r[10] ?? null, agent: r[11] || null, id: r[13] || null }))
    .map(r => ({ ...r, res: r.us > r.them ? 'w' : r.us < r.them ? 'l' : 't' }));
  const wins = rows.filter(r => r.res === 'w').length, [all, setAll] = useState(false);
  const avg = rows.reduce((a, r) => a + r.acs, 0) / (rows.length || 1);
  const hasRR = rows.some(r => r.rr != null);
  const net = rows.reduce((a, r) => a + (r.rr || 0), 0);
  const sign = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
  return (
    <Reveal className={'span-12 matches' + (hasRR ? ' has-rr' : '')}>
      <PanelHead title="Últimas partidas" hint={`${wins} vitórias em ${rows.length}${hasRR ? ` · saldo ${sign(net)} RR` : ''} · ACS médio ${fmt(avg, 0)} (no ato: ${fmt(p.d.acs, 0)})`} />
      <Spark values={[...rows].reverse().map(r => r.acs)} color={p.color} />
      <div className="match-list">
        {rows.slice(0, all ? rows.length : 10).map((r, i) => (
          <motion.a key={i} href={r.id ? `#/partida/${r.id}` : undefined} className={'match ' + r.res} initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5, ease: EASE, delay: (i % 6) * 0.04 }}>
            <span className="match-map" style={{ backgroundImage: `url(${asset.mapThumb(r.map)})` }}>{r.agent && <img className="match-agent" src={asset.portrait(r.agent)} alt={r.agent} title={r.agent} loading="lazy" />}<b>{r.map}</b></span>
            <span className="match-score"><b>{r.us}</b><i>:</i><b>{r.them}</b></span>
            <span className={'match-place' + (r.place === 'MVP' ? ' mvp' : '')}>{r.place === 'MVP' ? 'MVP' : r.place.replace('th', 'º').replace('nd', 'º').replace('rd', 'º').replace('st', 'º')}</span>
            <span className="match-kda"><small>K / D / A</small><b>{r.k} / {r.dd} / {r.a}</b></span>
            <span className={'match-stat' + (hasRR ? ' hide-sm' : '')}><small>DDΔ</small><b className={r.ddd >= 0 ? 'w' : 'l'}>{r.ddd > 0 ? '+' : ''}{r.ddd}</b></span>
            <span className="match-stat hide-sm"><small>HS%</small><b>{r.hs}%</b></span>
            <span className="match-stat"><small>ACS</small><b>{r.acs}</b></span>
            {hasRR && <span className="match-stat match-rr"><small>RR</small><b className={r.rr > 0 ? 'w' : r.rr < 0 ? 'l' : ''}>{r.rr == null ? '—' : sign(r.rr)}</b></span>}
          </motion.a>
        ))}
      </div>
      {rows.length > 10 && <button type="button" className="btn-ghost match-more" onClick={() => setAll(v => !v)}>{all ? 'Mostrar menos' : `Mostrar mais ${rows.length - 10}`}</button>}
    </Reveal>
  );
}

const WHEN = { ato: 'no ato', prev: 'no ato passado', 7: 'em 7 dias', 30: 'em 30 dias', u20: 'nas últimas 20' };
const SECTIONS = [['overview', 'Resumo'], ['mmr', 'Elo'], ['sw', 'Fortes e duelos'], ['agents', 'Agentes'], ['maps', 'Mapas e armas'], ['matches', 'Partidas']];
// squad e p seguem o filtro escolhido; all é o squad sem filtro (usado quando o recorte não tem partidas dele).
export default function Profile({ squad, all, p: shown, id, filter, onFilter }) {
  const p = shown || all.players.find(x => x.id === id), period = WHEN[filter.period] || 'no ato', mates = filter.form === 'solo' ? 'sem o squad' : filter.form === TRIO ? 'com os três juntos' : `com ${filter.form.split('+').filter(x => x !== id).map(nickOf).join('')}`, now = all.players.find(x => x.id === id) || p;
  const jump = k => document.querySelector('.profile .' + k)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <motion.main className="profile" style={{ '--pc': p.color }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
      <AnimatePresence mode="wait">
        <motion.div key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
          <Hero p={p} squad={all} period={period} />
          <FilterBar squad={squad} filter={filter} onChange={onFilter} id={id} note={shown ? `${p.d.matches} ${p.d.matches === 1 ? 'partida' : 'partidas'}` : ''} />
          {!shown ? <Empty onClear={() => onFilter(DEFAULT_FILTER)}>{p.nick} não tem partidas {filter.form === 'all' ? '' : `${filter.form === 'solo' || filter.form === TRIO ? '' : 'em duo '}${mates} `}{period}.</Empty> : <>
            <nav className="p-jump" aria-label="Partes do perfil">{SECTIONS.map(([k, t]) => <button key={k} type="button" onClick={() => jump(k)}>{t}</button>)}</nav>
            <div className="grid">
              <Overview p={p} squad={all} filter={filter} period={period} mates={mates} />
              <MMR p={now} squad={all} />
              <SW p={p} />
              <Duel p={p} />
              <Agents p={p} />
              <Maps p={p} />
              <Weapons p={p} />
              <Matches p={p} />
            </div>
          </>}
          <div className="profile-foot">
            <button className="btn-ghost" onClick={() => go('#/')}>← Voltar para o squad</button>
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.main>
  );
}

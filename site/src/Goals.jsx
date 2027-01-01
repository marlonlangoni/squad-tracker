// Metas da semana e conquistas (as contas estão em goals.js e feats.js).
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { fmt } from './data.js';
import { IDS } from './matches.js';
import { GOALS, MIN_WEEK, goalBar, showGoal, weeks } from './goals.js';
import { ROMAN, feats, feed } from './feats.js';
import { EASE, Reveal, PanelHead, Seg, colorOf, dayMonth, formName, nickOf, plural } from './parts.jsx';

const day = t => dayMonth(new Date(t).toISOString());

function Goal({ g, color }) {
  const m = GOALS[g.k], bar = goalBar(g), left = MIN_WEEK - g.n;
  const state = g.hit ? 'won' : g.ok ? 'almost' : g.n ? 'open' : 'none';
  return (
    <li className={'wg ' + state} style={{ '--pc': color }}>
      <span className="wg-t" data-tip={m.tip}>{g.hit && <i aria-label="Meta batida">✓</i>}{m.t(showGoal(g, g.to))}</span>
      <span className="wg-bar" aria-hidden="true">
        <motion.span initial={{ scaleX: 0 }} whileInView={{ scaleX: bar.now ?? 0 }} viewport={{ once: true }} transition={{ duration: 1.1, ease: EASE, delay: 0.15 }} />
        <em style={{ left: `${bar.base * 100}%` }} /><b style={{ left: `${bar.to * 100}%` }} />
      </span>
      <span className="wg-n"><span>agora <b>{showGoal(g, g.now)}</b></span><span>{g.ok && left > 0 ? `faltam ${plural(left, 'partida', 'partidas')} para valer` : `normal dele: ${showGoal(g, g.base)}`.replace('dele', g.ids ? 'de vocês' : 'dele')}</span></span>
    </li>
  );
}

export function Goals({ squad, me }) {
  const all = useMemo(() => weeks(squad.matches), [squad]), cur = all[all.length - 1];
  if (!cur?.now || !Object.keys(cur.p).length) return null;
  const order = IDS.filter(id => cur.p[id]).sort((a, b) => (b === me) - (a === me)), left = Math.ceil((cur.end - Date.now()) / 864e5), past = all.slice(0, -1).filter(w => Object.keys(w.p).length).slice(-6).reverse();
  return (
    <Reveal className="wgs">
      <PanelHead title="Metas da semana" hint={`${day(cur.start)} a ${day(cur.end - 864e5)} · ${left <= 1 ? 'último dia' : `faltam ${left} dias`}`} />
      <div className="wgs-grid">
        {order.map(id => {
          const gs = cur.p[id], hit = gs.filter(g => g.hit).length, n = gs[0]?.n || 0;
          return (
            <article key={id} className={n ? '' : 'away'} style={{ '--pc': colorOf(id) }}>
              <header><b>{nickOf(id)}</b><span>{n ? `${hit} de ${gs.length} · ${plural(n, 'partida', 'partidas')}` : 'ainda não jogou nesta semana'}</span></header>
              <ul>{gs.map(g => <Goal key={g.k} g={g} color={colorOf(id)} />)}</ul>
            </article>
          );
        })}
        {cur.duo && (
          <article className="duo" style={{ '--pc': 'var(--text)' }}>
            <header><b>{formName(cur.duo.form)}</b><span>meta juntos</span></header>
            <ul>{cur.duo.goals.map(g => <Goal key={g.k} g={{ ...g, ids: true }} color="#f4c550" />)}</ul>
          </article>
        )}
        {past.length > 0 && (
          <div className="wgs-past">
            <h3 className="mini-h">Semanas anteriores</h3>
            <table>
              <thead><tr><th scope="col">Semana</th>{IDS.map(id => <th key={id} scope="col" style={{ color: colorOf(id) }}>{nickOf(id).split(' ')[0]}</th>)}<th scope="col">Juntos</th></tr></thead>
              <tbody>{past.map(w => <tr key={w.start}><th scope="row">{day(w.start)}</th>{[...IDS.map(id => w.p[id]), w.duo?.goals].map((gs, i) => <td key={i}>{gs?.length ? gs.map(g => <i key={g.k} className={g.hit ? 'won' : g.n < MIN_WEEK ? 'none' : 'miss'} data-tip={`${GOALS[g.k].t(showGoal(g, g.to))}: ${g.n ? showGoal(g, g.now) : 'não jogou'}`} />) : <span className="muted">—</span>}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
        <div className="wgs-how">
          <h3 className="mini-h">Como funciona</h3>
          <p>As metas mudam sozinhas toda segunda. O alvo é um número que cada um já alcançou em 4 de cada 10 sequências de 8 partidas, então dá para chegar.</p>
          <p>Vale a partir de {MIN_WEEK} partidas na semana. Meta batida dá lugar à próxima; a que não saiu continua.</p>
        </div>
      </div>
    </Reveal>
  );
}

const TAB = { squad: 'Juntos' };
export function Feats({ squad, me }) {
  const F = useMemo(() => feats(squad.matches), [squad]), [who, setWho] = useState(me || 'l4');
  const list = [...F[who]].sort((a, b) => b.level - a.level || b.p - a.p), last = useMemo(() => feed(F).slice(0, 6), [F]);
  const sum = F[who].reduce((t, f) => t + f.level, 0), max = F[who].reduce((t, f) => t + f.lv.length, 0), name = id => TAB[id] || nickOf(id);
  return (
    <Reveal className="feats">
      <PanelHead title="Conquistas" hint={`desde ${dayMonth(squad.matches[squad.matches.length - 1].at)}, quando o app começou a guardar as partidas`} />
      <ol className="feat-feed" aria-label="Últimas conquistas">
        {last.map((x, i) => <li key={i} style={{ '--pc': x.who === 'squad' ? 'var(--text)' : colorOf(x.who) }}><a href={x.night ? `#/noites/${x.id}` : `#/partida/${x.id}`}><small>{dayMonth(x.at)}</small><b>{name(x.who)}</b><span>{x.f.t} {ROMAN[x.level]}</span></a></li>)}
      </ol>
      <div className="feat-top"><Seg label="De quem" value={who} options={[...IDS.map(id => [id, nickOf(id)]), ['squad', 'Juntos']]} onChange={setWho} /><span className="muted">{sum} de {max} níveis</span></div>
      <div className="feat-grid" key={who}>
        {list.map((f, i) => {
          const hit = f.on[f.on.length - 1];
          return (
            <motion.article key={f.k} className={'feat lv' + f.level} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE, delay: Math.min(i, 12) * 0.025 }}>
              <span className={'medal' + (f.ico.length > 2 ? ' long' : '')} aria-hidden="true"><b>{f.ico}</b></span>
              <div>
                <b className="feat-t">{f.t} {f.level > 0 && <em>{ROMAN[f.level]}</em>}</b>
                <p>{f.d}</p>
                <span className="feat-bar" aria-hidden="true"><i style={{ transform: `scaleX(${f.p})` }} /></span>
                <small>{f.next ? <>{fmt(f.n)} de {fmt(f.next)} para o nível {ROMAN[f.level + 1]}</> : <>{fmt(f.n)}, nível máximo</>}{hit && <> · <a href={hit.night ? `#/noites/${hit.id}` : `#/partida/${hit.id}`}>{dayMonth(hit.at)}</a></>}</small>
              </div>
            </motion.article>
          );
        })}
      </div>
    </Reveal>
  );
}


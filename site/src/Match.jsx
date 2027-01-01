// Página de uma partida: linha dos rounds, o que cada um fez em cada um, onde morreu e a sala inteira, sem nomes.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { asset, fmt, rName, rankPT, slug } from './data.js';
import { IDS, loadMapEvents, sessions, together } from './matches.js';
import { div } from './agg.js';
import { acsOf, impactOf, momentsOf, roundsOf } from './moments.js';
import { boxOf } from './heat.js';
import { CountUp, RankIcon } from './ui.jsx';
import { EASE, Face, Page, PanelHead, Reveal, Seg, colorOf, dayMonth, formName, hour, hoursOf, nickOf, nightDay, sign, weekday } from './parts.jsx';

const HOW = { e: ['abates', 'M5 5l14 14M19 5L5 19'], f: ['spike desarmada', 'M6 12l4 4 8-9'], d: ['explosão da spike', 'M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3'], t: ['tempo', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18'] };
const CER = { C: 'Clutch', A: 'Ace', T: 'Round econômico', F: 'Sem perder ninguém', X: 'Na trave', M: 'Ace do time' };
const GRADE = { distinction: 'Distinção', merit: 'Mérito', pass: 'Aprovado' };
const HowIcon = ({ k }) => <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d={(HOW[k] || HOW.e)[1]} /></svg>;

function Rounds({ m, ids, rs, cur, onPick }) {
  const tip = r => `Round ${r.i + 1}: ${r.won ? 'venceram' : 'perderam'} ${r.atk ? 'atacando' : 'defendendo'}, por ${(HOW[r.how] || HOW.e)[0]}${CER[r.c] ? ` · ${CER[r.c]}` : ''} · equipamento médio ${fmt(r.us)} contra ${fmt(r.them)}`;
  let us = 0, them = 0; const score = rs.map(r => { r.won ? us++ : them++; return [us, them]; });
  const cut = i => (i === 12 || i === 24 ? ' cut' : '');
  return (
    <Reveal className="span-12 rl">
      <PanelHead title="Round a round" hint="toque num round para ver só ele no mapa">{cur != null && <button type="button" className="fbar-x" onClick={() => onPick(null)}>ver a partida toda</button>}</PanelHead>
      <div className="rl-wrap">
        <div className="rl-grid" style={{ '--n': rs.length }}>
          <span className="rl-lab">Vocês</span>
          {rs.map(r => <button type="button" key={r.i} className={'rl-c us' + (r.won ? ' on' : '') + cut(r.i) + (cur === r.i ? ' cur' : '')} aria-pressed={cur === r.i} data-tip={tip(r)} aria-label={tip(r)} onClick={() => onPick(cur === r.i ? null : r.i)}>{r.won && <HowIcon k={r.how} />}{r.won && CER[r.c] && <i className="rl-star" />}</button>)}
          <span className="rl-lab">Eles</span>
          {rs.map(r => <button type="button" key={r.i} tabIndex={-1} className={'rl-c them' + (r.won ? '' : ' on') + cut(r.i) + (cur === r.i ? ' cur' : '')} data-tip={tip(r)} aria-label={tip(r)} onClick={() => onPick(cur === r.i ? null : r.i)}>{!r.won && <HowIcon k={r.how} />}</button>)}
          <span className="rl-lab muted">Placar</span>
          {rs.map(r => <span key={r.i} className={'rl-n' + cut(r.i) + (r.atk ? ' atk' : ' def')}>{r.won ? score[r.i][0] : score[r.i][1]}</span>)}
          {ids.map(id => {
            const s = m.p[id]; if (!s.rk) return null;
            return [
              <span key={id} className="rl-lab rl-who" style={{ '--pc': colorOf(id) }}><Face n={s.agent} />{nickOf(id)}</span>,
              ...rs.map(r => {
                const k = +s.rk[r.i] || 0, b = parseInt(s.ro[r.i], 16) || 0, t = [k ? `${k} ${k === 1 ? 'abate' : 'abates'}` : 'sem abates', b & 8 ? 'abriu o round' : '', b & 4 ? 'primeiro a morrer' : b & 1 ? 'morreu' : 'sobreviveu', b & 2 ? 'e foi trocado' : ''].filter(Boolean).join(', ');
                return <span key={id + r.i} className={`rl-k k${Math.min(k, 5)}${b & 1 ? ' dead' : ''}${b & 2 ? ' traded' : ''}${b & 8 ? ' fb' : ''}${cut(r.i)}${cur === r.i ? ' cur' : ''}`} style={{ '--pc': colorOf(id) }} data-tip={`${nickOf(id)}, round ${r.i + 1}: ${t}`}>{k || ''}</span>;
              }),
            ];
          })}
        </div>
      </div>
      <p className="rl-leg"><span><i className="k3" />abates no round</span><span><i className="dead" />morreu</span><span><i className="dead traded" />morreu e foi trocado</span><span><i className="fb" />fez o primeiro abate</span><span><b className="atk">12</b>atacando</span><span><b className="def">12</b>defendendo</span></p>
    </Reveal>
  );
}

function MatchMap({ ev, m, ids, cur }) {
  const [kind, setKind] = useState('both'), [off, setOff] = useState([]);
  const box = useMemo(() => ev && boxOf(ev.path, 28, ev.mini), [ev]), mine = ev?.m[m.id];
  if (!ev) return <Reveal className="span-6"><PanelHead title="No mapa" /><div className="heat-skel" /></Reveal>;
  const show = ids.filter(id => !off.includes(id) && mine[id]), r = e => cur == null || e[0] === cur;
  const deaths = kind === 'k' ? [] : show.flatMap(id => mine[id].d.filter(e => e[2] >= 0 && r(e)).map(e => ({ id, e }))), kills = kind === 'd' ? [] : show.flatMap(id => mine[id].k.filter(e => e[2] >= 0 && r(e)).map(e => ({ id, e })));
  const px = Math.max(box.w, box.h) / 100, sites = {}; for (const c of ev.c) { const k = /^Ponto ([ABC])$/.exec(c[0]); if (k) sites[k[1]] = c; }
  return (
    <Reveal className="span-6">
      <PanelHead title={cur == null ? 'No mapa' : `Round ${cur + 1} no mapa`} hint="● onde estava ao matar · ✕ onde morreu" />
      <div className="heat-ctl">
        <div className="whos" role="group" aria-label="Jogadores">{ids.map(id => <button key={id} type="button" className={off.includes(id) ? '' : 'on'} aria-pressed={!off.includes(id)} style={{ '--pc': colorOf(id) }} onClick={() => setOff(o => (o.includes(id) ? o.filter(x => x !== id) : [...o, id]))}><i />{nickOf(id)}</button>)}</div>
        <Seg label="O que mostrar" value={kind} options={[['both', 'Tudo'], ['d', 'Mortes'], ['k', 'Abates']]} onChange={setKind} />
      </div>
      <svg className="mm" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={`Abates e mortes na ${m.map}`}>
        {ev.mini ? <image href={asset.mini(ev.map)} width="1000" height="1000" className="mm-img" /> : <path d={ev.path} fillRule="evenodd" className="mm-land" strokeWidth={px * 0.35} />}
        {Object.entries(sites).map(([k, c]) => <text key={k} x={c[1]} y={c[2]} className="mm-site" fontSize={px * 8} dy={px * 2.8}>{k}</text>)}
        {kills.map(({ id, e }, i) => <g key={'k' + i} style={{ color: colorOf(id) }} data-tip={`${nickOf(id)} matou no round ${e[0] + 1}, aos ${e[1]} s`}>{e[4] >= 0 && <line x1={e[2]} y1={e[3]} x2={e[4]} y2={e[5]} stroke="currentColor" strokeWidth={px * (cur == null ? 0.22 : 0.45)} opacity={cur == null ? 0.28 : 0.7} />}{cur != null && e[4] >= 0 && <circle cx={e[4]} cy={e[5]} r={px * 0.9} fill="none" stroke="currentColor" strokeWidth={px * 0.4} />}<circle cx={e[2]} cy={e[3]} r={px * 1.25} fill="currentColor" stroke="#0b0f1a" strokeWidth={px * 0.3} /></g>)}
        {deaths.map(({ id, e }, i) => <g key={'d' + i} style={{ color: colorOf(id) }} data-tip={`${nickOf(id)} morreu no round ${e[0] + 1}, aos ${e[1]} s${e[7] ? ', e foi trocado' : ''}`}>{cur != null && e[4] >= 0 && <line x1={e[2]} y1={e[3]} x2={e[4]} y2={e[5]} stroke="#fff" strokeWidth={px * 0.3} strokeDasharray={`${px} ${px}`} opacity="0.5" />}<path d={`M${e[2] - px * 1.1} ${e[3] - px * 1.1}l${px * 2.2} ${px * 2.2}m0 ${-px * 2.2}l${-px * 2.2} ${px * 2.2}`} stroke="#0b0f1a" strokeWidth={px * 1.5} strokeLinecap="round" /><path d={`M${e[2] - px * 1.1} ${e[3] - px * 1.1}l${px * 2.2} ${px * 2.2}m0 ${-px * 2.2}l${-px * 2.2} ${px * 2.2}`} stroke="currentColor" strokeWidth={px * 0.75} strokeLinecap="round" /><circle cx={e[2]} cy={e[3]} r={px * 2.2} fill="transparent" /></g>)}
      </svg>
      {!deaths.length && !kills.length && <p className="note">Ninguém do squad matou ou morreu nesse recorte.</p>}
    </Reveal>
  );
}

function Cards({ m, ids, wide }) {
  const rows = [...ids].sort((a, b) => acsOf(m.p[b]) - acsOf(m.p[a]));
  return (
    <Reveal className={wide ? 'span-12' : 'span-6'} delay={0.08}>
      <PanelHead title="Quem fez o quê" />
      <div className="mcards">
        {rows.map(id => {
          const s = m.p[id], imp = impactOf(s), hit = s.hs + s.bs + s.ls;
          return (
            <article key={id} className="mcard" style={{ '--pc': colorOf(id) }}>
              <Face n={s.agent} />
              <div className="mcard-h"><a href={`#/perfil/${id}`}><b>{nickOf(id)}</b></a><small>{s.agent}{s.place === 1 ? ' · melhor da partida' : s.place ? ` · ${s.place}º dos 10` : ''}</small></div>
              <b className="mcard-kda">{s.k}<i>/</i>{s.d}<i>/</i>{s.a}</b>
              <dl>
                <div data-tip="Pontuação média de combate por round"><dt>ACS</dt><dd>{fmt(acsOf(s))}</dd></div>
                <div data-tip="Dano por round"><dt>ADR</dt><dd>{fmt(div(s.dmg, s.rounds))}</dd></div>
                <div data-tip="Acertos na cabeça"><dt>HS</dt><dd>{fmt(div(s.hs, hit) * 100)}%</dd></div>
                <div data-tip="Rounds com abate, assistência, sobrevivência ou troca"><dt>KAST</dt><dd>{fmt(div(s.kast, s.rounds) * 100)}%</dd></div>
                <div data-tip="Primeiros abates e primeiras mortes do round"><dt>FB/FD</dt><dd>{s.fb}/{s.fd}</dd></div>
                {imp != null && <div data-tip="De quantos % dos outros 9 jogadores ele ficou na frente, na média das métricas"><dt>Impacto</dt><dd className={imp >= 55 ? 'w' : imp <= 45 ? 'l' : ''}>{fmt(imp)}%</dd></div>}
              </dl>
              <div className="mcard-x">
                <span>{Object.entries(s.wpn || {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, k]) => `${w} ${k}`).join(' · ') || 'Nenhum abate com arma'}</span>
                <span data-tip="Abates e mortes em cada lado">ataque <b>{s.atk.k}/{s.atk.d}</b> · defesa <b>{s.def.k}/{s.def.d}</b></span>
              </div>
              <p>{s.de != null ? <><b className={s.de > 0 ? 'w' : s.de < 0 ? 'l' : ''}>{sign(s.de)} RR</b> · {rankPT(rName(s.elo / 100))}, {s.elo % 100} RR{s.de !== s.rr && s.res === 'L' ? ' (protegido da queda)' : ''}</> : <span className="muted">RR não registrado</span>}{s.pg && <em data-tip={`Nota de desempenho da Riot: ${s.pf}`} className={'grade ' + s.pg}>{GRADE[s.pg]}</em>}</p>
            </article>
          );
        })}
      </div>
    </Reveal>
  );
}

function Lobby({ m, me, rows: all }) {
  if (!all) return null;
  const mine = /^r/i.test(m.p[me].team) ? 'R' : 'B', teams = [['Time de vocês', all.filter(x => x[0] === mine), m.p[me].us], ['Adversários', all.filter(x => x[0] !== mine), m.p[me].them]];
  return (
    <Reveal className="span-12 lob">
      <PanelHead title="A sala" hint="os 10 jogadores, sem nomes" />
      <div className="lob-cols">
        {teams.map(([t, rows, sc], ti) => (
          <table key={t} className={ti ? 'them' : 'us'}>
            <thead><tr><th scope="col">{t} <b>{sc}</b></th><th scope="col">K/D/A</th><th scope="col">ACS</th><th scope="col">ADR</th><th scope="col">HS</th><th scope="col" className="hide-sm">KAST</th><th scope="col" className="hide-sm">FB</th></tr></thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={i} className={x[12] ? 'me' : ''} style={x[12] ? { '--pc': colorOf(x[12]) } : undefined}>
                  <th scope="row"><Face n={x[1]} /><RankIcon rank={x[6] >= 0 ? rName(x[6]) : null} className="lob-rank" title={x[6] >= 0 ? rankPT(rName(x[6])) : 'Sem elo'} /><span>{x[12] ? <b>{nickOf(x[12])}</b> : x[1]}</span></th>
                  <td>{x[2]}/{x[3]}/{x[4]}</td><td>{x[5]}</td><td>{x[8]}</td><td>{x[7]}%</td><td className="hide-sm">{x[9]}%</td><td className="hide-sm">{x[10]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </Reveal>
  );
}

export default function Match({ squad, m }) {
  // ev: undefined enquanto carrega, false quando não há arquivo deste mapa
  const [cur, setCur] = useState(null), [ev, setEv] = useState();
  useEffect(() => { let on = true; if (m) loadMapEvents(slug(m.map), squad.updatedAt).then(d => on && setEv(d)).catch(() => on && setEv(false)); return () => { on = false; }; }, [m, squad.updatedAt]);
  if (!m) return <Page className="mt"><div className="empty panel"><p>Essa partida não está guardada no app.</p><a className="btn-ghost" href="#/noites">Ver as noites</a></div></Page>;
  const team = together(m), me = team[0], ids = IDS.filter(id => m.p[id]), s = m.p[me], rs = roundsOf(m, me), i = squad.matches.indexOf(m), night = sessions(squad.matches).find(n => n.ms.includes(m));
  const word = { W: 'Vitória', L: 'Derrota', T: 'Empate' }[s.res], mom = momentsOf(m).slice(0, 5), prev = squad.matches[i + 1], next = squad.matches[i - 1];
  const drawn = m.r && ev !== false && (!ev || Object.values(ev.m[m.id] || {}).some(p => [...p.d, ...p.k].some(e => e[2] >= 0)));
  return (
    <Page className="mt">
      <header className={'mt-head r' + s.res} style={{ backgroundImage: `linear-gradient(90deg, rgba(11,15,26,.96) 20%, rgba(11,15,26,.55)), url(${asset.map(m.map)})` }}>
        <p className="eyebrow"><span className="eyebrow-line" /> {weekday(m.at)}, {dayMonth(m.at)} às {hour(m.at)} · {hoursOf(m.len)} · {formName(team.join('+'))}</p>
        <div className="mt-score">
          <motion.h1 initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8, ease: EASE }}>{m.map}</motion.h1>
          <b aria-label={`${word}, ${s.us} a ${s.them}`}><CountUp value={s.us} /><i>:</i><CountUp value={s.them} /></b>
          <em>{word}</em>
        </div>
        {mom.length > 0 && <ul className="moments">{mom.map((x, k) => <li key={k} style={{ '--pc': x.id ? colorOf(x.id) : 'var(--text)' }}><b>{x.id ? nickOf(x.id) : 'Vocês'}</b> {x.t}</li>)}</ul>}
        <nav className="mt-nav" aria-label="Outras partidas">
          {prev && <a href={`#/partida/${prev.id}`}>← Anterior</a>}
          {night && <a href={`#/noites/${night.id}`}>Noite de {nightDay(night.at)}</a>}
          {next && <a href={`#/partida/${next.id}`}>Próxima →</a>}
        </nav>
      </header>
      <div className="grid">
        {rs.length > 0 && <Rounds m={m} ids={ids} rs={rs} cur={cur} onPick={setCur} />}
        {drawn && <MatchMap ev={ev} m={m} ids={ids} cur={cur} />}
        <Cards m={m} ids={ids} wide={!drawn} />
        <Lobby m={m} me={me} rows={ev?.lob?.[m.id]} />
      </div>
    </Page>
  );
}

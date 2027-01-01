// Noites: cada sequência de partidas do squad vira um resumo, com RR, MVP, destaques e uma imagem para mandar no grupo.
import { useMemo, useState } from 'react';
import { asset, fmt } from './data.js';
import { IDS, TRIO, eloChange, formOf, sessions, together } from './matches.js';
import { aggregate, div } from './agg.js';
import { acsOf, momentsOf } from './moments.js';
import { CountUp } from './ui.jsx';
import { ShareButton, W, frame, img } from './share.jsx';
import { Face, Page, PageHead, PanelHead, Results, Reveal, Seg, colorOf, formName, hour, hoursOf, nickOf, nightDay, plural, sign, weekday } from './parts.jsx';

const resOf = m => m.p[together(m)[0]].res;
const tally = list => ({ w: list.filter(m => resOf(m) === 'W').length, l: list.filter(m => resOf(m) === 'L').length, t: list.filter(m => resOf(m) === 'T').length });

export function summary(n) {
  const rows = n.ids.map(id => {
    const l = n.ms.filter(m => m.p[id]), { s } = aggregate(l, id), e = eloChange(l, id), best = [...l].sort((a, b) => acsOf(b.p[id]) - acsOf(a.p[id]))[0];
    return { id, m: l.length, w: s.matchesWon, l: s.matchesLost, acs: s.scorePerRound, kd: s.kDRatio, k: s.kills, d: s.deaths, a: s.assists, hs: s.headshotsPercentage, e, best, agents: [...new Set(l.map(m => m.p[id].agent))] };
  }).sort((a, b) => b.acs - a.acs);
  const mvp = rows.filter(r => r.m >= n.ms.length / 2)[0] || rows[0];
  const seen = new Set(), moments = n.ms.flatMap(momentsOf).sort((a, b) => b.w - a.w).filter(x => { const k = x.id + x.m.id; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 4);
  return { ...tally(n.ms), rows, mvp, moments, time: Date.parse(n.end) - Date.parse(n.at) };
}

async function drawNight(ctx, n, s) {
  const map = Object.entries(n.ms.reduce((g, m) => ({ ...g, [m.map]: (g[m.map] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1])[0][0];
  const p = await frame(ctx, { bg: asset.map(map), color: s.w >= s.l ? '#3fe0a8' : '#ff4655' });
  p.t(`${plural(n.ms.length, 'partida', 'partidas')} · ${hour(n.at)} às ${hour(n.end)}`.toUpperCase(), 64, 200, { font: '600 28px "Chakra Petch"', fill: '#aab1c2', spacing: 3 });
  p.t(`NOITE DE ${nightDay(n.at)}`, 60, 306, { font: 'italic 800 118px "Barlow Condensed"', max: 960 });
  const big = p.t(`${s.w}V`, 60, 470, { font: 'italic 800 170px "Barlow Condensed"', fill: '#3fe0a8' }); p.t(`${s.l}D`, 60 + big + 34, 470, { font: 'italic 800 170px "Barlow Condensed"', fill: '#ff5d6c' });
  const size = Math.min(74, (430 - 8 * (n.ms.length - 1)) / n.ms.length); n.ms.forEach((m, i) => { const r = resOf(m), x = W - 64 - (n.ms.length - i) * (size + 8) + 8; p.rect(x, 470 - size, size, size, r === 'W' ? '#1f6b52' : r === 'L' ? '#7a2433' : '#3a4562'); p.t(r === 'W' ? 'V' : r === 'L' ? 'D' : 'E', x + size / 2, 470 - size / 2 + size * 0.2, { font: `700 ${Math.round(size * 0.58)}px "Barlow Condensed"`, align: 'center' }); });
  let y = 530; const h = s.rows.length === 1 ? 210 : s.rows.length === 2 ? 190 : 158;
  for (const r of s.rows) {
    const c = colorOf(r.id); p.cut(60, y, W - 120, h - 18, 22, 'rgba(18,26,43,.9)', c + '66'); p.rect(60, y, 90, 5, c);
    p.cover(await img(asset.portrait(r.agents.length > 1 ? r.best.p[r.id].agent : r.agents[0])), 62, y + 6, h - 24, h - 26, 0.95, 0.1);
    const x = 60 + h + 8; p.t(nickOf(r.id).toUpperCase(), x, y + h / 2 - 12, { font: 'italic 800 58px "Barlow Condensed"', max: 400 });
    p.t(`ACS ${Math.round(r.acs)} · K/D ${fmt(r.kd, 2)} · ${r.agents.slice(0, 3).join(', ')}`, x, y + h / 2 + 32, { font: '500 25px Inter', fill: '#aab1c2', max: 480 });
    if (r.e) { p.t(`${sign(r.e.diff)} RR`, W - 92, y + h / 2 + 12, { font: '700 64px "Barlow Condensed"', fill: r.e.diff >= 0 ? '#3fe0a8' : '#ff5d6c', align: 'right' }); }
    y += h;
  }
  y += 34; p.t('MVP DA NOITE', 64, y, { font: '600 24px "Chakra Petch"', fill: '#f4c550', spacing: 4 });
  const b = s.mvp.best.p[s.mvp.id]; p.t(`${nickOf(s.mvp.id)}: melhor partida com ${b.k}/${b.d}/${b.a} de ${b.agent} na ${s.mvp.best.map}`, 64, y + 42, { font: '500 30px Inter', max: 950 });
  y += 100; for (const x of s.moments.filter(x => x.w >= 48).slice(0, 3)) { if (y > 1270) break; p.rect(64, y - 18, 10, 10, x.id ? colorOf(x.id) : '#ece8e1'); p.t(`${x.id ? nickOf(x.id) : 'Vocês'} ${x.t} na ${x.m.map}`, 90, y, { font: '500 28px Inter', fill: '#ced3de', max: 920 }); y += 44; }
}

// Vitórias pela ordem da partida na noite.
function Pace({ squad }) {
  const [form, setForm] = useState('all');
  const cells = useMemo(() => {
    const src = squad.matches.filter(m => form === 'all' || formOf(m) === form), B = [['1ª e 2ª', 0, 2], ['3ª e 4ª', 2, 4], ['5ª e 6ª', 4, 6], ['7ª em diante', 6, 99]];
    // a ordem na noite conta todas as partidas; a formação só escolhe quais entram na conta
    const pos = new Map(sessions(squad.matches).flatMap(n => n.ms.map((m, i) => [m.id, i])));
    return B.map(([t, a, b]) => { const l = src.filter(m => pos.get(m.id) >= a && pos.get(m.id) < b), x = tally(l); return { name: t, n: l.length, ...x, p: div(x.w, l.length) * 100 }; });
  }, [squad, form]);
  const early = cells[0], rest = cells.slice(1).reduce((a, c) => ({ n: a.n + c.n, w: a.w + c.w }), { n: 0, w: 0 }), gap = early.p - div(rest.w, rest.n) * 100;
  return (
    <Reveal className="span-12 pace">
      <PanelHead title="Ritmo da noite" hint="vitórias pela ordem da partida, em todas as noites guardadas" />
      <Seg label="Formação" value={form} options={[['all', 'Todas'], ['l4+mt', 'L4ngoni + Mattin'], [TRIO, 'Os três']]} onChange={setForm} />
      <div className="pace-bars">
        {cells.map((c, i) => <div key={c.name} className={i === 0 ? 'first' : ''}><b>{c.n ? fmt(c.p, 0) + '%' : '—'}</b><span className="pace-col"><i style={{ height: `${c.p}%` }} /><em /></span><span>{c.name}</span><small>{c.w}V {c.l}D</small></div>)}
      </div>
      <p className="pace-txt">{early.n >= 20 && rest.n >= 20 && gap >= 8
        ? <>Vocês vencem <b>{fmt(early.p, 0)}%</b> das duas primeiras partidas da noite e <b>{fmt(div(rest.w, rest.n) * 100, 0)}%</b> das seguintes. Pode ser cansaço, pode ter sorte no meio: é uma pista para combinar a hora de parar.</>
        : gap <= -8 && early.n >= 20 ? <>Nessa formação vocês começam mais frios: vencem {fmt(early.p, 0)}% das duas primeiras e {fmt(div(rest.w, rest.n) * 100, 0)}% depois.</>
        : <>Nessa formação a ordem da partida não muda muito o resultado.</>}</p>
    </Reveal>
  );
}

function Night({ n, s }) {
  return (
    <Reveal className="span-8 night" key={n.id}>
      <header className="night-h">
        <div><small>{weekday(n.at)}</small><h2>Noite de {nightDay(n.at)}</h2><p className="muted">{plural(n.ms.length, 'partida', 'partidas')} · das {hour(n.at)} às {hour(n.end)} · {hoursOf(s.time)} · {formName(n.ids.join('+'))}</p></div>
        <b className="night-score"><span className="w"><CountUp value={s.w} />V</span> <span className="l"><CountUp value={s.l} />D</span>{s.t ? <span className="muted"> {s.t}E</span> : null}</b>
      </header>
      <Results list={n.ms} size="lg" />
      <ul className="night-rows">
        {s.rows.map(r => (
          <li key={r.id} style={{ '--pc': colorOf(r.id) }}>
            <span className="night-faces">{r.agents.slice(0, 3).map(a => <Face key={a} n={a} />)}</span>
            <span className="night-who"><b>{nickOf(r.id)}{r === s.mvp && s.rows.length > 1 && <em>MVP da noite</em>}</b><small>{r.w}V {r.l}D · {r.agents.join(', ')}</small></span>
            <dl><div><dt>ACS</dt><dd>{fmt(r.acs, 0)}</dd></div><div><dt>K/D</dt><dd>{fmt(r.kd, 2)}</dd></div><div><dt>HS%</dt><dd>{fmt(r.hs, 0)}%</dd></div></dl>
            <b className={'night-rr ' + (r.e ? (r.e.diff >= 0 ? 'w' : 'l') : 'muted')} data-tip={r.e ? undefined : 'A API não guardou o RR dessas partidas'}>{r.e ? sign(r.e.diff) : '—'}<small>RR</small></b>
          </li>
        ))}
      </ul>
      {s.moments.length > 0 && <><h3 className="mini-h">Momentos da noite</h3><ul className="moments">{s.moments.map((x, i) => <li key={i} style={{ '--pc': x.id ? colorOf(x.id) : 'var(--text)' }}><a href={`#/partida/${x.m.id}`}><b>{x.id ? nickOf(x.id) : 'Vocês'}</b> {x.t} <span className="muted">na {x.m.map}</span></a></li>)}</ul></>}
      <h3 className="mini-h">As partidas</h3>
      <ul className="night-ms">
        {n.ms.map(m => { const s = m.p[together(m)[0]]; return (
          <li key={m.id}><a href={`#/partida/${m.id}`} className={'r' + s.res}>
            <span className="nm-map" style={{ backgroundImage: `url(${asset.mapThumb(m.map)})` }}><b>{m.map}</b><small>{hour(m.at)}</small></span>
            <b className="nm-score"><span className={s.res === 'W' ? 'w' : ''}>{s.us}</span><i>:</i><span className={s.res === 'L' ? 'l' : ''}>{s.them}</span></b>
            <span className="nm-who">{together(m).map(id => { const p = m.p[id]; return <span key={id} style={{ '--pc': colorOf(id) }}><Face n={p.agent} title={`${nickOf(id)} de ${p.agent}`} /><span><b>{p.k}/{p.d}/{p.a}</b><small>{p.de != null ? <><span className={p.de >= 0 ? 'w' : 'l'}>{sign(p.de)}</span> RR</> : `ACS ${fmt(acsOf(p), 0)}`}</small></span></span>; })}</span>
          </a></li>
        ); })}
      </ul>
      <div className="night-share"><ShareButton draw={ctx => drawNight(ctx, n, s)} name={`noite-${nightDay(n.at).replace('/', '-')}`} title={`Noite de ${nightDay(n.at)}`} /></div>
    </Reveal>
  );
}

export default function Nights({ squad, id }) {
  const all = useMemo(() => sessions(squad.matches), [squad]), [shown, setShown] = useState(12);
  const cur = all.find(n => n.id === id) || all[0], s = useMemo(() => summary(cur), [cur]);
  return (
    <Page className="nt">
      <PageHead eyebrow="Noites · o resumo de cada sessão" a="COMO FOI" b="A NOITE" />
      <div className="grid">
        <Reveal className="span-4 night-list">
          <PanelHead title="Noites" hint={plural(all.length, 'sessão', 'sessões')} />
          <ol>
            {all.slice(0, shown).map(n => {
              const t = tally(n.ms);
              return <li key={n.id}><a href={`#/noites/${n.id}`} className={n === cur ? 'on' : ''} aria-current={n === cur ? 'true' : undefined}><span><b>{nightDay(n.at)}</b><small>{weekday(n.at).replace('-feira', '')}</small></span><span className="night-dots">{IDS.filter(i => n.ids.includes(i)).map(i => <i key={i} style={{ background: colorOf(i) }} title={nickOf(i)} />)}</span><span className="night-sq" aria-label={`${t.w} vitórias e ${t.l} derrotas`}>{n.ms.map(m => <i key={m.id} className={'r' + resOf(m)} />)}</span><em>{t.w}–{t.l}</em></a></li>;
            })}
          </ol>
          {shown < all.length && <button type="button" className="btn-ghost" onClick={() => setShown(v => v + 20)}>Mostrar mais antigas</button>}
        </Reveal>
        <Night n={cur} s={s} />
        <Pace squad={squad} />
      </div>
    </Page>
  );
}

// Duo e trio: como vocês rendem juntos. Escolha a formação e veja vitórias, agentes que combinam, quem troca quem,
// pistols e mapas, sempre comparando com as partidas em que essa formação não jogou.
import { useMemo } from 'react';
import { asset, fmt, slug } from './data.js';
import { TRIO, eloChange, fairRate, formOf, lobby, select } from './matches.js';
import { aggregate, div } from './agg.js';
import { roundsOf } from './moments.js';
import { CountUp } from './ui.jsx';
import { Empty, Face, FilterBar, Page, PageHead, PanelHead, Results, Reveal, WinBar, colorOf, dayMonth, formName, hoursOf, nickOf, plural, sign, tone, useShowOn } from './parts.jsx';

const FORMS = ['l4+mt', TRIO, 'l4+sd', 'mt+sd'];
const wlt = (list, id) => { const r = list.map(m => m.p[id].res); return { n: list.length, w: r.filter(x => x === 'W').length, l: r.filter(x => x === 'L').length, t: r.filter(x => x === 'T').length }; };
const wr = o => div(o.w, o.n) * 100;

function Forms({ squad, ctx, filter, form }) {
  const ref = useShowOn(form);
  return (
    <div className="forms" role="group" aria-label="Formação" ref={ref}>
      {FORMS.map(f => {
        const list = select(squad.matches, { ...filter, form: f }, ctx), ids = f.split('+'), o = list.length ? wlt(list, ids[0]) : null;
        return (
          <a key={f} href={`#/juntos/${f}`} className={'form-card' + (f === form ? ' on' : '')} aria-current={f === form ? 'true' : undefined}>
            <span className="form-dots-row">{ids.map(id => <i key={id} style={{ background: colorOf(id) }} />)}</span>
            <b>{formName(f)}</b>
            {o ? <><span className="form-wr"><CountUp value={wr(o)} decimals={0} suffix="%" /></span><small>{o.w}V {o.l}D{o.t ? ` ${o.t}E` : ''} · última {dayMonth(list[0].at)}</small></> : <small>sem partidas no período</small>}
          </a>
        );
      })}
    </div>
  );
}

// Com esta formação x sem ela, no mesmo período.
const CMP = [['win', 'Vitórias', 0, '%'], ['acs', 'ACS', 0, ''], ['kd', 'K/D', 2, ''], ['kast', 'KAST', 0, '%'], ['imp', 'Impacto', 0, '%']];
function Apart({ ids, list, squad, ctx, filter, form }) {
  const rows = ids.map(id => {
    const rest = select(squad.matches, { ...filter, form: 'all' }, ctx, id).filter(m => formOf(m) !== form);
    const num = l => { const { s } = aggregate(l, id); return { n: l.length, win: s.matchesWinPct, acs: s.scorePerRound, kd: s.kDRatio, kast: s.kAST, imp: lobby(l, id)?.all ?? null }; };
    return { id, on: num(list), off: rest.length ? num(rest) : null };
  });
  return (
    <Reveal className="span-7">
      <PanelHead title="Juntos e separados" hint="os mesmos números nas outras partidas do período" />
      <div className="apart">
        {rows.map(({ id, on, off }) => (
          <div key={id} className="apart-row" style={{ '--pc': colorOf(id) }}>
            <b className="apart-nick">{nickOf(id)}</b>
            <div className="apart-nums">
              {CMP.map(([k, lab, d, u]) => {
                const a = on[k], b = off?.[k], diff = a != null && b != null ? a - b : null, flat = diff == null || Math.abs(diff) < Math.abs(b || 1) * 0.02;
                return (
                  <div key={k}>
                    <small>{lab}</small>
                    <b>{fmt(a, d)}{u}</b>
                    <em className={flat ? '' : diff > 0 ? 'w' : 'l'}>{b == null ? '—' : `${flat ? '＝' : diff > 0 ? '▲' : '▼'} ${fmt(b, d)}${u} sem`}</em>
                  </div>
                );
              })}
            </div>
            <small className="apart-n">{off ? `comparado a ${plural(off.n, 'partida', 'partidas')} em outra formação` : 'sem partidas em outra formação no período'}</small>
          </div>
        ))}
      </div>
    </Reveal>
  );
}

function Trades({ ids, list }) {
  const IDX = { l4: 1, mt: 2, sd: 3 };
  const rows = ids.flatMap(v => ids.filter(a => a !== v).map(a => {
    const s = list.map(m => m.p[v]).filter(x => x.tb), deaths = s.reduce((t, x) => t + x.tb.reduce((p, q) => p + q, 0), 0);
    const n = s.reduce((t, x) => t + x.tb[IDX[a]], 0), d = s.reduce((t, x) => { const f = x.far?.[a]; return f ? [t[0] + f[0], t[1] + f[1]] : t; }, [0, 0]);
    return { v, a, n, deaths, pct: div(n, deaths) * 100, far: d[1] ? d[0] / d[1] : null };
  }));
  if (!rows.some(r => r.deaths)) return null;
  const any = ids.map(v => { const s = list.map(m => m.p[v]).filter(x => x.tb), t = s.reduce((q, x) => q + x.tb.reduce((p, r) => p + r, 0), 0); return [v, div(s.reduce((q, x) => q + x.tb.slice(1).reduce((p, r) => p + r, 0), 0), t) * 100]; });
  const top = Math.max(...rows.map(r => r.pct), 1);
  return (
    <Reveal className="span-5" delay={0.08}>
      <PanelHead title="Quem troca quem" hint="morte vingada em até 3 segundos" />
      <ul className="trades">
        {rows.sort((a, b) => b.pct - a.pct).map(r => (
          <li key={r.v + r.a}>
            <span className="trades-who"><b style={{ color: colorOf(r.a) }}>{nickOf(r.a)}</b> vinga <b style={{ color: colorOf(r.v) }}>{nickOf(r.v)}</b></span>
            <span className="trades-bar" aria-hidden="true"><i style={{ width: `${(r.pct / top) * 100}%`, background: colorOf(r.a) }} /></span>
            <span className="trades-n"><b>{fmt(r.pct, 0)}%</b><small>{r.n} de {r.deaths} mortes{r.far != null ? ` · a ${fmt(r.far, 0)} m em média` : ''}</small></span>
          </li>
        ))}
      </ul>
      <p className="note">Somando o time todo, {any.map(([v, p]) => `${fmt(p, 0)}% das mortes do ${nickOf(v)}`).join(' e ')} são trocadas. A distância é a de vocês dois na hora da morte.</p>
    </Reveal>
  );
}

function Combos({ ids, list, info }) {
  const g = {};
  for (const m of list) { const k = ids.map(id => m.p[id].agent).join('|'); (g[k] ||= []).push(m); }
  const all = Object.entries(g).map(([k, l]) => ({ k: k.split('|'), ...wlt(l, ids[0]) })).map(o => ({ ...o, fair: fairRate(o.w, o.n, o.t) }));
  const min = list.length >= 40 ? 3 : 2, ok = all.filter(o => o.n >= min).sort((a, b) => b.fair - a.fair || b.n - a.n);
  const best = ok.slice(0, 5), worst = ok.filter(o => !best.includes(o) && o.w < o.l).slice(-3).reverse();
  const Row = ({ o, bad }) => (
    <li className={bad ? 'bad' : ''}>
      <span className="combo-faces">{o.k.map((a, i) => <span key={i} style={{ '--pc': colorOf(ids[i]), '--ac': info[a]?.c }}><Face n={a} title={`${nickOf(ids[i])} de ${a}`} /></span>)}</span>
      <span className="combo-txt"><b>{o.k.join(' + ')}</b><small>{o.w}V {o.l}D{o.t ? ` ${o.t}E` : ''} em {o.n}</small></span>
      <b className={'combo-wr ' + tone(wr(o))}>{fmt(wr(o), 0)}%</b>
    </li>
  );
  return (
    <Reveal className="span-6">
      <PanelHead title="Agentes que combinam" hint={`${all.length} combinações jogadas · mínimo de ${min} partidas`} />
      {best.length ? <ul className="combos">{best.map(o => <Row key={o.k.join()} o={o} />)}</ul> : <p className="muted">Nenhuma combinação se repetiu {min} vezes no período.</p>}
      {worst.length > 0 && <><h3 className="mini-h">Melhor evitar</h3><ul className="combos">{worst.map(o => <Row key={o.k.join()} o={o} bad />)}</ul></>}
    </Reveal>
  );
}

function ByMap({ ids, list, form }) {
  const g = {};
  for (const m of list) (g[m.map] ||= []).push(m);
  const rows = Object.entries(g).map(([n, l]) => { const o = wlt(l, ids[0]), s = l.map(m => m.p[ids[0]]); const side = k => div(s.reduce((t, x) => t + x[k].rw, 0), s.reduce((t, x) => t + x[k].r, 0)) * 100; return { name: n, ...o, atk: side('atk'), def: side('def'), pct: wr(o), few: o.n < 3 }; }).sort((a, b) => a.few - b.few || b.pct - a.pct || b.n - a.n);
  return (
    <Reveal className="span-6" delay={0.08}>
      <PanelHead title="Por mapa" hint="toque para ver onde vocês morrem nele" />
      <ul className="bymap">
        {rows.map(r => (
          <li key={r.name}>
            <a href={`#/mapas/${slug(r.name)}`}>
              <span className="bymap-img" style={{ backgroundImage: `url(${asset.mapThumb(r.name)})` }} />
              <span className="bymap-n"><b>{r.name}</b><small>{r.w}V {r.l}D{r.t ? ` ${r.t}E` : ''}</small></span>
              <WinBar value={wr(r)} color={{ w: 'var(--win)', l: 'var(--loss)' }[tone(wr(r))] || '#aab1c2'} />
              <b className={tone(wr(r))}>{fmt(wr(r), 0)}%</b>
              <small className="bymap-side" data-tip="Rounds vencidos atacando e defendendo">atq {fmt(r.atk, 0)}% · def {fmt(r.def, 0)}%</small>
            </a>
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

function Rounds({ ids, list }) {
  const rs = list.map(m => roundsOf(m, ids[0])).filter(r => r.length);
  if (rs.length < 3) return null;
  const all = rs.flat(), rate = l => [l.filter(Boolean).length, l.length], pist = rs.flatMap(r => [r[0], r[12]].filter(Boolean));
  const conv = rs.flatMap(r => [[r[0], r[1]], [r[12], r[13]]].filter(([a, b]) => a?.won && b).map(([, b]) => b.won)), back = rs.flatMap(r => [[r[0], r[1]], [r[12], r[13]]].filter(([a, b]) => a && !a.won && b).map(([, b]) => b.won));
  const ot = rs.flatMap(r => r.slice(24));
  const close = list.filter(m => { const s = m.p[ids[0]]; return Math.abs(s.us - s.them) <= 2 && s.us !== s.them; });
  const cards = [
    ['Pistols vencidos', rate(pist.map(r => r.won)), 'Primeiro round de cada metade'],
    ['Segundo round depois de ganhar o pistol', rate(conv), 'Quanto vocês aproveitam a vantagem de dinheiro'],
    ['Segundo round depois de perder o pistol', rate(back), 'Quanto vocês viram a desvantagem'],
    ['Rounds no ataque', rate(all.filter(r => r.atk).map(r => r.won)), ''],
    ['Rounds na defesa', rate(all.filter(r => !r.atk).map(r => r.won)), ''],
    ['Partidas decididas por até 2 rounds', rate(close.map(m => m.p[ids[0]].res === 'W')), ''],
    ...(ot.length >= 6 ? [['Rounds na prorrogação', rate(ot.map(r => r.won)), '']] : []),
  ].filter(c => c[1][1] > 0);
  return (
    <Reveal className="span-12">
      <PanelHead title="Nos rounds que decidem" hint={`${plural(all.length, 'round', 'rounds')} em ${plural(rs.length, 'partida', 'partidas')}`} />
      <div className="rcards">
        {cards.map(([t, [w, n], tip]) => { const p = div(w, n) * 100; return <div key={t} data-tip={tip || undefined}><b className={tone(p)}><CountUp value={p} suffix="%" /></b><span>{t}</span><small>{w} de {n}</small></div>; })}
      </div>
    </Reveal>
  );
}

export default function Together({ squad, form, filter, onFilter }) {
  const ctx = squad.ctx;
  // Sem formação no endereço, abre na que vocês mais jogaram nos últimos 30 dias.
  const pick = useMemo(() => {
    if (FORMS.includes(form)) return form;
    const c = f => select(squad.matches, { period: '30', form: f }, ctx).length || select(squad.matches, { period: 'ato', form: f }, ctx).length / 1000;
    return [...FORMS].sort((a, b) => c(b) - c(a))[0];
  }, [form, squad]);
  const ids = pick.split('+'), list = useMemo(() => select(squad.matches, { ...filter, form: pick }, ctx), [squad, filter, pick]);
  const o = list.length ? wlt(list, ids[0]) : null, elo = ids.map(id => [id, eloChange(list.filter(m => m.p[id].de != null).slice(0, 999), id), list.reduce((t, m) => t + (m.p[id].de || 0), 0)]);
  const time = list.reduce((t, m) => t + m.len, 0);
  return (
    <Page className="tg">
      <PageHead eyebrow="Duo e trio · como vocês rendem juntos" a="MELHOR" b="JUNTOS?" />
      <FilterBar squad={squad} filter={{ ...filter, form: 'all' }} onChange={f => onFilter({ ...filter, period: f.period })} forms={false} note="" />
      <Forms squad={squad} ctx={ctx} filter={filter} form={pick} />
      {!o ? <Empty onClear={() => onFilter({ period: 'ato', form: 'all' })}>{formName(pick)} não jogaram nessa formação no período escolhido.</Empty> : (
        <div className="grid">
          <Reveal className="span-12 tg-sum">
            <div className="tg-wr"><b><CountUp value={wr(o)} decimals={0} suffix="%" /></b><span>de vitórias em {plural(o.n, 'partida', 'partidas')}</span></div>
            <dl className="tg-facts">
              <div><dt>Placar</dt><dd><span className="w">{o.w}V</span> <span className="l">{o.l}D</span>{o.t ? ` ${o.t}E` : ''}</dd></div>
              <div><dt>Tempo juntos</dt><dd>{hoursOf(time)}</dd></div>
              {elo.filter(e => e[1]).map(([id, , sum]) => <div key={id}><dt>RR do {nickOf(id)}</dt><dd className={sum >= 0 ? 'w' : 'l'}>{sign(sum)}</dd></div>)}
            </dl>
            <div className="tg-last"><small>Últimas {Math.min(10, list.length)} juntos</small><Results list={list.slice(0, 10).reverse()} id={ids[0]} /></div>
          </Reveal>
          <Apart ids={ids} list={list} squad={squad} ctx={ctx} filter={filter} form={pick} />
          <Trades ids={ids} list={list} />
          <Combos ids={ids} list={list} info={squad.raw.info} />
          <ByMap ids={ids} list={list} form={pick} />
          <Rounds ids={ids} list={list} />
        </div>
      )}
    </Page>
  );
}

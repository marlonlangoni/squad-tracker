// Mapas: onde cada um morre (e mata), quem morre mais em cada lugar e o pré-jogo, com o agente que mais rende ali.
import { useEffect, useMemo, useRef, useState } from 'react';
import { actLabel, asset, fmt, slug } from './data.js';
import { IDS, fairRate, formOf, loadMapEvents, select, together } from './matches.js';
import { div } from './agg.js';
import { boxOf, drawHeat, loadMini, nearest } from './heat.js';
import { Empty, Face, FilterBar, Page, PageHead, PanelHead, Reveal, Seg, colorOf, formName, nickOf, plural, tone, useShowOn, useWidth } from './parts.jsx';

const KINDS = [['d', 'Mortes'], ['f', 'Primeira morte', 'Quando ele foi o primeiro do round a morrer'], ['n', 'Sem troca', 'Mortes que ninguém do time vingou em 3 segundos'], ['k', 'Abates', 'Onde ele estava quando matou']];
const SIDES = [['all', 'Os dois lados'], ['a', 'Ataque'], ['d', 'Defesa']];
const WHEN = [['all', 'Round todo'], ['early', 'Até 20 s', 'Abertura do round'], ['post', 'Pós-plant', 'Depois que a spike foi plantada']];

// Linha de morte: [round, s, x, y, x de quem matou, y, sinais, trocado por, metros do aliado…]. De abate: [round, s, x, y, …, sinais, …].
function events(ev, list, ids, kind, side, when) {
  const out = [];
  for (const m of list) for (const id of ids) {
    const p = ev.m[m.id]?.[id]; if (!p || !m.p[id]) continue;
    for (const e of kind === 'k' ? p.k : p.d) {
      const f = e[6];
      if (e[2] < 0 || (kind === 'f' && !(f & 1)) || (kind === 'n' && f & 4)) continue;
      if (side !== 'all' && !!(f & 2) !== (side === 'a')) continue;
      if ((when === 'early' && e[1] > 20) || (when === 'post' && !(f & 8))) continue;
      out.push({ id, x: e[2], y: e[3], t: e[1], traded: !!(f & 4), first: !!(f & 1) });
    }
  }
  return out;
}

// Começo de ato: enquanto ele tem poucas partidas, os mapas e o pré-jogo contam também com o que acabou.
const thin = squad => !!squad.prevAct && squad.matches.filter(m => m.act === squad.act).length < 40;

function Strip({ squad, list, cur }) {
  const g = {}; for (const m of list) (g[m.map] ||= []).push(m);
  const ref = useShowOn(cur), acts = [squad.act, thin(squad) && squad.prevAct], names = [...new Set([...squad.matches.filter(m => acts.includes(m.act)), ...list].map(m => m.map).concat(cur))].sort((a, b) => (g[b]?.length || 0) - (g[a]?.length || 0));
  return (
    <nav className="mstrip" aria-label="Escolher o mapa" ref={ref}>
      {names.map(n => {
        const l = g[n] || [], w = l.filter(m => m.p[together(m)[0]].res === 'W').length, p = div(w, l.length) * 100;
        return (
          <a key={n} href={`#/mapas/${slug(n)}`} className={n === cur ? 'on' : ''} aria-current={n === cur ? 'true' : undefined} style={{ backgroundImage: `url(${asset.mapThumb(n)})` }}>
            <b>{n}</b><small>{l.length ? <><span className={tone(p)}>{fmt(p, 0)}%</span> em {l.length}</> : 'sem partidas'}</small>
          </a>
        );
      })}
    </nav>
  );
}

function Heat({ ev, points, ids, games, focus, onFocus }) {
  const [ref, W] = useWidth(), cv = useRef(null), [tip, setTip] = useState(null);
  const [img, setImg] = useState(null);
  useEffect(() => { let on = true; setImg(null); if (ev.mini) loadMini(asset.mini(ev.map)).then(i => on && setImg(i)).catch(() => {}); return () => { on = false; }; }, [ev]);
  const box = useMemo(() => boxOf(ev.path, 28, img && ev.mini), [ev, img]);
  const sites = useMemo(() => { const g = {}; for (const c of ev.c) { const k = /^Ponto ([ABC])$/.exec(c[0]); if (k) g[k[1]] = c; } return g; }, [ev]);
  const bases = ev.c.filter(c => /^Base/.test(c[0]));
  useEffect(() => {
    if (!W) return;
    const px = Math.round(W * Math.min(window.devicePixelRatio || 1, 2)), py = Math.round(px * box.h / box.w), c = cv.current;
    if (c.width !== px || c.height !== py) { c.width = px; c.height = py; }
    drawHeat(c, { path: ev.path, img, box, points, colors: Object.fromEntries(IDS.map(i => [i, colorOf(i)])), weight: Object.fromEntries(IDS.map(i => [i, div(1, games[i] || 1)])) });
  }, [W, ev, points, box, img]);
  useEffect(() => setTip(null), [points]); // trocou o filtro: os números da caixinha já não valem
  const at = e => {
    const r = e.currentTarget.getBoundingClientRect(), x = box.x + ((e.clientX - r.left) / r.width) * box.w, y = box.y + ((e.clientY - r.top) / r.height) * box.h;
    const c = nearest(ev.c, x, y); if (!c || Math.hypot(c[1] - x, c[2] - y) > 130) { setTip(null); return; }
    const here = points.filter(p => nearest(ev.c, p.x, p.y) === c);
    setTip({ c, n: ids.map(id => [id, here.filter(p => p.id === id).length]), tr: here.filter(p => p.traded).length, all: here.length });
  };
  const f = focus && ev.c.find(c => c[0] === focus), mark = tip?.c || f;
  const left = v => ((v - box.x) / box.w) * 100, top = v => ((v - box.y) / box.h) * 100;
  // rótulo das bases preso dentro do quadro: o ponto oficial às vezes cai fora da área em que alguém já morreu
  const clamp = v => Math.min(Math.max(v, 7), 93);
  return (
    <div className="heat" ref={ref} style={{ maxWidth: `min(100%, ${Math.round(700 * box.w / box.h)}px)` }}>
      <div className="heat-in" style={{ aspectRatio: box.w / box.h }} onPointerMove={at} onPointerDown={at} onPointerLeave={() => setTip(null)} onClick={() => tip && onFocus(tip.c[0] === focus ? null : tip.c[0])}>
        <canvas ref={cv} role="img" aria-label={`Mapa da ${ev.map} com ${points.length} marcações`} />
        {Object.entries(sites).map(([k, c]) => <b key={k} className="heat-site" style={{ left: `${left(c[1])}%`, top: `${top(c[2])}%` }}>{k}</b>)}
        {bases.map(c => <span key={c[0]} className="heat-base" style={{ left: `${clamp(left(c[1]))}%`, top: `${clamp(top(c[2]))}%` }}>{c[0].replace('Base do ', '').replace('Base da ', '')}</span>)}
        {mark && <i className="heat-mark" style={{ left: `${left(mark[1])}%`, top: `${top(mark[2])}%` }} />}
        {tip && (
          <div className="heat-tip" style={{ left: `${Math.min(Math.max(left(tip.c[1]), 20), 80)}%`, top: `${top(tip.c[2])}%`, translate: top(tip.c[2]) > 28 ? '-50% calc(-100% - 22px)' : '-50% 22px' }}>
            <b>{tip.c[0]}</b>
            {tip.n.map(([id, n]) => <span key={id}><i style={{ background: colorOf(id) }} />{nickOf(id)}<em>{n}</em></span>)}
          </div>
        )}
      </div>
    </div>
  );
}

const WORDS = { d: ['morte', 'mortes'], f: ['primeira morte', 'primeiras mortes'], n: ['morte sem troca', 'mortes sem troca'], k: ['abate', 'abates'] };
function Regions({ ev, points, kills, ids, games, kind, focus, onFocus }) {
  const rows = useMemo(() => {
    const g = {}, add = (p, k) => { const c = nearest(ev.c, p.x, p.y)[0]; const r = (g[c] ||= { c, n: {}, all: 0, tr: 0, k: 0 }); if (k) r.k++; else { r.n[p.id] = (r.n[p.id] || 0) + 1; r.all++; if (p.traded) r.tr++; } };
    points.forEach(p => add(p)); kills.forEach(p => add(p, true));
    return Object.values(g).filter(r => r.all).sort((a, b) => b.all - a.all);
  }, [ev, points, kills]);
  const [more, setMore] = useState(false);
  if (!rows.length) return null;
  // compara por partida: quem jogou menos partidas no mapa não pode parecer que morre menos
  const rate = (r, id) => div(r.n[id] || 0, games[id] || 0), top = Math.max(...rows.flatMap(r => ids.map(id => rate(r, id))));
  return (
    <div className="regions" role="table" aria-label="Quem morre mais em cada lugar" style={{ '--cols': ids.length }}>
      <div className="reg-h" role="row"><span role="columnheader">Lugar</span>{ids.map(id => <span key={id} role="columnheader" style={{ color: colorOf(id) }}>{nickOf(id)}</span>)}{kind !== 'k' && <span role="columnheader" data-tip="Mortes vingadas por alguém do time em até 3 segundos">Trocadas</span>}{kind === 'd' && <span role="columnheader" data-tip="Abates menos mortes de vocês naquele lugar">Saldo</span>}</div>
      {rows.slice(0, more ? 30 : 8).map(r => {
        const best = Math.max(...ids.map(id => rate(r, id))), bal = r.k - r.all;
        return (
          <button type="button" key={r.c} role="row" className={focus === r.c ? 'on' : ''} aria-pressed={focus === r.c} onClick={() => onFocus(focus === r.c ? null : r.c)}>
            <span role="rowheader">{r.c}</span>
            {ids.map(id => { const v = rate(r, id), lead = ids.length > 1 && v === best && v > 0 && r.all >= 4; return <span key={id} role="cell" className={'reg-n' + (lead ? ' lead' : '')} style={{ '--pc': colorOf(id) }}><i style={{ width: `${(v / top) * 100}%` }} /><b>{r.n[id] || 0}</b><small>{fmt(v, 1)}/partida</small></span>; })}
            {kind !== 'k' && <span role="cell" className="reg-t">{fmt(div(r.tr, r.all) * 100, 0)}%</span>}
            {kind === 'd' && <span role="cell" className={'reg-t ' + (bal > 0 ? 'w' : bal < 0 ? 'l' : '')}>{bal > 0 ? '+' : ''}{bal}</span>}
          </button>
        );
      })}
      {rows.length > 8 && <button type="button" className="reg-more" onClick={() => setMore(v => !v)}>{more ? 'Mostrar menos' : `Mostrar os outros ${rows.length - 8} lugares`}</button>}
    </div>
  );
}

// Frases prontas com o que mais chama atenção no recorte.
function insights(ev, pts, ids, games, kind, map) {
  if (kind === 'k' || !ev.c.length) return [];
  const out = [], by = id => pts.filter(p => p.id === id), how = { d: 'morre', f: 'morre primeiro', n: 'morre sem troca' }[kind];
  for (const id of ids) {
    const l = by(id); if (l.length < 12) continue;
    const g = {}; for (const p of l) (g[nearest(ev.c, p.x, p.y)[0]] ||= []).push(p);
    const [c, q] = Object.entries(g).sort((a, b) => b[1].length - a[1].length)[0], tr = div(q.filter(p => p.traded).length, q.length) * 100, avg = div(l.filter(p => p.traded).length, l.length) * 100;
    const t = [...q].map(p => p.t).sort((a, b) => a - b)[Math.floor(q.length / 2)];
    out.push({ id, s: q.length / l.length, text: <>O lugar onde <b style={{ color: colorOf(id) }}>{nickOf(id)}</b> mais {how} é <b>{c}</b>: {q.length} de {l.length} vezes ({fmt(div(q.length, l.length) * 100, 0)}%), em geral perto dos {t} s de round.{kind !== 'n' && q.length >= 8 ? <> {tr < avg - 4 ? 'Só ' : ''}{fmt(tr, 0)}% dessas mortes são trocadas.</> : null}</> });
  }
  if (ids.length > 1) {
    let best = null;
    for (const c of ev.c) { const r = ids.map(id => [id, by(id).filter(p => nearest(ev.c, p.x, p.y) === c).length]).map(([id, n]) => [id, n, div(n, games[id])]).sort((a, b) => b[2] - a[2]); if (r[0][1] < 6) continue; const gap = r[0][2] - r[1][2], x = r[1][2] ? r[0][2] / r[1][2] : 9; if (x >= 1.6 && (!best || gap > best.gap)) best = { c: c[0], a: r[0], b: r[1], gap, x }; }
    if (best) out.push({ id: 'cmp', s: 0, text: <>A maior diferença entre vocês é em <b>{best.c}</b>: <b style={{ color: colorOf(best.a[0]) }}>{nickOf(best.a[0])}</b> morre lá {best.b[1] ? `${fmt(best.x, 1)} vezes mais que ${nickOf(best.b[0])}` : `${best.a[1]} vezes, e ${nickOf(best.b[0])} nenhuma`}, contando por partida.</> });
  }
  return out;
}

/* ---------- pré-jogo ---------- */
const score = o => `${o.w}V ${o.l}D${o.t ? ` ${o.t}E` : ''}`;
function Picks({ squad, list, map, form, both }) {
  const ids = form === 'all' ? IDS.filter(id => list.some(m => m.p[id])) : form.split('+'), [lu, setLu] = useState(null);
  useEffect(() => { let on = true; fetch(`${import.meta.env.BASE_URL}lineups.json`).then(r => r.json()).then(d => on && setLu(d.items)).catch(() => {}); return () => { on = false; }; }, []);
  const act = squad.matches.filter(m => m.act === squad.act || (both && m.act === squad.prevAct));
  const rows = ids.map(id => {
    const group = l => { const g = {}; for (const m of l) { const s = m.p[id]; if (s) (g[s.agent] ||= []).push(s); } return Object.entries(g).map(([n, q]) => { const w = q.filter(s => s.res === 'W').length, t = q.filter(s => s.res === 'T').length; return { n, m: q.length, w, l: q.length - w - t, t, acs: div(q.reduce((a, s) => a + s.score, 0), q.reduce((a, s) => a + s.rounds, 0)), fair: fairRate(w, q.length, t) }; }).sort((a, b) => b.fair - a.fair || b.m - a.m); };
    const here = group(list), ok = here.filter(a => a.m >= 3), wide = group(act).filter(a => a.m >= 8);
    const best = ok[0] || wide[0], bad = ok.length > 1 ? ok[ok.length - 1] : null;
    return { id, best, thin: !ok.length, second: ok[1] && ok[1] !== bad ? ok[1] : null, bad: bad && bad.fair < 46 && bad !== best ? bad : null };
  }).filter(r => r.best);
  const combos = (() => { const g = {}; for (const m of list) { if (form !== 'all' && formOf(m) !== form) continue; const t = together(m); if (t.length < 2) continue; const k = t.map(id => id + ':' + m.p[id].agent).join('|'); const o = (g[k] ||= { k, n: 0, w: 0, t: 0 }); const r = m.p[t[0]].res; o.n++; o.w += r === 'W'; o.t += r === 'T'; } return Object.values(g).filter(o => o.n >= 2 && o.w * 2 > o.n - o.t).map(o => ({ ...o, fair: fairRate(o.w, o.n, o.t) })).sort((a, b) => b.fair - a.fair || b.n - a.n).slice(0, 3); })();
  const s = list.map(m => m.p[together(m)[0]]), side = k => div(s.reduce((t, x) => t + x[k].rw, 0), s.reduce((t, x) => t + x[k].r, 0)) * 100;
  const count = a => lu?.filter(x => x.a === slug(a) && (x.m === slug(map))).length || 0;
  return (
    <Reveal className="span-5 picks" delay={0.08}>
      <PanelHead title="Pré-jogo" hint={`o que mais rende na ${map}${both ? ', somando o ato passado' : ''}`} />
      {rows.map(r => {
        const n = count(r.best.n);
        return (
          <div key={r.id} className="pick" style={{ '--pc': colorOf(r.id), '--ac': squad.raw.info[r.best.n]?.c }}>
            <Face n={r.best.n} />
            <div>
              <small>{nickOf(r.id)}</small>
              <b>{r.best.n}</b>
              <span>{r.thin ? `Poucas partidas aqui: ${both ? 'nos dois atos' : 'no ato'}, ${score(r.best)} com ele` : `${score(r.best)} aqui · ACS ${fmt(r.best.acs, 0)}`}</span>
              {(r.second || r.bad) && <span className="muted">{r.second && <>Outra opção: {r.second.n} ({score(r.second)}). </>}{r.bad && <>Evite <b className="l">{r.bad.n}</b> ({score(r.bad)}).</>}</span>}
            </div>
            {n > 0 && <a className="pick-lu" href={`#/lineups?agente=${slug(r.best.n)}&mapa=${slug(map)}`}>{plural(n, 'lineup', 'lineups')} →</a>}
          </div>
        );
      })}
      {combos.length > 0 && <><h3 className="mini-h">Juntos, o que já deu certo aqui</h3><ul className="pick-combos">{combos.map(o => <li key={o.k}><span>{o.k.split('|').map(x => { const [id, a] = x.split(':'); return <Face key={id} n={a} title={`${nickOf(id)} de ${a}`} />; })}</span><em>{o.k.split('|').map(x => x.split(':')[1]).join(' + ')}</em><b className={o.w * 2 >= o.n ? 'w' : 'l'}>{score({ ...o, l: o.n - o.w - o.t })}</b></li>)}</ul></>}
      {s.length > 0 && <div className="pick-sides"><span data-tip="Rounds vencidos atacando"><small>Ataque</small><b className={tone(side('atk'))}>{fmt(side('atk'), 0)}%</b></span><span data-tip="Rounds vencidos defendendo"><small>Defesa</small><b className={tone(side('def'))}>{fmt(side('def'), 0)}%</b></span></div>}
    </Reveal>
  );
}

export default function Maps({ squad, slug: cur, filter, onFilter }) {
  const ctx = squad.ctx;
  const list = useMemo(() => select(squad.matches, filter, ctx), [squad, filter]);
  const map = squad.matches.find(m => slug(m.map) === cur)?.map || (() => { const g = {}; list.forEach(m => { g[m.map] = (g[m.map] || 0) + 1; }); return Object.entries(g).sort((a, b) => b[1] - a[1])[0]?.[0] || squad.matches[0].map; })();
  // Mapa ainda não jogado no ato que acabou de começar: a tela mostra o ato passado, e avisa.
  const { here, past, pre, both } = useMemo(() => {
    const on = l => l.filter(m => m.map === map), now = on(list);
    const old = filter.period === 'ato' && squad.prevAct && (!now.length || (thin(squad) && now.length < 8)) ? on(select(squad.matches, { ...filter, period: 'prev' }, ctx)) : [];
    return { here: now.length ? now : old, past: !now.length && old.length > 0, pre: [...now, ...old], both: old.length > 0 };
  }, [squad, filter, list, map]);
  const form = filter.form, base = form === 'all' ? IDS : form.split('+');
  const [who, setWho] = useState(null), [kind, setKind] = useState('d'), [side, setSide] = useState('all'), [when, setWhen] = useState('all'), [focus, setFocus] = useState(null);
  const ids = base.filter(id => here.some(m => m.p[id])), sel = who?.filter(id => ids.includes(id)).length ? who.filter(id => ids.includes(id)) : ids;
  const [ev, setEv] = useState(null), [err, setErr] = useState(false);
  useEffect(() => { let on = true; setErr(false); loadMapEvents(slug(map), squad.updatedAt).then(d => on && setEv(d)).catch(() => on && setErr(true)); setFocus(null); return () => { on = false; }; }, [map, squad.updatedAt]);
  const ready = ev && ev.map === map;
  const points = useMemo(() => (ready ? events(ev, here, sel, kind, side, when) : []), [ev, here, sel.join(), kind, side, when, ready]);
  const kills = useMemo(() => (ready && kind === 'd' ? events(ev, here, sel, 'k', side, when) : []), [ev, here, sel.join(), kind, side, when, ready]);
  const games = Object.fromEntries(IDS.map(id => [id, here.filter(m => m.p[id] && ev?.m[m.id]?.[id]).length]));
  const toggle = id => { const next = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id]; setWho(next.length ? IDS.filter(x => next.includes(x)) : [id]); };
  const notes = ready ? insights(ev, points, sel, games, kind, map) : [];
  return (
    <Page className="mp">
      <PageHead eyebrow="Mapas · onde cada um morre e o que escolher" a="CAMPO" b="DE BATALHA" />
      <Strip squad={squad} list={list} cur={map} />
      <FilterBar squad={squad} filter={filter} onChange={onFilter} note={plural(here.length, `partida na ${map}`, `partidas na ${map}`)} />
      {past && <p className="act-note is-wide">{form === 'all' ? 'Vocês ainda não jogaram' : `${formName(form)} ainda não jogaram`} a {map} no {actLabel(squad.act)}: estes são os números do {actLabel(squad.prevAct)}.</p>}
      {!here.length ? <Empty onClear={() => onFilter({ period: 'ato', form: 'all' })}>{form === 'all' ? 'Vocês não jogaram' : `${formName(form)} não jogaram`} a {map} nesse recorte.</Empty> : (
        <div className="grid">
          <Reveal className="span-7 mp-heat">
            <PanelHead title={kind === 'k' ? 'De onde vocês matam' : 'Onde vocês morrem'} hint={`${plural(points.length, ...WORDS[kind])} em ${plural(here.length, 'partida', 'partidas')}`} />
            <div className="heat-ctl">
              <div className="whos" role="group" aria-label="Jogadores">{ids.map(id => <button key={id} type="button" className={sel.includes(id) ? 'on' : ''} aria-pressed={sel.includes(id)} style={{ '--pc': colorOf(id) }} onClick={() => toggle(id)}><i />{nickOf(id)}</button>)}</div>
              <Seg label="O que mostrar" value={kind} options={KINDS} onChange={setKind} />
              <Seg label="Lado" value={side} options={SIDES} onChange={setSide} />
              <Seg label="Momento do round" value={when} options={WHEN} onChange={setWhen} />
            </div>
            {err ? <p className="muted">Não consegui carregar o mapa. Toque em ↻ para tentar de novo.</p> : !ready ? <div className="heat-skel" /> : ev.g || ev.mini ? <Heat ev={ev} points={points} ids={sel} games={games} focus={focus} onFocus={setFocus} /> : <p className="muted">A {map} acabou de entrar no jogo e ainda não tem desenho. Ele aparece sozinho numa das próximas atualizações.</p>}
            {ready && !ev.mini && ev.g > 0 && ev.g < 12 && <p className="note">Mapa novo por aqui: o contorno se completa sozinho conforme vocês jogam nele.</p>}
            <p className="note">Quanto mais forte a mancha, {kind === 'k' ? 'mais abates' : 'mais mortes'}{sel.length > 1 ? `; a cor é de quem mais ${kind === 'k' ? 'mata' : 'morre'} ali, contando por partida` : ''}. Passe o mouse ou toque num lugar para ver os números.</p>
          </Reveal>
          <Picks squad={squad} list={pre} map={map} form={form} both={both} />
          <Reveal className="span-12">
            <PanelHead title={kind === 'k' ? 'De onde cada um mata mais' : 'Quem morre mais em cada lugar'} hint="toque num lugar para marcar no mapa" />
            {notes.length > 0 && <ul className="mp-notes">{notes.map(n => <li key={n.id} style={{ '--pc': n.id === 'cmp' ? 'var(--muted)' : colorOf(n.id) }}>{n.text}</li>)}</ul>}
            {ready && (!ev.c.length ? <p className="muted">Os nomes dos lugares da {map} ainda não chegaram. Eles entram sozinhos numa das próximas atualizações.</p> : points.length ? <Regions ev={ev} points={points} kills={kills} ids={sel} games={games} kind={kind} focus={focus} onFocus={setFocus} /> : <p className="muted">Nada com essa combinação de lado e momento.</p>)}
          </Reveal>
        </div>
      )}
    </Page>
  );
}

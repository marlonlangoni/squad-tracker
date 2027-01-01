// Retrospectiva do ato: transforma as partidas em uma sequência de quadros. Cada quadro é só dado, e a mesma
// descrição vira a tela (Retro.jsx) e a imagem para mandar no grupo (drawSlide em Retro.jsx).
import { TITLES, actLabel, fmt, rName, rankPT, standings } from './data.js';
import { aceOf, aggregate, div } from './agg.js';
import { DUOS, IDS, TRIO, eloChange, fairRate, formOf, sessions, together } from './matches.js';
import { acsOf, comeback } from './moments.js';
import { colorOf, dayMonth, formName, hoursOf, nickOf, nightDay, plural, sign } from './parts.jsx';

const wlt = l => { const r = l.map(m => m.p[together(m)[0]].res); const w = r.filter(x => x === 'W').length, d = r.filter(x => x === 'L').length; return { w, l: d, t: r.length - w - d, n: r.length }; };
const rec = o => `${o.w}V ${o.l}D`;

// Atos com partidas bastantes e em qual deles a retrospectiva abre: enquanto o novo tem poucas, no que acabou.
export function retroActs(squad) {
  const n = {}; for (const m of squad.matches) n[m.act] = (n[m.act] || 0) + 1;
  const acts = [squad.act, squad.prevAct].filter(a => n[a] >= 10);
  return { acts, open: acts.length > 1 && n[acts[0]] < 40 ? acts[1] : acts[0] };
}

export function slides(squad, view, act) {
  const ms = squad.matches.filter(m => m.act === act), out = [], on = squad.act === act && !squad.next;
  if (ms.length < 10) return [];
  const ids = IDS.filter(id => ms.some(m => m.p[id])), all = wlt(ms), nights = sessions(ms), time = ms.reduce((t, m) => t + m.len, 0), days = new Set(ms.map(m => nightDay(m.at))).size;
  const row = (id, value, sub, x = {}) => ({ id, name: nickOf(id), color: colorOf(id), value, sub, ...x });
  const count = f => Object.fromEntries(ids.map(id => [id, ms.reduce((t, m) => t + (m.p[id] ? f(m.p[id], m) || 0 : 0), 0)]));
  const byMap = (() => { const g = {}; for (const m of ms) (g[m.map] ||= []).push(m); return Object.entries(g).map(([n, l]) => ({ name: n, ...wlt(l) })).filter(o => o.n >= 5).map(o => ({ ...o, fair: fairRate(o.w, o.n, o.t) })).sort((a, b) => b.fair - a.fair); })();

  out.push({ k: 'capa', eyebrow: on ? 'Retrospectiva, até agora' : 'Retrospectiva', title: actLabel(act), big: fmt(ms.length), label: 'partidas do squad', text: `${hoursOf(time)} de jogo em ${days} dias, de ${dayMonth(ms[ms.length - 1].at)} a ${dayMonth(ms[0].at)}.`, map: byMap[0]?.name,
    rows: ids.map(id => { const o = aggregate(ms, id).s; return row(id, String(o.matchesPlayed), `${o.matchesWon}V ${o.matchesLost}D · ${fmt(o.matchesWinPct)}%`); }) });

  const elo = ids.map(id => [id, eloChange(ms, id), Math.max(...ms.map(m => m.p[id]?.elo ?? -1))]).filter(x => x[1]);
  if (elo.length) { const top = [...elo].sort((a, b) => b[1].diff - a[1].diff)[0]; out.push({ k: 'elo', eyebrow: 'O caminho de cada um', title: top[1].diff > 0 ? 'A escalada' : 'Elo suado', text: top[1].diff > 0 ? `${nickOf(top[0])} foi quem mais subiu: ${fmt(top[1].diff)} RR.` : 'Foi um ato para segurar o elo.', agentOf: top[0], map: byMap[1]?.name,
    rows: elo.map(([id, e, peak]) => row(id, sign(e.diff), `${rankPT(rName(e.from / 100))} → ${rankPT(rName(e.to / 100))} · topo ${rankPT(rName(peak / 100))}`, { unit: 'RR', tone: e.diff >= 0 ? 'w' : 'l', rank: rName(e.to / 100) })) }); }

  const nightRows = n => n.ids.map(id => { const e = eloChange(n.ms, id), s = aggregate(n.ms, id).s; return row(id, e ? sign(e.diff) : rec({ w: s.matchesWon, l: s.matchesLost }), `ACS ${fmt(s.scorePerRound)} · K/D ${fmt(s.kDRatio, 2)}`, { unit: e ? 'RR' : '', tone: e ? (e.diff >= 0 ? 'w' : 'l') : '' }); });
  const ranked = nights.filter(n => n.ms.length >= 4).map(night => ({ night, ...wlt(night.ms) })).map(o => ({ ...o, s: o.w - o.l + div(o.w, o.n) }));
  if (ranked.length > 3) {
    const best = [...ranked].sort((a, b) => b.s - a.s)[0], bad = [...ranked].sort((a, b) => a.s - b.s)[0], mapOf = o => o.night.ms[0].map;
    out.push({ k: 'noite', eyebrow: 'Deu tudo certo', title: `Noite de ${nightDay(best.night.at)}`, big: rec(best), label: `${formName(best.night.ids.join('+'))} na melhor noite do ato`, map: mapOf(best), rows: nightRows(best.night), href: `#/noites/${best.night.id}`, tone: 'w' });
    out.push({ k: 'ruim', eyebrow: 'Vamos fingir que não aconteceu', title: `Noite de ${nightDay(bad.night.at)}`, big: rec(bad), label: 'a noite para esquecer', map: mapOf(bad), rows: nightRows(bad.night), href: `#/noites/${bad.night.id}`, tone: 'l' });
  }

  if (byMap.length > 2) { const a = byMap[0], z = byMap[byMap.length - 1]; out.push({ k: 'mapas', eyebrow: 'A casa de vocês', title: a.name, big: `${fmt(div(a.w, a.n) * 100)}%`, label: `de vitórias, ${rec(a)}`, text: `Já na ${z.name} a história foi outra: ${rec(z)}.`, map: a.name,
    rows: byMap.slice(1, -1).slice(0, 3).map(o => ({ name: o.name, color: '#8d95a8', value: `${fmt(div(o.w, o.n) * 100)}%`, sub: rec(o), tone: o.w >= o.l ? 'w' : 'l' })).concat({ name: z.name, color: '#ff5d6c', value: `${fmt(div(z.w, z.n) * 100)}%`, sub: rec(z), tone: 'l' }) }); }

  const agents = ids.map(id => { const g = {}; for (const m of ms) { const s = m.p[id]; if (s) (g[s.agent] ||= []).push(s); } return [id, Object.entries(g).map(([n, l]) => { const w = l.filter(s => s.res === 'W').length, t = l.filter(s => s.res === 'T').length; return { n, m: l.length, w, l: l.length - w - t, acs: div(l.reduce((a, s) => a + s.score, 0), l.reduce((a, s) => a + s.rounds, 0)), fair: fairRate(w, l.length, t) }; }).filter(a => a.m >= 5).sort((a, b) => b.fair - a.fair || b.m - a.m)[0]]; }).filter(x => x[1]);
  if (agents.length) { const top = [...agents].sort((a, b) => b[1].fair - a[1].fair)[0]; out.push({ k: 'agentes', eyebrow: 'O par perfeito', title: 'Agente do ato', text: `${nickOf(top[0])} de ${top[1].n} foi a aposta mais segura do squad.`, agent: top[1].n, map: byMap[2]?.name,
    rows: agents.map(([id, a]) => row(id, a.n, `${rec(a)} · ACS ${fmt(a.acs)}`, { face: a.n })) }); }

  const life = ids.map(id => [id, ms.filter(m => m.p[id]).sort((a, b) => acsOf(b.p[id]) - acsOf(a.p[id]))[0]]), hero = [...life].sort((a, b) => acsOf(b[1].p[b[0]]) - acsOf(a[1].p[a[0]]))[0];
  out.push({ k: 'vida', eyebrow: 'Mão quente', title: 'A partida da vida', text: `${nickOf(hero[0])} na ${hero[1].map}: ninguém fez mais num jogo só.`, agent: hero[1].p[hero[0]].agent, map: hero[1].map, href: `#/partida/${hero[1].id}`,
    rows: life.map(([id, m]) => { const s = m.p[id]; return row(id, `${s.k}/${s.d}/${s.a}`, `${s.agent} na ${m.map}, ${dayMonth(m.at)} · ACS ${fmt(acsOf(s))}`, { face: s.agent }); }) });

  const back = ms.map(m => ({ m, c: comeback(m, together(m)[0]) })).filter(x => x.c).sort((a, b) => b.c.gap - a.c.gap)[0];
  if (back) { const s = back.m.p[together(back.m)[0]]; out.push({ k: 'virada', eyebrow: `${back.m.map}, ${dayMonth(back.m.at)}`, title: 'A virada', big: `${back.c.from[0]}:${back.c.from[1]}`, label: `virou ${s.us}:${s.them}`, text: `Estavam ${back.c.gap} rounds atrás e venceram.`, map: back.m.map, href: `#/partida/${back.m.id}`, tone: 'w', rows: together(back.m).map(id => { const q = back.m.p[id]; return row(id, `${q.k}/${q.d}/${q.a}`, `${q.agent} · ACS ${fmt(acsOf(q))}`, { face: q.agent }); }) }); }

  const forms = [...DUOS, TRIO].map(f => ({ f, ...wlt(ms.filter(m => formOf(m) === f)) })).filter(o => o.n >= 5).map(o => ({ ...o, fair: fairRate(o.w, o.n, o.t) })).sort((a, b) => b.fair - a.fair);
  if (forms.length) { const a = forms[0]; out.push({ k: 'juntos', eyebrow: 'Melhor formação', title: formName(a.f), big: `${fmt(div(a.w, a.n) * 100)}%`, label: `de vitórias, ${rec(a)}`, map: byMap[3]?.name || byMap[0]?.name, href: `#/juntos/${a.f}`, rows: forms.slice(1).map(o => ({ name: formName(o.f), color: '#8d95a8', value: `${fmt(div(o.w, o.n) * 100)}%`, sub: `${rec(o)} em ${plural(o.n, 'partida', 'partidas')}`, tone: o.w >= o.l ? 'w' : 'l' })) }); }

  const ace = count(aceOf), cl = count(s => s.cw.reduce((a, b) => a + b, 0)), mvp = count(s => s.place === 1), sum = o => Object.values(o).reduce((a, b) => a + b, 0);
  out.push({ k: 'feitos', eyebrow: 'Rounds para o replay', title: 'Os feitos', big: fmt(sum(cl)), label: 'clutches vencidos pelo squad', map: byMap[1]?.name, rows: ids.map(id => row(id, fmt(cl[id]), `${plural(ace[id], 'ace', 'aces')} · melhor da partida em ${mvp[id]}`, { unit: 'clutches' })) });

  const { byKey } = standings(view.players), prize = Object.fromEntries(ids.map(id => [id, TITLES.filter(t => byKey[t.k]?.[0]?.id === id)]));
  if (view.players.length > 1) out.push({ k: 'premios', eyebrow: 'E os prêmios vão para', title: 'Os títulos', map: byMap[0]?.name, rows: ids.filter(id => prize[id].length).map(id => row(id, prize[id][0].t, prize[id].slice(1, 4).map(t => t.t).join(', ') || prize[id][0].why)) });

  out.push({ k: 'fim', eyebrow: on ? 'O ato ainda não acabou' : 'Fim de ato', title: on ? 'Dá tempo' : 'Até o próximo', big: `${fmt(div(all.w, all.n) * 100)}%`, label: `de vitórias: ${rec(all)}${all.t ? ` ${all.t}E` : ''}`, map: byMap[0]?.name, last: true,
    rows: elo.map(([id, e]) => row(id, rankPT(rName(e.to / 100)), `${sign(e.diff)} RR no ato`, { rank: rName(e.to / 100), tone: '' })) });
  return out;
}

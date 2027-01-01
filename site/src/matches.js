// Partidas do squad no navegador: filtros (período e formação), noites, agente em alta e comparação com a sala.
import { aggregate, groupStats, recentRow, rrStats, div, r1 } from './agg.js';

const BASE = import.meta.env.BASE_URL;
const DAY = 864e5;
export const IDS = ['l4', 'mt', 'sd'];

let loaded = null;
export async function loadMatches(version) {
  if (loaded && loaded.v === version) return loaded.m;
  const r = await fetch(`${BASE}partidas.json?v=${encodeURIComponent(version || '')}`);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const { m } = await r.json();
  realRR(m);
  loaded = { v: version, m };
  return m;
}
// RR que mudou de verdade em cada partida (s.de) e o elo de antes dela (s.eb). A API manda em s.rr a perda cheia mesmo
// quando a proteção segura a queda em 0 RR, e numa promoção o jogo completa até 10 RR: por isso a soma do rr não bate
// com o elo. Aqui vale a diferença entre o elo depois desta partida e o da anterior.
function realRR(ms) {
  const prev = {};
  for (const m of [...ms].reverse()) for (const id of IDS) {
    const s = m.p[id]; if (!s) continue;
    if (s.elo != null && s.rr != null) {
      const was = prev[id], gap = was == null ? 0 : s.elo - s.rr - was;
      // Só confia no elo anterior se a diferença couber nesses dois casos; senão há partida sem registro no meio.
      s.eb = was != null && Math.abs(gap) <= 35 && (gap === 0 || s.elo % 100 <= 10 || gap > 0) ? was : s.elo - s.rr;
      s.de = s.elo - s.eb;
    }
    prev[id] = s.elo ?? null;
  }
}
const mapCache = {};
export function loadMapEvents(slug, version) {
  return (mapCache[slug + version] ||= fetch(`${BASE}mapas/${slug}.json?v=${encodeURIComponent(version || '')}`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).catch(e => { delete mapCache[slug + version]; throw e; }));
}

/* ---------- formação: quem do squad estava no mesmo time ---------- */
// Se caíram em times diferentes, vale o grupo maior.
export const together = m => { const g = {}; for (const id of IDS) if (m.p[id]) (g[m.p[id].team] ||= []).push(id); return Object.values(g).sort((a, b) => b.length - a.length)[0] || []; };
export const formOf = m => together(m).join('+');
export const TRIO = IDS.join('+');
export const DUOS = ['l4+mt', 'l4+sd', 'mt+sd'];

export const DEFAULT_FILTER = { period: 'ato', form: 'all' };
export const isDefault = f => !f || (f.period === 'ato' && f.form === 'all');

const inForm = (m, form, id) => {
  if (form === 'all') return true;
  if (form === 'solo') return !!id && !!m.p[id] && !IDS.some(o => o !== id && m.p[o] && m.p[o].team === m.p[id].team);
  return formOf(m) === form && (!id || form.split('+').includes(id));
};
// Partidas de um recorte, da mais nova para a mais antiga. Com id, só as que esse jogador jogou.
export function select(ms, f, ctx, id) {
  const now = ctx.now ?? Date.now();
  const l = ms.filter(m => (!id || m.p[id]) && inForm(m, f.form, id) && (
    f.period === 'ato' ? m.act === ctx.act : f.period === 'prev' ? m.act === ctx.prev
      : f.period === '7' || f.period === '30' ? Date.parse(m.at) >= now - +f.period * DAY : true));
  return f.period === 'u20' ? l.slice(0, 20) : l;
}

/* ---------- comparação com a sala ---------- */
// lp de cada partida = quantos % dos outros 9 jogadores ele superou em [acs, kd, adr, dd, hs, kast].
export const LP = ['acs', 'kd', 'adr', 'dd', 'hs', 'kast'];
export function lobby(list, id) {
  const l = list.map(m => m.p[id]?.lp).filter(Boolean);
  if (!l.length) return null;
  const o = Object.fromEntries(LP.map((k, i) => [k, l.reduce((t, x) => t + x[i], 0) / l.length]));
  o.all = LP.reduce((t, k) => t + o[k], 0) / LP.length; o.n = l.length;
  return o;
}

/* ---------- um jogador, no mesmo formato de squad-data.json, feito de uma lista de partidas ---------- */
export function playerFrom(id, list, live, info) {
  const { s, ms } = aggregate(list, id);
  if (!ms.length) return null;
  const role = a => info[a]?.r, wpn = {};
  for (const { s: x } of ms) {
    for (const [n, k] of Object.entries(x.wpn || {})) (wpn[n] ||= { n, k: 0, t: [0, 0, 0] }).k += k;
    for (const [n, h] of Object.entries(x.wh || {})) { const w = (wpn[n] ||= { n, k: 0, t: [0, 0, 0] }); h.forEach((v, i) => { w.t[i] += v; }); }
  }
  const pick = ({ n, m, wr, kd, adr, acs }) => ({ n, m, wr, kd: Math.round(kd * 100) / 100, adr, acs });
  const agents = groupStats(ms, x => x.agent);
  return {
    rank: live.rank, lastRank: live.lastRank, need: live.need, shields: live.shields, peak: live.peak, peakAct: live.peakAct, level: live.level, act: live.act, history: live.history,
    playtime: Math.round(s.timePlayed / 3600), s, agentCount: agents.length,
    agents: agents.slice(0, 6).map(a => ({ ...pick(a), r: role(a.n), c: info[a.n]?.c })),
    roles: groupStats(ms, x => role(x.agent)).map(({ n, m, wr, kd }) => ({ n, m, wr, kd: Math.round(kd * 100) / 100 })),
    maps: groupStats(ms, (x, m) => m.map).map(({ n, wr, w, l }) => ({ n, wr, w, l })).sort((a, b) => b.wr - a.wr),
    weapons: Object.values(wpn).filter(w => w.k).sort((a, b) => b.k - a.k).slice(0, 3).map(({ n, k, t }) => { const h = t[0] + t[1] + t[2]; return h >= 20 ? { n, k, h: Math.round(t[0] / h * 100), b: Math.round(t[1] / h * 100), l: Math.round(t[2] / h * 100) } : { n, k }; }),
    recent: ms.slice(0, 20).map(({ m }) => recentRow(m, id)),
    rr: rrStats(ms, live.rr?.now ?? null),
  };
}

/* ---------- agente em alta: o que mais rendeu nos últimos dias de cada um ---------- */
// Conta os 14 dias até a última partida dele (quem está ausente fica com os últimos dias em que jogou), com no mínimo
// 15 partidas para ter o que comparar. Nota = metade vitórias, metade desempenho na sala; 3 partidas no mínimo por agente.
export function hotAgent(ms, id) {
  const mine = ms.filter(m => m.p[id]);
  if (!mine.length) return null;
  const end = Date.parse(mine[0].at), win = mine.filter(m => end - Date.parse(m.at) <= 14 * DAY), list = win.length >= 15 ? win : mine.slice(0, 20);
  const g = {};
  for (const m of list) { const s = m.p[id]; (g[s.agent] ||= []).push(m); }
  const all = Object.entries(g).map(([n, l]) => {
    const w = l.filter(m => m.p[id].res === 'W').length, d = l.filter(m => m.p[id].res === 'L').length, lb = lobby(l, id);
    const sum = k => l.reduce((t, m) => t + m.p[id][k], 0);
    return { n, m: l.length, w, l: d, kd: div(sum('k'), sum('d') || 1), acs: div(sum('score'), sum('rounds')), imp: lb?.all ?? null, nota: 50 * div(w + (l.length - w - d) / 2 + 1.5, l.length + 3) + 0.5 * (lb?.all ?? 50) };
  });
  const ok = all.filter(a => a.m >= 3), best = (ok.length ? ok : all).sort((a, b) => b.nota - a.nota || b.m - a.m)[0];
  return { ...best, days: Math.max(1, Math.round((end - Date.parse(list[list.length - 1].at)) / DAY)), of: list.length, until: mine[0].at, list: all.sort((a, b) => b.nota - a.nota) };
}

/* ---------- noites: partidas em sequência, com até 90 minutos entre uma e outra ---------- */
export function sessions(ms, gapMin = 90) {
  const out = []; let end = -Infinity;
  for (const m of [...ms].sort((a, b) => a.at.localeCompare(b.at))) {
    const t = Date.parse(m.at);
    if (t - end > gapMin * 6e4) out.push([]);
    out[out.length - 1].push(m); end = t + m.len;
  }
  return out.reverse().map(list => {
    const last = list[list.length - 1], ids = IDS.filter(id => list.some(m => m.p[id]));
    return { id: list[0].id, at: list[0].at, end: new Date(Date.parse(last.at) + last.len).toISOString(), ms: list, ids };
  });
}
export const resOf = (m, id) => (id ? m.p[id] : m.p[together(m)[0]]).res;

// Variação de elo numa sequência de partidas: do elo de antes da primeira ao de depois da última.
export function eloChange(list, id) {
  const l = [...list].sort((a, b) => a.at.localeCompare(b.at)).map(m => m.p[id]).filter(s => s?.elo != null);
  return l.length ? { from: l[0].eb, to: l[l.length - 1].elo, diff: l[l.length - 1].elo - l[0].eb, n: l.length } : null;
}

// Sequência atual de vitórias ou derrotas (empate interrompe).
export function streak(ms, id) {
  let n = 0, k = null;
  for (const m of ms) { const s = m.p[id]; if (!s) continue; if (s.res === 'T') break; if (k == null) k = s.res; if (s.res !== k) break; n++; }
  return { n, k };
}

// Nota para comparar agentes e composições com poucas partidas: puxa para 50% quem tem amostra pequena.
export const fairRate = (w, n, t = 0, k = 3) => div(w + t / 2 + k / 2, n + k) * 100;
export const pct = (a, b) => r1(div(a, b) * 100);
export const daysSince = iso => Math.floor((Date.now() - Date.parse(iso)) / DAY);

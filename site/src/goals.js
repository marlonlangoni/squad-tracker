// Metas da semana. Nada fica guardado: cada semana é recalculada do histórico, só com as partidas de antes dela.
// O alvo é um número que a própria pessoa já alcançou em 4 de cada 10 sequências de 8 partidas: puxado, mas possível.
import { aggregate, div } from './agg.js';
import { DUOS, IDS, TRIO, formOf } from './matches.js';
import { roundsOf } from './moments.js';

const H = 36e5, WEEK = 7 * 24 * H, WIN = 8;
export const MIN_WEEK = 5; // partidas na semana para a meta valer
// A semana vai de segunda 6h a segunda 6h em Brasília: a madrugada de domingo ainda é da semana anterior.
export function weekStart(t) {
  const d = new Date(t - 9 * H), dow = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow) + 9 * H;
}

const sum = (l, f) => l.reduce((t, x) => t + (f(x) || 0), 0);
// k: chave, l: nome, v: valor numa lista de partidas, low: menor é melhor, step: arredondamento do alvo, tip: como chegar lá.
export const GOALS = {
  hs: { l: 'HS%', u: '%', d: 1, step: 0.5, v: (l, id) => aggregate(l, id).s.headshotsPercentage, t: x => `Acertar ${x} dos tiros na cabeça`, tip: 'Mira na altura da cabeça o tempo todo. 10 minutos de Range antes de jogar e menos spray em distância longa.' },
  kd: { l: 'K/D', u: '', d: 2, step: 0.05, v: (l, id) => aggregate(l, id).s.kDRatio, t: x => `Manter o K/D em ${x}`, tip: 'Jogue os duelos com vantagem: busque trades e reposicione depois de cada abate.' },
  adr: { l: 'ADR', u: '', d: 0, step: 5, v: (l, id) => aggregate(l, id).s.damagePerRound, t: x => `Causar ${x} de dano por round`, tip: 'Participe mais dos confrontos: use utilitária para dano e não fique tempo demais em ângulo sem ação.' },
  acs: { l: 'ACS', u: '', d: 0, step: 5, v: (l, id) => aggregate(l, id).s.scorePerRound, t: x => `Fazer ${x} de ACS`, tip: 'Mais impacto por round: abates em momentos-chave, assistências com utilitária e presença nos retakes.' },
  kast: { l: 'KAST', u: '%', d: 0, step: 1, v: (l, id) => aggregate(l, id).s.kAST, t: x => `Participar de ${x} dos rounds (KAST)`, tip: 'Seja útil todo round: jogue perto do time para ser trocado e use utilitária que gera assistência.' },
  fdpr: { l: 'Primeira morte', u: '%', d: 1, step: 0.5, low: true, v: (l, id) => aggregate(l, id).s.firstDeathsPerRound * 100, t: x => `Ser o primeiro a morrer em no máximo ${x} dos rounds`, tip: 'Não pegue o primeiro peek sem informação e jogue o começo do round mais recuado.' },
  traded: { l: 'Mortes trocadas', u: '%', d: 0, step: 1, v: (l, id) => { const s = aggregate(l, id).s; return div(s.traded, s.deaths) * 100; }, t: x => `Ter ${x} das mortes trocadas`, tip: 'Entre com alguém logo atrás: se cair, o abate volta em seguida. Nada de avançar sozinho.' },
  rr: { l: 'RR na semana', u: '', d: 0, step: 5, plus: true, v: (l, id) => { const q = l.filter(m => m.p[id].de != null); return q.length ? sum(q, m => m.p[id].de) : null; }, t: x => `Fechar a semana com ${x} RR`, tip: 'Parar depois de duas derrotas seguidas costuma proteger mais RR do que tentar recuperar na mesma noite.' },
  // da dupla ou do trio
  win: { l: 'Vitórias juntos', u: '%', d: 0, step: 1, v: (l, ids) => div(sum(l, m => m.p[ids[0]].res === 'W'), l.length) * 100, t: x => `Vencer ${x} das partidas juntos`, tip: 'Comecem pelos mapas em que vocês vão melhor e fechem a composição antes de travar os agentes.' },
  duo: { l: 'Trocas entre vocês', u: '', d: 1, step: 0.1, v: (l, ids) => { const q = l.filter(m => m.p[ids[0]].tb); let n = 0; for (const m of q) for (const v of ids) for (const a of ids) if (a !== v) n += m.p[v].tb[IDS.indexOf(a) + 1]; return q.length ? n / q.length : null; }, t: x => `Vingar um ao outro ${x} vezes por partida`, tip: 'Combinem quem entra primeiro e quem vem colado. A troca vale até 3 segundos depois da morte.' },
  pistol: { l: 'Pistols', u: '%', d: 0, step: 5, v: (l, ids) => { const r = l.flatMap(m => { const q = roundsOf(m, ids[0]); return [q[0], q[12]].filter(Boolean); }); return r.length ? (r.filter(x => x.won).length / r.length) * 100 : null; }, t: x => `Vencer ${x} dos rounds de pistol`, tip: 'Pistol ganho costuma virar dois ou três rounds: combinem o plano dos dois pistols antes da partida.' },
};
const SOLO = [['hs', 'kd', 'adr', 'acs'], ['kast', 'fdpr', 'traded'], ['rr']], LPI = { acs: 0, kd: 1, adr: 2, hs: 4 };

const quantile = (xs, q) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.round(q * (s.length - 1)))] : null; };
const cut = (k, v) => { const p = 10 ** GOALS[k].d; return Math.round(v * p + 1e-6) / p; }; // mesmo arredondamento do número na tela
// Alvo de uma métrica com o que foi jogado antes da semana (da mais nova para a mais antiga).
function target(k, past, who) {
  const g = GOALS[k], vals = [];
  for (let i = 0; i + WIN <= past.length && i < 60; i += 2) { const v = g.v(past.slice(i, i + WIN), who); if (v != null && !Number.isNaN(v)) vals.push(v); }
  if (vals.length < 5) return null;
  const base = quantile(vals, 0.5); let to = quantile(vals, g.low ? 0.4 : 0.6);
  to = g.low ? Math.floor(to / g.step) * g.step : Math.ceil(to / g.step) * g.step;
  if (k === 'rr') to = Math.max(20, to);
  // O alvo tem de ficar à frente do normal também no número que aparece na tela.
  const seen = cut(k, base);
  while (g.low ? to >= seen : to <= seen) to += g.low ? -g.step : g.step;
  return { base, to: Math.round(to * 100) / 100 };
}
function measure(k, goal, list, who) {
  const g = GOALS[k], now = list.length ? g.v(list, who) : null;
  const ok = now != null && (g.low ? cut(k, now) <= goal.to : cut(k, now) >= goal.to);
  return { k, ...goal, now, n: list.length, ok, hit: ok && list.length >= MIN_WEEK };
}

// Métrica mais fraca de cada grupo, medida nas 30 partidas de antes. A que foi batida na semana passada dá lugar à próxima.
function pickSolo(past, id, all, prev) {
  const l = past.slice(0, 30), lp = l.map(m => m.p[id].lp).filter(Boolean);
  return SOLO.map((ks, gi) => {
    let order = ks;
    if (gi === 0 && lp.length >= 8) order = [...ks].sort((a, b) => sum(lp, x => x[LPI[a]]) - sum(lp, x => x[LPI[b]]));
    if (gi === 1) {
      const gap = k => { const vs = IDS.filter(o => o !== id).map(o => all[o].slice(0, 30)).filter(x => x.length >= 15).map((x, i) => GOALS[k].v(x, IDS.filter(o => o !== id)[i])), me = GOALS[k].v(l, id), avg = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : me; return ((me - avg) / (Math.abs(avg) || 1)) * (GOALS[k].low ? -1 : 1); };
      order = [...ks].sort((a, b) => gap(a) - gap(b));
    }
    const was = prev?.find(g => ks.includes(g.k));
    if (was && !was.hit) return was.k;                                   // não bateu: continua nela
    return order.find(k => k !== was?.k) || order[0];
  });
}
const pickDuo = prev => { const o = ['duo', 'win', 'pistol'], w = prev?.[0]; return !w ? o[0] : w.hit ? o[(o.indexOf(w.k) + 1) % o.length] : w.k; };

// Todas as semanas, da mais antiga até a atual: [{start, end, now, p: {l4: [meta, …]}, duo: {form, goals}}].
export function weeks(ms, now = Date.now()) {
  if (!ms?.length) return [];
  const cur = weekStart(now), out = [], t = m => Date.parse(m.at); let prev = null;
  for (let w = weekStart(t(ms[ms.length - 1])) + WEEK; w <= cur; w += WEEK) {
    const past = ms.filter(m => t(m) < w), here = ms.filter(m => t(m) >= w && t(m) < w + WEEK);
    const all = Object.fromEntries(IDS.map(id => [id, past.filter(m => m.p[id])])), p = {};
    for (const id of IDS) {
      if (all[id].length < 18) continue;
      const list = here.filter(m => m.p[id]);
      p[id] = pickSolo(all[id], id, all, prev?.p[id]).map(k => { const g = target(k, all[id], id); return g && measure(k, g, list, id); }).filter(Boolean);
    }
    // Dupla ou trio que mais jogou junto nas duas semanas de antes: se alguém está ausente, a meta vai para quem está jogando.
    const near = past.filter(m => t(m) >= w - 2 * WEEK), form = [...DUOS, TRIO].map(f => [f, near.filter(m => formOf(m) === f).length]).sort((a, b) => b[1] - a[1])[0];
    let duo = null;
    if (form?.[1] >= 5) {
      const ids = form[0].split('+'), fp = past.filter(m => formOf(m) === form[0]), k = pickDuo(prev?.duo?.form === form[0] ? prev.duo.goals : null), g = target(k, fp, ids);
      if (g) duo = { form: form[0], goals: [measure(k, g, here.filter(m => formOf(m) === form[0]), ids)] };
    }
    out.push(prev = { start: w, end: w + WEEK, now: w === cur, p, duo, n: here.length });
  }
  return out;
}
export const showGoal = (g, v) => { const m = GOALS[g.k]; return v == null ? '—' : (m.plus && v > 0 ? '+' : '') + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: m.d, maximumFractionDigits: m.d }).replace('-', '−') + m.u; };
// Quanto falta, de 0 a 1, contando do normal da pessoa (base) até o alvo. Meta batida sempre chega à marca do alvo,
// mesmo quando foi o arredondamento da tela que a alcançou.
export const goalBar = g => { const m = GOALS[g.k], dir = m.low ? -1 : 1, gap = Math.abs(g.to - g.base) || 1, lo = g.base - dir * gap * 2, hi = g.to + dir * gap; const at = v => Math.max(0, Math.min(1, (v - lo) / (hi - lo))); return { now: g.now == null ? null : g.ok ? Math.max(at(g.now), at(g.to)) : at(g.now), base: at(g.base), to: at(g.to) }; };

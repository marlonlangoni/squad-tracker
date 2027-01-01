// Contas do app: transforma uma lista de partidas nos números que as telas mostram.
// Usado pela coleta (tools/collect-henrik.mjs, para os números do ato) e pelo site (para qualquer recorte: 7 dias, só o duo…).
// Cada partida é {id, at, map, len, act, p: {l4, mt, sd}}; p[id] é o resumo gravado em match-cache.json.

export const r1 = x => Math.round(x * 10) / 10;
export const r3 = x => Math.round(x * 1000) / 1000;
export const div = (a, b) => (b ? a / b : 0);
// Ace é o round que o jogo anuncia como ace (matou os 5 e o time venceu), igual ao Tracker.gg. Cinco abates num round perdido contam só em k5.
export const aceOf = s => s.ace ?? s.k5;

export function aggregate(list, id) {
  const ms = list.map(m => ({ m, s: m.p[id] })).filter(x => x.s);
  const sum = f => ms.reduce((a, x) => a + (f(x.s, x.m) || 0), 0);
  const n = ms.length;
  const W = sum(s => s.res === 'W'), L = sum(s => s.res === 'L'), T = sum(s => s.res === 'T');
  const R = sum(s => s.rounds), K = sum(s => s.k), D = sum(s => s.d), A = sum(s => s.a);
  const HS = sum(s => s.hs), BS = sum(s => s.bs), LS = sum(s => s.ls);
  const DMG = sum(s => s.dmg), DIN = sum(s => s.dmgIn), SC = sum(s => s.score);
  const FB = sum(s => s.fb), FD = sum(s => s.fd);
  const cw = i => sum(s => s.cw[i]), cl = i => sum(s => s.cl[i]);
  const sideStats = key => {
    const g = f => sum(s => f(s[key]));
    const r = g(x => x.r), d = g(x => x.d);
    return { kd: r3(div(g(x => x.k), d || 1)), win: r1(div(g(x => x.rw), r) * 100), adr: r1(div(g(x => x.dmg), r)), kast: r1(div(g(x => x.kast), r) * 100), fbpr: r3(div(g(x => x.fb), r)), fdpr: r3(div(g(x => x.fd), r)) };
  };
  const atk = sideStats('atk'), def = sideStats('def');
  const s = {
    matchesPlayed: n, matchesWon: W, matchesLost: L, matchesTied: T, matchesWinPct: r3(div(W, n) * 100),
    mVPs: sum(s => s.place === 1), roundsPlayed: R, roundsWinPct: r3(div(sum(s => s.rw), R) * 100),
    scorePerRound: r3(div(SC, R)), kills: K, deaths: D, assists: A,
    killsPerRound: r3(div(K, R)), deathsPerRound: r3(div(D, R)), assistsPerRound: r3(div(A, R)),
    kDRatio: r3(div(K, D || 1)), kDARatio: r3(div(K + A, D || 1)),
    damagePerRound: r3(div(DMG, R)), damageDeltaPerRound: r3(div(DMG - DIN, R)),
    headshotsPercentage: r3(div(HS, HS + BS + LS) * 100), dealtHeadshots: HS, dealtBodyshots: BS, dealtLegshots: LS,
    firstBloods: FB, firstDeaths: FD, firstBloodsPerRound: r3(div(FB, R)), firstDeathsPerRound: r3(div(FD, R)),
    survived: sum(s => s.surv), traded: sum(s => s.traded), tradesAvenger: sum(s => s.avenger),
    kAST: r3(div(sum(s => s.kast), R) * 100), mostKillsInMatch: ms.reduce((a, x) => Math.max(a, x.s.k), 0),
    flawless: sum(s => s.flawless), aces: sum(aceOf),
    clutches: [0, 1, 2, 3, 4].reduce((a, i) => a + cw(i), 0), clutchesLost: [0, 1, 2, 3, 4].reduce((a, i) => a + cl(i), 0),
    ...Object.fromEntries([1, 2, 3, 4, 5].flatMap(k => [[`clutches1v${k}`, cw(k - 1)], [`clutchesLost1v${k}`, cl(k - 1)]])),
    kills3K: sum(s => s.k3), kills4K: sum(s => s.k4), kills5K: sum(s => s.k5),
    esr: r3(div(FB, FB + FD)), plantsPerRound: r3(div(sum(s => s.plants), R)),
    attackKDRatio: atk.kd, attackRoundsWinPct: atk.win, attackDamagePerRound: atk.adr, attackKAST: atk.kast,
    attackFirstBloodsPerRound: atk.fbpr, attackFirstDeathsPerRound: atk.fdpr,
    defenseKDRatio: def.kd, defenseRoundsWinPct: def.win, defenseDamagePerRound: def.adr, defenseKAST: def.kast,
    defenseFirstBloodsPerRound: def.fbpr, defenseFirstDeathsPerRound: def.fdpr,
    timePlayed: Math.round(ms.reduce((a, x) => a + x.m.len, 0) / 1000),
  };
  return { s, ms };
}

// Agrupa por qualquer chave (agente, função, mapa…). ms = [{m, s}], como sai de aggregate().
export function groupStats(ms, keyOf) {
  const g = new Map();
  for (const { s, m } of ms) {
    const k = keyOf(s, m); if (!k) continue;
    const o = g.get(k) || { m: 0, w: 0, l: 0, k: 0, d: 0, dmg: 0, score: 0, r: 0 };
    o.m++; o.w += s.res === 'W'; o.l += s.res === 'L'; o.k += s.k; o.d += s.d; o.dmg += s.dmg; o.score += s.score; o.r += s.rounds;
    g.set(k, o);
  }
  return [...g.entries()].map(([n, o]) => ({ n, ...o, wr: r1(div(o.w, o.m) * 100), kd: r3(div(o.k, o.d || 1)), adr: r1(div(o.dmg, o.r)), acs: r1(div(o.score, o.r)) }))
    .sort((a, b) => b.m - a.m);
}

// RR médio por vitória e por derrota: a diferença entre os dois mostra se o MMR está acima ou abaixo do elo.
// Derrota sem perda (proteção de queda) e empate ficam de fora. ms vem da mais nova para a mais antiga.
export function rrStats(ms, now = null) {
  const avg = xs => (xs.length ? r1(xs.reduce((t, x) => t + x, 0) / xs.length) : null);
  const won = ms.filter(({ s }) => s.res === 'W' && s.rr > 0).map(({ s }) => s.rr);
  const lost = ms.filter(({ s }) => s.res === 'L' && s.rr < 0).map(({ s }) => -s.rr);
  const elo = ms.find(({ s }) => s.elo != null)?.s.elo;
  return { w: avg(won), l: avg(lost), nw: won.length, nl: lost.length, now: now ?? (elo == null ? null : elo % 100) };
}

const ord = n => (n === 1 ? 'MVP' : n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'));
// Linha de "Últimas partidas": [mapa, nós, eles, posição, k, d, a, DDΔ, HS%, ACS, RR, agente, horário, id].
// No site o RR é o que mudou de verdade no elo (s.de); na coleta ainda não há essa conta e vale o que a API manda.
export const recentRow = (m, id) => {
  const x = m.p[id];
  return [m.map, x.us, x.them, ord(x.place), x.k, x.d, x.a, Math.round(div(x.dmg - x.dmgIn, x.rounds)), Math.round(div(x.hs, x.hs + x.bs + x.ls) * 100), Math.round(div(x.score, x.rounds)), x.de ?? x.rr ?? null, x.agent || null, m.at, m.id];
};

// "e9a3" -> "E9: A3";  a partir de 2025 a Riot passou a chamar de V25, V26... ("e10a1" -> "V25: A1")
export function actName(short) {
  const m = /^e(\d+)a(\d+)$/i.exec(short || '');
  if (!m) return short || null;
  const ep = +m[1];
  return ep >= 10 ? `V${ep + 15}: A${m[2]}` : `E${ep}: A${m[2]}`;
}

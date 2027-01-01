// Coleta os dados do squad pela HenrikDev API (https://api.henrikdev.xyz) e grava em raw/
// os mesmos arquivos que a coleta pelo navegador gerava. Depois é só rodar tools/build-data.mjs.
//
// Uso (na pasta do projeto):  node tools/collect-henrik.mjs
// Chave: variável de ambiente HENRIK_API_KEY, ou uma linha HENRIK_API_KEY=... no arquivo .env da raiz.
//
// O que ele grava:
//   raw/profile.json            números do ato, agentes, funções, elo atual e pico
//   raw/overview-<id>.json      mapas, armas e últimas 20 partidas
//   raw/performance-<id>.json   elo de cada ato
//   raw/matches-l4.json         parceiros de time do Marlon
//   raw/agents.json             função e cor de cada agente que vocês já jogaram
//
// Além do resumo, cada partida ganha um detalhe em match-details.json (posições no mapa, rounds, placar da sala) e ajuda
// a desenhar o mapa em map-info.json. Partidas do cache que ainda não têm detalhe são completadas aos poucos.
//
// Cada partida baixada vira um resumo em match-cache.json (vai para o git), assim cada
// execução só baixa as partidas novas.
//
// O que só o Tracker.gg tem e some com esta coleta: percentis ("top 20%") e o Tracker Score.
//
// Ponto de partida do ato (trn-baseline.json): a lista de partidas da Riot não volta até o começo do ato,
// então os números do Tracker.gg de um momento ficam guardados e só as partidas depois dele são somadas.
//   node tools/collect-henrik.mjs --base   grava o squad-data.json atual como ponto de partida
//                                          (use logo depois de uma coleta pelo navegador no Tracker.gg)
// No ato seguinte o ponto de partida deixa de valer e tudo vem da HenrikDev.
import fs from 'node:fs';
import { P, PLATFORM, REGION, SQUAD, get, needKey, readJSON, riotPath, stats, writeJSON } from './henrik.mjs';
import { DETAIL_V, addToGrid, attackers, detail, killsByRound, loadMaps, same, saveLines, TRADE_MS } from './detail.mjs';
import { actName, aggregate, div, groupStats, r1, r3, rrStats } from '../site/src/agg.js';

const MODE = 'competitive';
const BASE_FILE = 'trn-baseline.json';
const MAX_DETAILS = 12; // partidas antigas sem detalhe baixadas por execução, para não estourar o limite da API

/* ---------------- utilitários ---------------- */
/* ---------------- resumo de uma partida ---------------- */
// Guarda só o que o site usa, para cada jogador do squad que estava na partida.
function summarize(m, puuidToId) {
  const meta = m.metadata;
  const players = m.players || [];
  const team = Object.fromEntries(players.map(p => [p.puuid, p.team_id]));
  const byScore = [...players].sort((a, b) => (b.stats?.score || 0) - (a.stats?.score || 0));
  const rounds = m.rounds || [];
  const attacker = attackers(m), killsBy = killsByRound(m);

  const out = {};
  for (const pl of players) {
    const id = puuidToId[pl.puuid];
    if (!id) continue;
    const me = pl.puuid, myTeam = pl.team_id;
    const t = (m.teams || []).find(x => same(x.team_id, myTeam)) || {};
    const ot = (m.teams || []).find(x => !same(x.team_id, myTeam)) || {};
    const us = t.rounds?.won ?? 0, them = t.rounds?.lost ?? ot.rounds?.won ?? 0;
    const st = pl.stats || {};
    const side = () => ({ r: 0, rw: 0, k: 0, d: 0, dmg: 0, kast: 0, fb: 0, fd: 0 });
    const s = {
      agent: pl.agent?.name, team: myTeam, res: us > them ? 'W' : us < them ? 'L' : 'T', us, them,
      place: byScore.findIndex(p => p.puuid === me) + 1,
      score: st.score || 0, k: st.kills || 0, d: st.deaths || 0, a: st.assists || 0,
      hs: st.headshots || 0, bs: st.bodyshots || 0, ls: st.legshots || 0,
      dmg: st.damage?.dealt || 0, dmgIn: st.damage?.received || 0,
      rounds: rounds.length || us + them, rw: 0,
      fb: 0, fd: 0, kast: 0, surv: 0, traded: 0, avenger: 0, plants: 0, flawless: 0,
      k3: 0, k4: 0, k5: 0, cw: [0, 0, 0, 0, 0], cl: [0, 0, 0, 0, 0],
      atk: side(), def: side(), wpn: {},
    };

    rounds.forEach((r, i) => {
      const ks = killsBy[i] || [];
      const won = same(r.winning_team, myTeam);
      const sd = attacker[i] == null ? null : same(attacker[i], myTeam) ? s.atk : s.def;
      const myKills = ks.filter(k => k.killer?.puuid === me && !same(k.victim?.team, myTeam));
      const myDeath = ks.find(k => k.victim?.puuid === me);
      const assisted = ks.some(k => (k.assistants || []).some(a => (a.puuid ?? a.assistant_puuid) === me));
      let traded = false;
      if (myDeath) {
        const killer = myDeath.killer?.puuid;
        traded = ks.some(k => k.victim?.puuid === killer && same(k.killer?.team, myTeam) && k.time_in_round_in_ms >= myDeath.time_in_round_in_ms && k.time_in_round_in_ms - myDeath.time_in_round_in_ms <= TRADE_MS);
      }
      for (const k of myKills) {
        const victim = k.victim?.puuid;
        if (ks.some(x => x.killer?.puuid === victim && same(x.victim?.team, myTeam) && x.victim?.puuid !== me && x.time_in_round_in_ms <= k.time_in_round_in_ms && k.time_in_round_in_ms - x.time_in_round_in_ms <= TRADE_MS)) s.avenger++;
        const w = k.weapon?.name;
        if (w && !/ability|ultimate/i.test(k.weapon?.type || '')) s.wpn[w] = (s.wpn[w] || 0) + 1;
      }
      const first = ks[0];
      const fb = first?.killer?.puuid === me ? 1 : 0, fd = first?.victim?.puuid === me ? 1 : 0;
      const kast = myKills.length || assisted || !myDeath || traded ? 1 : 0;

      // Dano do round, pelos eventos de dano.
      let dmg = 0;
      const rs = (r.stats || []).find(x => x.player?.puuid === me);
      for (const e of rs?.damage_events || []) dmg += e.damage || 0;

      // Clutch: ficou como último vivo do time com inimigo vivo.
      const alive = { mine: players.filter(p => same(p.team_id, myTeam)).map(p => p.puuid), theirs: players.filter(p => !same(p.team_id, myTeam)).map(p => p.puuid) };
      let clutch = 0;
      const check = () => { if (!clutch && alive.mine.length === 1 && alive.mine[0] === me && alive.theirs.length > 0) clutch = Math.min(alive.theirs.length, 5); };
      for (const k of ks) {
        const v = k.victim?.puuid;
        alive.mine = alive.mine.filter(x => x !== v);
        alive.theirs = alive.theirs.filter(x => x !== v);
        check();
      }
      if (clutch) (won ? s.cw : s.cl)[clutch - 1]++;

      const n = myKills.length;
      if (n === 3) s.k3++; else if (n === 4) s.k4++; else if (n >= 5) { s.k5++; s.ace = (s.ace || 0) + (/ace$/i.test(r.ceremony || '') && !/team/i.test(r.ceremony) ? 1 : 0); }
      if (won) s.rw++;
      if (won && !ks.some(k => same(k.victim?.team, myTeam))) s.flawless++;
      if (r.plant?.player?.puuid === me) s.plants++;
      s.fb += fb; s.fd += fd; s.kast += kast; s.surv += myDeath ? 0 : 1; s.traded += traded ? 1 : 0;
      if (sd) { sd.r++; sd.rw += won ? 1 : 0; sd.k += n; sd.d += myDeath ? 1 : 0; sd.dmg += dmg; sd.kast += kast; sd.fb += fb; sd.fd += fd; }
    });
    out[id] = s;
  }

  return {
    id: meta.match_id, at: meta.started_at, season: meta.season?.id, short: meta.season?.short,
    map: meta.map?.name, len: meta.game_length_in_ms || 0, queue: meta.queue?.id || meta.queue?.name, p: out,
  };
}

/* ---------------- papéis e cores dos agentes ---------------- */
async function agentInfo(names, existing) {
  const info = {};
  // Só aceita função com nome (o Tracker.gg já mandou id numérico no lugar, e ele virava uma função à parte).
  Object.assign(info, existing?.agentInfo);
  for (const p of Object.values(existing?.players || {})) for (const a of p.agents || []) if (typeof a.r === 'string' && a.r) info[a.n] = { r: a.r, c: a.c };
  if (names.every(n => info[n])) return info;
  try {
    const j = await (await fetch('https://valorant-api.com/v1/agents?isPlayableCharacter=true')).json();
    for (const a of j.data || []) {
      if (info[a.displayName]) continue;
      const c = (a.backgroundGradientColors || [])[0];
      info[a.displayName] = { r: a.role?.displayName, c: c ? '#' + c.slice(0, 6).toUpperCase() : '#888888' };
    }
  } catch (e) { console.log('   aviso: não consegui buscar os papéis dos agentes:', e.message); }
  return info;
}

/* ---------------- ponto de partida do Tracker.gg ---------------- */
const V = x => (Array.isArray(x) ? x[0] : x);
const SUM_KEYS = ['matchesPlayed', 'matchesWon', 'matchesLost', 'matchesTied', 'mVPs', 'roundsPlayed', 'kills', 'deaths', 'assists',
  'dealtHeadshots', 'dealtBodyshots', 'dealtLegshots', 'firstBloods', 'firstDeaths', 'survived', 'traded', 'tradesAvenger',
  'flawless', 'aces', 'clutches', 'clutchesLost', 'kills3K', 'kills4K', 'kills5K',
  ...[1, 2, 3, 4, 5].flatMap(k => [`clutches1v${k}`, `clutchesLost1v${k}`])];
const ROUND_KEYS = ['scorePerRound', 'damagePerRound', 'damageDeltaPerRound', 'kAST', 'roundsWinPct', 'plantsPerRound',
  ...['attack', 'defense'].flatMap(p => ['KDRatio', 'RoundsWinPct', 'DamagePerRound', 'KAST', 'FirstBloodsPerRound', 'FirstDeathsPerRound'].map(k => p + k))];

// Soma as partidas novas aos números do ponto de partida. Médias por round são ponderadas pelos rounds.
function mergeStats(bs, ns, baseSec) {
  const b = k => V(bs[k]) ?? 0;
  const o = {};
  for (const k of SUM_KEYS) o[k] = b(k) + (ns[k] || 0);
  const Rb = b('roundsPlayed'), Rn = ns.roundsPlayed, R = Rb + Rn;
  for (const k of ROUND_KEYS) o[k] = r3(div(b(k) * Rb + (ns[k] || 0) * Rn, R));
  Object.assign(o, {
    matchesWinPct: r3(div(o.matchesWon, o.matchesPlayed) * 100), mostKillsInMatch: Math.max(b('mostKillsInMatch'), ns.mostKillsInMatch),
    killsPerRound: r3(div(o.kills, R)), deathsPerRound: r3(div(o.deaths, R)), assistsPerRound: r3(div(o.assists, R)),
    kDRatio: r3(div(o.kills, o.deaths || 1)), kDARatio: r3(div(o.kills + o.assists, o.deaths || 1)),
    headshotsPercentage: r3(div(o.dealtHeadshots, o.dealtHeadshots + o.dealtBodyshots + o.dealtLegshots) * 100),
    firstBloodsPerRound: r3(div(o.firstBloods, R)), firstDeathsPerRound: r3(div(o.firstDeaths, R)),
    esr: r3(div(o.firstBloods, o.firstBloods + o.firstDeaths)), timePlayed: baseSec + ns.timePlayed,
  });
  return o;
}
// Junta listas por nome (agentes, funções): partidas somam, médias ponderadas pelas partidas.
function mergeGroups(base, add) {
  const map = new Map((base || []).map(x => [x.n, { ...x }]));
  for (const x of add) {
    const b = map.get(x.n);
    if (!b) { map.set(x.n, { ...x }); continue; }
    const m = b.m + x.m, w = (k, d) => (b[k] == null ? undefined : Math.round(div(b[k] * b.m + x[k] * x.m, m) * 10 ** d) / 10 ** d);
    map.set(x.n, { ...b, m, wr: w('wr', 1), kd: w('kd', 3), adr: w('adr', 1), acs: w('acs', 1) });
  }
  return [...map.values()].sort((x, y) => y.m - x.m);
}
// Elo em número, como a API manda: 100 pontos por divisão, a partir do Ferro 1. Até Ascendente 3 dá para voltar do número para o nome.
const TIERS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant', 'Immortal', 'Radiant'];
const tierIdx = t => { const [n, d] = String(t || '').split(' '), i = TIERS.indexOf(n); return i < 0 ? -1 : n === 'Radiant' ? 24 : i * 3 + (+d || 1) - 1; };
const tierOfElo = e => (typeof e === 'number' && e >= 0 && e < 2100 ? `${TIERS[Math.floor(e / 300)]} ${Math.floor(e / 100) % 3 + 1}` : null);
const actKey = a => { const m = /^(E|V)(\d+):\s*A(\d+)/.exec(a || ''); if (!m) return 0; return m[1] === 'E' ? +m[2] * 10 + +m[3] : 100 + (+m[2] - 25) * 10 + +m[3]; };

if (process.argv.includes('--base')) {
  const d = readJSON('squad-data.json');
  const players = Object.fromEntries(Object.keys(SQUAD).map(id => {
    const p = d.players[id];
    return [id, { s: p.s, playtime: p.playtime, agents: p.agents, agentCount: p.agentCount, roles: p.roles, maps: p.maps, weapons: p.weapons }];
  }));
  writeJSON(BASE_FILE, { season: d.seasonId, act: d.act, at: d.updatedAt, players, teammates: d.teammates?.l4 || [] });
  console.log(`ponto de partida gravado em ${BASE_FILE}: ${d.act}, números de ${d.updatedAt}`);
  process.exit(0);
}

/* ---------------- execução ---------------- */
needKey();
const cacheFile = 'match-cache.json';
const cache = readJSON(cacheFile) || { matches: {} };
const existing = readJSON('squad-data.json');
const details = readJSON('match-details.json')?.matches || {}, maps = readJSON('map-info.json')?.maps || {};
const mapsBefore = JSON.stringify(maps);
fs.mkdirSync(P('raw'), { recursive: true });

const accounts = {};
for (const [id, riot] of Object.entries(SQUAD)) {
  const a = (await get(`/valorant/v2/account/${riotPath(riot)}`)).data;
  accounts[id] = { riot, puuid: a.puuid, region: REGION, level: a.account_level };
  console.log(`conta ${id}: ${riot}, nível ${a.account_level}`);
}
const puuidToId = Object.fromEntries(Object.entries(accounts).map(([id, a]) => [a.puuid, id]));
// Mapa que ainda não conhecemos (entrou no rodízio), ou que chegou sem os nomes dos lugares: busca a escala do minimapa
// e os nomes, uma vez por execução.
let askedMaps = false;
const mapOf = async name => {
  if (name && !maps[name]?.c?.length && !askedMaps) { askedMaps = true; try { await loadMaps(maps); } catch (e) { console.log('   aviso: não consegui buscar os mapas:', e.message); } }
  return maps[name];
};
const add = async m => {
  if (!m?.metadata?.match_id) return false;
  if (m.metadata.is_completed === false) return false;
  const id = m.metadata.match_id, map = await mapOf(m.metadata.map?.name), old = cache.matches[id];
  const sum = summarize(m, puuidToId);
  // Rebaixar uma partida não pode perder o RR que já estava guardado.
  for (const [k, s] of Object.entries(sum.p)) if (old?.p[k]?.rr != null) { s.rr = old.p[k].rr; s.elo = old.p[k].elo; }
  cache.matches[id] = sum;
  if (details[id]?.v !== DETAIL_V) { details[id] = detail(m, puuidToId, map); addToGrid(map, m); }
  return true;
};

// 1) Partidas recentes com todos os detalhes, de 10 em 10, até achar uma que já está no cache.
// Para também quando chega numa partida de um ato anterior.
const listPage = (a, start) => get(`/valorant/v4/matches/${a.region}/${PLATFORM}/${riotPath(a.riot)}`, { mode: MODE, size: 10, start }).then(j => j.data || []);
const firstPages = {};
for (const [id, a] of Object.entries(accounts)) firstPages[id] = await listPage(a, 0);
const curSeason = Object.values(firstPages).flat().sort((x, y) => String(y.metadata?.started_at).localeCompare(String(x.metadata?.started_at)))[0]?.metadata?.season?.id;
let fetched = 0;
for (const [id, a] of Object.entries(accounts)) {
  for (let start = 0; start < 200; start += 10) {
    const page = start === 0 ? firstPages[id] : await listPage(a, start);
    let known = false;
    for (const m of page) {
      if (m.metadata?.season?.id !== curSeason) { known = true; continue; }
      const c = cache.matches[m.metadata?.match_id];
      if (c && c.p[id]) { known = true; continue; }
      if (await add(m)) fetched++;
    }
    if (known || page.length < 10) break;
  }
}

// 2) Partidas antigas do ato que a API guardou e ainda não estão no cache.
const newest = Object.values(cache.matches).sort((x, y) => String(y.at).localeCompare(String(x.at)))[0];
const season = curSeason ?? newest?.season;
for (const [id, a] of Object.entries(accounts)) {
  let stored = [];
  try { stored = (await get(`/valorant/v1/stored-matches/${a.region}/${riotPath(a.riot)}`, { mode: MODE })).data || []; }
  catch (e) { console.log(`   aviso: lista de partidas guardadas de ${id} falhou: ${e.message}`); }
  const missing = stored.filter(x => x.meta?.season?.id === season && !cache.matches[x.meta.id]?.p[id]).map(x => x.meta.id);
  if (missing.length) console.log(`${id}: baixando ${missing.length} partidas antigas do ato`);
  for (const mid of missing) {
    if (cache.matches[mid]?.p[id]) continue; // veio junto com a de outro jogador
    try { if (await add((await get(`/valorant/v4/match/${a.region}/${mid}`)).data)) fetched++; }
    catch (e) { console.log(`   aviso: partida ${mid} falhou: ${e.message}`); }
  }
}

// 2b) RR ganho ou perdido em cada partida. No cache ele fica para sempre. São duas fontes:
//   ao vivo (v2/mmr-history): vem da Riot, só as últimas 20 partidas. É a que vale.
//   arquivo (v1/stored-mmr-history): vai mais longe, mas pode passar dias sem receber partida nova, sem dar erro.
//   Serve só para preencher o que ainda está vazio.
let rrSet = 0;
for (const [id, a] of Object.entries(accounts)) {
  let live = [], stored = [];
  try { live = (await get(`/valorant/v2/mmr-history/${a.region}/${PLATFORM}/${riotPath(a.riot)}`)).data?.history || []; }
  catch (e) { console.log(`   aviso: histórico de RR ao vivo de ${id} falhou: ${e.message}`); }
  try { stored = (await get(`/valorant/v1/stored-mmr-history/${a.region}/${riotPath(a.riot)}`)).data || []; }
  catch (e) { console.log(`   aviso: arquivo de RR de ${id} falhou: ${e.message}`); }
  const hist = [...live.map(h => ({ ...h, change: h.last_change, live: true })), ...stored.map(h => ({ ...h, change: h.last_mmr_change }))];
  // Partidas do ato que estão no histórico de RR mas não vieram nas listas de partidas.
  const missing = [...new Set(hist.filter(h => h.season?.id === season && h.match_id && !cache.matches[h.match_id]?.p[id]).map(h => h.match_id))];
  if (missing.length) console.log(`${id}: baixando ${missing.length} partidas que só apareceram no histórico de RR`);
  for (const mid of missing) {
    if (cache.matches[mid]?.p[id]) continue;
    try { if (await add((await get(`/valorant/v4/match/${a.region}/${mid}`)).data)) fetched++; }
    catch (e) { console.log(`   aviso: partida ${mid} falhou: ${e.message}`); }
  }
  for (const h of hist) {
    const s = cache.matches[h.match_id]?.p[id];
    if (!s || typeof h.change !== 'number') continue;
    if (!h.live && s.rr != null) continue;
    if (s.rr !== h.change || s.elo !== h.elo) { s.rr = h.change; s.elo = h.elo; rrSet++; }
  }
  // Sem isto a falta de RR passa despercebida: a coleta termina com sucesso e só a coluna do site fica vazia.
  const last = Object.values(cache.matches).filter(m => m.season === season && m.p[id]).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 20);
  const noRR = last.filter(m => m.p[id].rr == null).length;
  if (noRR) console.log(`   aviso: ${noRR} das últimas ${last.length} partidas de ${id} estão sem RR`);
}
if (rrSet) console.log(`RR por partida: ${rrSet} partidas atualizadas`);

// 2c) Detalhe das partidas do cache que ainda não têm (antigas, ou de quando o formato mudou), um pouco por execução.
// As de mapa desconhecido (v: 0) esperam a escala do mapa chegar, para não gastar chamadas à toa.
for (const [id, c] of Object.entries(cache.matches)) if (details[id]?.v === 0) await mapOf(c.map);
const noDetail = Object.entries(cache.matches).filter(([id, c]) => details[id]?.v !== DETAIL_V && (!details[id] || maps[c.map]?.t)).sort((x, y) => String(y[1].at).localeCompare(String(x[1].at))).slice(0, MAX_DETAILS);
for (const [id] of noDetail) { try { await add((await get(`/valorant/v4/match/${REGION}/${id}`)).data); } catch (e) { console.log(`   aviso: detalhe de ${id} falhou: ${e.message}`); } }
if (noDetail.length) console.log(`detalhe de ${noDetail.length} partidas antigas completado`);

// Grava os caches (uma partida por linha, para o diff do git ficar legível).
const ids = Object.keys(cache.matches).sort((x, y) => String(cache.matches[y].at).localeCompare(String(cache.matches[x].at)));
saveLines(fs, P(cacheFile), 'matches', Object.fromEntries(ids.map(k => [k, cache.matches[k]])));
saveLines(fs, P('match-details.json'), 'matches', Object.fromEntries(ids.filter(k => details[k]).map(k => [k, details[k]])));
if (JSON.stringify(maps) !== mapsBefore) saveLines(fs, P('map-info.json'), 'maps', maps);

const seasonMatches = ids.map(k => cache.matches[k]).filter(m => m.season === season);
const act = actName(seasonMatches[0]?.short);
const baseRaw = readJSON(BASE_FILE);
const base = baseRaw && baseRaw.season === season ? baseRaw : null;
const cut = base ? Date.parse(base.at) : -Infinity;
const newMatches = seasonMatches.filter(m => Date.parse(m.at) > cut);
console.log(`ato ${act} (${season}): ${seasonMatches.length} partidas no cache, ${fetched} baixadas agora, ${stats.calls} chamadas à API`);
if (base) console.log(`ponto de partida do Tracker.gg em ${base.at}: ${newMatches.length} partidas depois dele`);

// 3) Números do ato, elo atual, pico e histórico por ato.
const profile = {};
const allAgents = new Set(Object.values(cache.matches).flatMap(m => Object.values(m.p).map(s => s.agent)).filter(Boolean));
const agents = await agentInfo([...allAgents], existing);
writeJSON('raw/agents.json', agents);
for (const [id, a] of Object.entries(accounts)) {
  const mmr = (await get(`/valorant/v3/mmr/${a.region}/${PLATFORM}/${riotPath(a.riot)}`)).data || {};
  const all = aggregate(seasonMatches, id).ms;
  const fresh = aggregate(newMatches, id);
  const b = base?.players?.[id];
  if (!all.length && !b) { console.log(`${id}: nenhuma partida competitiva no ato`); continue; }
  const agNew = groupStats(fresh.ms, x => x.agent), rolesNew = groupStats(fresh.ms, x => agents[x.agent]?.r);

  let s, ag, roles, agentCount;
  if (b) {
    // Sem partida nova, os números do Tracker.gg ficam exatamente como estavam (com percentis e Tracker Score).
    s = fresh.ms.length ? mergeStats(b.s, fresh.s, (b.playtime || 0) * 3600) : { ...b.s, timePlayed: (b.playtime || 0) * 3600 };
    ag = mergeGroups(b.agents, agNew); roles = mergeGroups(b.roles, rolesNew);
    agentCount = Math.max(b.agentCount || 0, ag.length);
  } else {
    s = fresh.s; ag = agNew; roles = rolesNew; agentCount = ag.length;
  }
  profile[a.riot] = {
    source: 'henrikdev', season, seasonName: act, level: a.level,
    rank: mmr.current?.tier?.name, peak: mmr.peak?.tier?.name,
    // Partidas de colocação que faltam para sair o elo do ato, e escudos que seguram a queda de elo.
    need: mmr.current?.games_needed_for_rating || null, shields: mmr.current?.is_at_rank_protected_tier ? mmr.current.rank_protection_shields ?? null : null,
    // Mesmo pico que o site já mostra: mantém o ato de lá (as duas fontes às vezes discordam de qual ato foi).
    peakAct: existing?.players?.[id]?.peak === mmr.peak?.tier?.name && existing?.players?.[id]?.peakAct ? existing.players[id].peakAct : actName(mmr.peak?.season?.short),
    s, agentCount,
    agents: ag.slice(0, 6).map(x => ({ n: x.n, r: (typeof x.r === 'string' && x.r) || agents[x.n]?.r, c: x.c || agents[x.n]?.c, m: x.m, wr: x.wr, kd: x.kd, adr: x.adr, acs: x.acs })),
    roles: roles.map(x => ({ n: x.n, m: x.m, wr: x.wr, kd: x.kd })),
  };

  // Elo de cada ato: os atos que já estão no site ficam como estão (o Tracker.gg e a API medem o elo do ato de
  // jeitos diferentes); a API só acrescenta atos mais novos. O ato atual usa o elo de agora.
  const old = existing?.players?.[id]?.history || [];
  const last = Math.max(0, ...old.filter(h => h[0] !== act).map(h => actKey(h[0])));
  const hist = new Map(old.map(h => [h[0], h]));
  for (const x of mmr.seasonal || []) {
    const name = actName(x.season?.short), tier = x.end_tier?.name;
    if (!name || !tier || /unrated|unranked/i.test(tier) || !x.games || actKey(name) <= last || hist.has(name)) continue;
    hist.set(name, [name, tier, r1(div(x.wins, x.games) * 100)]);
  }
  // O gráfico mostra o pico de cada ato: no ato atual vale o maior entre o que já estava, o elo de agora e o das partidas.
  const top = [hist.get(act)?.[1], mmr.current?.tier?.name, ...all.map(({ s: x }) => tierOfElo(x.elo))].filter(t => tierIdx(t) >= 0).sort((x, y) => tierIdx(y) - tierIdx(x))[0];
  if (act && top) hist.set(act, [act, top, r1(V(s.matchesWinPct))]);
  const history = [...hist.values()].sort((x, y) => actKey(x[0]) - actKey(y[0]));
  writeJSON(`raw/performance-${id}.json`, { ok: history.length > 0, kind: 'performance', source: 'henrikdev', history });

  // Mapas, armas e últimas partidas.
  // O Tracker.gg conta empate no win rate (w ÷ partidas); os empates do ponto de partida saem do próprio wr.
  const maps = new Map((b?.maps || []).map(o => [o.n, { n: o.n, w: o.w, l: o.l, t: o.wr ? Math.max(0, Math.round(o.w * 100 / o.wr) - o.w - o.l) : 0, wr: o.wr }]));
  for (const { s: x, m } of fresh.ms) {
    const o = maps.get(m.map) || { n: m.map, w: 0, l: 0, t: 0 };
    o.w += x.res === 'W'; o.l += x.res === 'L'; o.t += x.res === 'T'; o.wr = r1(div(o.w, o.w + o.l + o.t) * 100);
    maps.set(m.map, o);
  }
  const wpn = new Map((b?.weapons || []).map(w => [w.n, { ...w }]));
  for (const { s: x } of fresh.ms) for (const [n, k] of Object.entries(x.wpn)) { const w = wpn.get(n) || { n, k: 0 }; w.k += k; wpn.set(n, w); }
  writeJSON(`raw/overview-${id}.json`, {
    ok: true, kind: 'overview', source: 'henrikdev', act,
    rr: rrStats(all, typeof mmr.current?.rr === 'number' ? mmr.current.rr : null),
    maps: [...maps.values()].sort((x, y) => y.wr - x.wr).map(({ n, wr, w, l }) => ({ n, wr, w, l })),
    weapons: [...wpn.values()].sort((x, y) => y.k - x.k).slice(0, 3),
  });
  console.log(`${id}: ${mmr.current?.tier?.name}, ${V(s.matchesPlayed)} partidas no ato (${fresh.ms.length} da HenrikDev), K/D ${V(s.kDRatio)}`);
}
writeJSON('raw/profile.json', profile);

// 4) Parceiros de time do Marlon no ato.
const l4 = aggregate(newMatches, 'l4').ms;
const teammates = Object.keys(SQUAD).filter(id => id !== 'l4').map(id => {
  const [nick, tag] = SQUAD[id].split('#');
  const together = l4.filter(({ s, m }) => m.p[id] && same(m.p[id].team, s.team)).map(({ m }) => m.p[id]);
  const k = together.reduce((a, x) => a + x.k, 0), d = together.reduce((a, x) => a + x.d, 0);
  const n = together.length, b = base?.teammates?.find(t => t.nick === nick);
  const bm = b?.m || 0, m = bm + n;
  return {
    nick, tag, m,
    kd: Math.round(div((b?.kd || 0) * bm + div(k, d || 1) * n, m) * 100) / 100,
    place: r1(div((b?.place || 0) * bm + together.reduce((a, x) => a + x.place, 0), m)),
    wr: r1(div((b?.wr || 0) * bm + together.filter(x => x.res === 'W').length * 100, m)),
  };
}).filter(t => t.m > 0);
writeJSON('raw/matches-l4.json', { ok: teammates.length > 0, kind: 'matches', source: 'henrikdev', teammates });
console.log('pronto: agora rode  node tools/build-data.mjs');

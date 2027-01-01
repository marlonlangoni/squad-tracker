// Busca o detalhe (posições, rounds, placar da sala) das partidas que já estão no match-cache.json e ainda não têm.
// Uso (na pasta do projeto):  node tools/backfill-detalhes.mjs [quantas]   (padrão: todas)
// Respeita o limite da API (30 chamadas por minuto) e deixa folga para a coleta automática. Pode ser interrompido e
// rodado de novo: grava a cada 10 partidas e continua de onde parou.
import fs from 'node:fs';
import { P, REGION, SQUAD, get, needKey, readJSON, riotPath } from './henrik.mjs';
import { DETAIL_V, addToGrid, detail, loadMaps, saveLines } from './detail.mjs';

needKey();
const limit = +process.argv[2] || Infinity;
const cache = readJSON('match-cache.json')?.matches || {};
const details = readJSON('match-details.json')?.matches || {}, maps = readJSON('map-info.json')?.maps || {};
const todo = Object.entries(cache).filter(([id]) => details[id]?.v !== DETAIL_V).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, limit);
console.log(`${todo.length} partidas para detalhar`);
if (todo.length) {
  await loadMaps(maps);
  const ids = {};
  for (const [id, riot] of Object.entries(SQUAD)) ids[(await get(`/valorant/v2/account/${riotPath(riot)}`)).data.puuid] = id;
  const save = () => {
    const order = Object.keys(details).sort((a, b) => String(cache[b]?.at).localeCompare(String(cache[a]?.at)));
    saveLines(fs, P('match-details.json'), 'matches', Object.fromEntries(order.map(k => [k, details[k]])));
    saveLines(fs, P('map-info.json'), 'maps', maps);
  };
  let n = 0, bad = 0;
  for (const [id, c] of todo) {
    try { const m = (await get(`/valorant/v4/match/${REGION}/${id}`, {}, { reserve: 4 })).data; details[id] = detail(m, ids, maps[c.map]); addToGrid(maps[c.map], m); n++; }
    catch (e) { bad++; console.log(`   aviso: ${id} falhou: ${e.message}`); }
    if (n % 10 === 0) { save(); console.log(`${n}/${todo.length}`); }
  }
  save();
  console.log(`pronto: ${n} detalhadas, ${bad} falharam`);
}

// Prepara em public/ os dados que o site lê. Roda sozinho antes do dev e do build; nada daqui vai para o git.
//   squad-data.json    cópia da raiz (números do ato, montados por tools/build-data.mjs)
//   lineups.json       cópia da raiz (lineups do Tracker.gg, coletados pelo navegador)
//   partidas.json      todas as partidas, para filtros, noites, metas… (match-cache.json + match-details.json)
//   mapas/<mapa>.json  desenho do mapa, posição de cada morte e abate e a sala de cada partida (match-details.json +
//                      map-info.json). Só as telas Mapas e Partida carregam, e só o do mapa aberto.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { actName } from '../src/agg.js';
import { silhouette } from './silhueta.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = (...a) => path.resolve(here, '../..', ...a), pub = (...a) => path.resolve(here, '../public', ...a);
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

const src = root('squad-data.json'), dest = pub('squad-data.json');
if (fs.existsSync(src)) { fs.copyFileSync(src, dest); console.log('squad-data.json sincronizado'); }
else if (!fs.existsSync(dest)) { console.error('squad-data.json não encontrado'); process.exit(1); }
if (fs.existsSync(root('lineups.json'))) { fs.copyFileSync(root('lineups.json'), pub('lineups.json')); console.log('lineups.json sincronizado'); }

const cache = readJSON(root('match-cache.json'))?.matches || {}, details = readJSON(root('match-details.json'))?.matches || {}, maps = readJSON(root('map-info.json'))?.maps || {};
const order = Object.entries(cache).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)));

// Resumo das trocas: de quantas mortes cada aliado vingou, e a distância média até cada colega do squad na hora da morte.
const IDS = ['l4', 'mt', 'sd'];
function trades(k, d) {
  const tb = [0, 0, 0, 0, 0], far = {};
  const mates = IDS.filter(x => x !== k);
  for (const x of d) { tb[x[7]]++; mates.forEach((o, i) => { const v = x[9 + i]; if (v >= 0) { const f = (far[o] ||= [0, 0]); f[0] += Math.min(v, 60); f[1]++; } }); }
  return { tb, far };
}

// Aces de verdade: rounds com 5 abates que o jogo anunciou como ace (letra A na cerimônia do round).
const aces = (s, x, r) => (s.k5 && r ? { ace: [...x.rk].filter((n, i) => +n >= 5 && r[i * 6 + 3] === 'A').length } : {});

const list = order.map(([id, m]) => {
  const d = details[id];
  const p = Object.fromEntries(Object.entries(m.p).map(([k, s]) => { const x = d?.p[k]; return [k, x ? { ...s, ...aces(s, x, d.r), lp: x.lp, rk: x.rk, ro: x.ro, wh: x.wh, pf: x.pf, pg: x.pg, ca: x.ca, ...trades(k, x.d) } : s]; }));
  return { id, at: m.at, map: m.map, len: m.len, act: actName(m.short), r: d?.r, p };
});
fs.writeFileSync(pub('partidas.json'), JSON.stringify({ v: 1, m: list }));

fs.mkdirSync(pub('mapas'), { recursive: true });
const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-');
// O jogo escreve "A Torre" e "no Lado Atacante Base"; em português corrido fica "Torre A" e "Base do ataque".
const place = n => n.replace(/^no Lado (Atacante|Defensor) (.+)$/, (_, s, r) => `${r} ${s === 'Atacante' ? 'do ataque' : 'da defesa'}`).replace(/^([ABC]) (.+)$/, '$2 $1');
const mini = readJSON(pub('assets/maps/mini/mini.json')) || {}; // mapas com a imagem do jogo (npm run mapas)
let drawn = 0;
for (const name of new Set(order.filter(([id]) => details[id]).map(([, m]) => m.map))) {
  const here = order.filter(([id, m]) => m.map === name && details[id]), info = maps[name];
  const ev = Object.fromEntries(here.map(([id]) => [id, Object.fromEntries(Object.entries(details[id].p).map(([k, x]) => [k, { d: x.d, k: x.k }]))]));
  fs.writeFileSync(pub('mapas', slug(name) + '.json'), JSON.stringify({
    map: name, mini: mini[slug(name)], g: info?.n || 0, path: info?.t ? silhouette(info.g, info.n) : '', c: (info?.c || []).map(([n, ...xy]) => [place(n), ...xy]),
    m: ev, lob: Object.fromEntries(here.map(([id]) => [id, details[id].lob])),
  }));
  drawn++;
}
const kb = f => Math.round(fs.statSync(f).size / 1024);
console.log(`partidas.json: ${list.length} partidas (${Object.keys(details).length} com detalhe), ${kb(pub('partidas.json'))} KB; ${drawn} mapas`);

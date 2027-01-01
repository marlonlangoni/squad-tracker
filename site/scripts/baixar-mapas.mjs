// Baixa do valorant-api.com o minimapa oficial de cada mapa para public/assets/maps/mini/<mapa>.webp.
// Uso: npm run mapas   (só quando entrar mapa novo no jogo; sem a imagem, o app usa o contorno desenhado pelas partidas)
// As posições guardadas (0 a 1000) estão na mesma escala destas imagens, então a imagem nunca é recortada aqui:
// mini.json guarda a área ocupada de cada uma [x, y, largura, altura], e é o app que aproxima.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/assets/maps/mini');
const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-');
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r; };

fs.mkdirSync(OUT, { recursive: true });
const boxes = {}, { data } = await (await get('https://valorant-api.com/v1/maps')).json();
for (const m of data) {
  if (!m.xMultiplier || !m.displayIcon || !m.callouts?.length || !m.tacticalDescription) continue; // fora: treino e mata-mata
  const img = sharp(Buffer.from(await (await get(m.displayIcon)).arrayBuffer())).ensureAlpha(), k = slug(m.displayName);
  const { data: px, info: { width: w, height: h } } = await img.clone().raw().toBuffer({ resolveWithObject: true });
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  boxes[k] = [x0 / w, y0 / h, (x1 - x0 + 1) / w, (y1 - y0 + 1) / h].map(v => Math.round(v * 1000));
  await img.webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(OUT, k + '.webp'));
  console.log(k, `${w}x${h}`, boxes[k].join(' '));
}
fs.writeFileSync(path.join(OUT, 'mini.json'), JSON.stringify(boxes) + '\n');

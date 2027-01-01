// Imagem do minimapa do jogo. As posições (0 a 1000) estão na escala dela inteira; o quadro só aproxima a parte usada.
const minis = {};
export const loadMini = src => (minis[src] ||= new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = e => { delete minis[src]; no(e); }; i.src = src; }));

// Mapa de calor em canvas. Cada ponto é {x, y, id}, com x e y de 0 a 1000 no minimapa; cada jogador tem a sua cor.
export function boxOf(path, pad = 28, mini) {
  if (mini) { const [x, y, w, h] = mini, p = 14; return { x: x - p, y: y - p, w: w + p * 2, h: h + p * 2 }; }
  if (!path) return { x: 0, y: 0, w: 1000, h: 1000 }; // mapa novo, ainda sem contorno
  const n = path.match(/-?\d+/g).map(Number), xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2;
  return { x: x0 - pad, y: y0 - pad, w, h };
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

export function drawMap(ctx, path, box, px, img) {
  const k = px / box.w;
  ctx.setTransform(k, 0, 0, k, -box.x * k, -box.y * k);
  if (img) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, 1000, 1000); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = 'rgba(18, 25, 48, 0.58)'; ctx.fillRect(box.x, box.y, box.w, box.h); ctx.globalCompositeOperation = 'source-over'; return; } // escurecido, para as cores do calor saltarem
  const p = new Path2D(path);
  ctx.fillStyle = '#1e2840'; ctx.fill(p, 'evenodd');
  ctx.strokeStyle = '#4b5a80'; ctx.lineWidth = 1.5 / k; ctx.stroke(p);
}

// Brilho = quantas mortes caíram ali, somando os jogadores mostrados. Cor = quem mais morre ali, contando por partida
// (weight = 1 / partidas), para quem jogou menos no mapa não sumir. As somas são feitas em números, não em transparência:
// com mil e tantos pontos a mistura do navegador estourava tudo para o branco.
export function drawHeat(canvas, { path, img, box, points, colors, weight = {}, dots = true }) {
  const px = canvas.width, py = canvas.height, ctx = canvas.getContext('2d'), k = px / box.w;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px, py);
  drawMap(ctx, path, box, px, img);
  const ids = [...new Set(points.map(p => p.id))], q = 220 / Math.max(box.w, box.h), GW = Math.round(box.w * q), GH = Math.round(box.h * q), sig = (points.length > 300 ? 15 : points.length > 90 ? 18 : 21) * q, R = Math.ceil(sig * 3);
  const sum = new Float32Array(GW * GH), own = Object.fromEntries(ids.map(id => [id, new Float32Array(GW * GH)]));
  for (const p of points) {
    const cx = (p.x - box.x) * q, cy = (p.y - box.y) * q, mine = own[p.id];
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(GH - 1, cy + R); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(GW - 1, cx + R); x++) {
      const v = Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (2 * sig * sig)), i = y * GW + x; sum[i] += v; mine[i] += v;
    }
  }
  // O teto é o 99,5º percentil: um único canto muito usado não apaga o resto. Poucas mortes não podem parecer um incêndio.
  const lit = sum.filter(v => v > 0.05).sort(), top = Math.max(4, lit[Math.floor(lit.length * 0.995)] || 0);
  const c = Object.assign(document.createElement('canvas'), { width: GW, height: GH }), g = c.getContext('2d'), pix = g.createImageData(GW, GH), d = pix.data, cols = ids.map(id => rgb(colors[id]));
  for (let i = 0; i < sum.length; i++) {
    const v = Math.min(1, sum[i] / top); if (v < 0.015) continue;
    const w = ids.map(id => (own[id][i] * (weight[id] ?? 1)) ** 2.6), t = w.reduce((a, b) => a + b, 0) || 1, hot = Math.max(0, (v - 0.72) / 0.28) * 0.5;
    for (let n = 0; n < 3; n++) { const mix = Math.sqrt(cols.reduce((a, col, j) => a + col[n] * col[n] * w[j], 0) / t); d[i * 4 + n] = mix + (255 - mix) * hot; }
    d[i * 4 + 3] = 242 * v ** 0.82;
  }
  g.putImageData(pix, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(c, 0, 0, px, py);
  // o contorno volta por cima, para o mapa continuar legível debaixo das manchas
  if (!img) { ctx.setTransform(k, 0, 0, k, -box.x * k, -box.y * k); ctx.strokeStyle = 'rgba(150,168,214,.55)'; ctx.lineWidth = 1.2 / k; ctx.stroke(new Path2D(path)); ctx.setTransform(1, 0, 0, 1, 0, 0); }
  if (dots && points.length <= 420) {
    const size = Math.max(1.6, 3.1 * k);
    for (const p of points) { ctx.beginPath(); ctx.arc((p.x - box.x) * k, (p.y - box.y) * k, size, 0, 7); ctx.fillStyle = colors[p.id]; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(8,11,20,.8)'; ctx.stroke(); }
  }
}

export const nearest = (c, x, y) => { let b = null, d = Infinity; for (const r of c) { const q = (r[1] - x) ** 2 + (r[2] - y) ** 2; if (q < d) { d = q; b = r; } } return b; };

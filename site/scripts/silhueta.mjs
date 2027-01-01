// Desenha o contorno de um mapa a partir de onde os jogadores já estiveram (grade de 160x160 de map-info.json).
// Assim o mapa de calor não depende da imagem oficial, e um mapa novo no rodízio se desenha sozinho com o uso.
// Devolve um caminho SVG num quadro de 1000x1000, na mesma escala das posições das partidas.
const N = 160, P = N + 2; // uma célula vazia em volta, para o contorno sempre fechar

export function silhouette(b64, matches) {
  const raw = Buffer.from(b64, 'base64'), f = new Float32Array(P * P);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (raw[i >> 3] & (1 << (i & 7))) f[(y + 1) * P + x + 1] = 1; }
  // Poucas partidas deixam buracos entre os pontos: espalha mais.
  const sigma = matches >= 30 ? 1.15 : matches >= 12 ? 1.5 : 2, level = matches >= 30 ? 0.3 : 0.2;
  const g = close(blur(f, sigma), level);
  const loops = march(g, 0.5).filter(l => Math.abs(area(l)) > 22).map(l => smooth(simplify(l, 0.55)));
  const k = 1000 / N, n = v => Math.round((v - 1) * k);
  return loops.map(l => 'M' + l.map(([x, y]) => `${n(x)} ${n(y)}`).join(' ') + 'Z').join('');
}

function blur(f, sigma) {
  const r = Math.ceil(sigma * 2.5), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma))), s = w.reduce((a, b) => a + b, 0);
  const pass = (src, dx, dy) => { const o = new Float32Array(P * P); for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { let t = 0; for (let i = -r; i <= r; i++) { const u = x + dx * i, v = y + dy * i; if (u >= 0 && v >= 0 && u < P && v < P) t += src[v * P + u] * w[i + r]; } o[y * P + x] = t / s; } return o; };
  return pass(pass(f, 1, 0), 0, 1);
}
// Fecha frestas de uma célula entre áreas vizinhas e devolve um campo suave em torno de 0,5.
function close(f, level) {
  const on = f.map(v => (v > level ? 1 : 0)), grow = (a, q) => { const o = new Float32Array(P * P); for (let y = 1; y < P - 1; y++) for (let x = 1; x < P - 1; x++) { let hit = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) hit += a[(y + j) * P + x + i]; o[y * P + x] = q ? (hit > 0 ? 1 : 0) : (hit === 9 ? 1 : 0); } return o; };
  return blur(grow(grow(on, true), false), 0.9);
}
const area = l => l.reduce((a, [x, y], i) => { const [u, v] = l[(i + 1) % l.length]; return a + x * v - u * y; }, 0) / 2;

// Marching squares: liga os pontos em que o campo cruza o nível, na borda de cada célula.
function march(f, lv) {
  const at = (x, y) => f[y * P + x], seg = new Map(), key = p => p[0].toFixed(4) + ',' + p[1].toFixed(4);
  const mix = (a, b) => (lv - a) / (b - a);
  const put = (a, b) => { const k = key(a); (seg.get(k) || seg.set(k, []).get(k)).push([a, b]); };
  for (let y = 0; y < P - 1; y++) for (let x = 0; x < P - 1; x++) {
    const a = at(x, y), b = at(x + 1, y), c = at(x + 1, y + 1), d = at(x, y + 1);
    const code = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
    if (code === 0 || code === 15) continue;
    const T = [x + mix(a, b), y], R = [x + 1, y + mix(b, c)], B = [x + mix(d, c), y + 1], L = [x, y + mix(a, d)];
    const go = { 1: [[L, B]], 2: [[B, R]], 3: [[L, R]], 4: [[R, T]], 5: [[L, T], [R, B]], 6: [[B, T]], 7: [[L, T]], 8: [[T, L]], 9: [[T, B]], 10: [[T, R], [B, L]], 11: [[T, R]], 12: [[R, L]], 13: [[R, B]], 14: [[B, L]] }[code];
    for (const [p, q] of go) put(p, q);
  }
  const loops = [];
  for (const k of [...seg.keys()]) {
    while (seg.get(k)?.length) {
      const loop = []; let [p, q] = seg.get(k).pop(); loop.push(p);
      for (let guard = 0; guard < 20000; guard++) { const next = seg.get(key(q)); loop.push(q); if (key(q) === key(loop[0]) || !next?.length) break; [p, q] = next.pop(); }
      if (loop.length > 8 && key(loop[loop.length - 1]) === key(loop[0])) { loop.pop(); loops.push(loop); }
    }
  }
  return loops;
}
// Douglas-Peucker: tira os pontos que quase não mudam o desenho.
function simplify(l, eps) {
  const far = l.reduce((b, p, i) => { const d = (p[0] - l[0][0]) ** 2 + (p[1] - l[0][1]) ** 2; return d > b[1] ? [i, d] : b; }, [0, 0])[0];
  const dp = pts => { if (pts.length < 3) return pts; const [a, b] = [pts[0], pts[pts.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let m = 0, k = 0; for (let i = 1; i < pts.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / len; if (d > m) { m = d; k = i; } } return m > eps ? [...dp(pts.slice(0, k + 1)).slice(0, -1), ...dp(pts.slice(k))] : [a, b]; };
  return [...dp(l.slice(0, far + 1)).slice(0, -1), ...dp([...l.slice(far), l[0]]).slice(0, -1)];
}
// Arredonda só um pouco as quinas.
const smooth = l => l.flatMap(([x, y], i) => { const [u, v] = l[(i + 1) % l.length], q = 0.18; return [[x + (u - x) * q, y + (v - y) * q], [x + (u - x) * (1 - q), y + (v - y) * (1 - q)]]; });

// Pose parada com esqueleto: a arte do agente vira uma malha presa a ossos (rig.js), como um boneco articulado. O quadril
// passa o peso de uma perna para a outra com os pés firmes, o peito respira, a cabeça e os braços giram nas juntas e a
// arma vai inteira com a mão. Cabelo, capa e fumaça não têm osso: seguem o corpo com atraso. Não gasta crédito de IA.
import { useEffect, useRef, useState } from 'react';
import { RIG, ANY } from './rig.js';

export const canWarp = typeof window !== 'undefined' && 'WebGL2RenderingContext' in window && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const AR = 1.1, GW = 220, GH = 200, NX = 66, NY = 60, LAGS = 4, LAG = 0.55;
const VERT = `#version 300 es
in vec2 pos, tc; out vec2 uv; void main() { uv = tc; gl_Position = vec4(pos.x * 2. - 1., 1. - pos.y * 2., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D tex, aux; uniform float t;
void main() {
  vec4 c = texture(tex, uv, -.6);
  c.rgb += c.rgb * texture(aux, uv).r * (.06 + .16 * (.5 + .5 * sin(t * 1.7)));
  o = c;
}`;

// Desfoque em caixa, três passadas (quase gaussiano).
function blur(src, w, h, r) {
  let a = Float32Array.from(src), b = new Float32Array(w * h);
  for (let n = 0; n < 3; n++) {
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += a[y * w + x + r]; if (x - r - 1 >= 0) s -= a[y * w + x - r - 1]; if (x >= 0) b[y * w + x] = s / (2 * r + 1); } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += b[(y + r) * w + x]; if (y - r - 1 >= 0) s -= b[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = s / (2 * r + 1); } }
  }
  return a;
}
const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* ---------- ossos ---------- */
// Ossos: 0 parado, 1 quadril, 2 tronco, 3 cabeça, 4-5 braço a, 6-7 braço b, 8-9 perna l, 10-11 perna r.
const pt = (v, i = 0) => [v[i] / 100 * AR, v[i + 1] / 100];
const NAME = { s: 0, p: 1, t: 2, a: 5, b: 7 };
function bones(rig) {
  const J = { h: pt(rig.h), n: pt(rig.n), p: pt(rig.p), f: rig.f };
  for (const k of ['a', 'b', 'l', 'r']) if (rig[k]) J[k] = [pt(rig[k]), pt(rig[k], 2), pt(rig[k], 4), rig[k][6] ?? 1];
  const top = [J.h[0] * 2 - J.n[0], J.h[1] * 2 - J.n[1]], segs = [[3, J.h, top, 0.035], [3, J.h, J.h, 0.045], [2, J.p, J.n, 0.05]];
  const limb = (k, i, r) => { const q = J[k]; if (q) segs.push([i, q[0], q[1], r], [i + 1, q[1], q[2], r * 0.8]); };
  limb('a', 4, 0.022); limb('b', 6, 0.022); limb('l', 8, 0.032); limb('r', 10, 0.032);
  segs.push([1, J.l[0], J.r[0], 0.03]);
  for (const [k, ...v] of rig.x) segs.push([NAME[k], pt(v), pt(v, 2), 0.018]);
  return { J, segs };
}

// Menor caminho por dentro do desenho até cada osso: a mão encostada na coxa não puxa a coxa junto, porque por dentro do
// corpo ela está longe. Fora do desenho o caminho custa mais, e assim as peças soltas acham o osso mais próximo.
function reach(al, segs, bone) {
  const n = GW * GH, d = new Float32Array(n).fill(9), u = AR / GW, B = Array.from({ length: 256 }, () => []), Q = 0.008;
  const put = (i, v) => { if (v < d[i]) { d[i] = v; B[Math.min(255, v / Q | 0)].push(i); } };
  for (const [b, p, q, r] of segs) {
    if (b !== bone) continue;
    const dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy || 1e-9;
    for (let i = 0; i < n; i++) { const X = (i % GW + 0.5) * u - p[0], Y = ((i / GW | 0) + 0.5) / GH - p[1], k = Math.max(0, Math.min(1, (X * dx + Y * dy) / L)), v = Math.hypot(X - k * dx, Y - k * dy) - r; if (v < 0.006) put(i, Math.max(0, v)); }
  }
  for (let b = 0; b < 256; b++) for (let m = 0; m < B[b].length; m++) {
    const i = B[b][m], v = d[i]; if (Math.min(255, v / Q | 0) < b) continue;
    const x = i % GW, y = i / GW | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if ((dx || dy) && X >= 0 && Y >= 0 && X < GW && Y < GH) { const j = Y * GW + X; put(j, v + u * (dx && dy ? 1.414 : 1) * (al[j] > 0.3 ? 1 : 3)); } }
  }
  return d;
}

const NB = 12;
// Malha: cada ponto guarda quanto obedece a cada osso e quanto atraso tem (longe de todos os ossos = solto).
export function mesh(img, rig) {
  const cv = document.createElement('canvas'); cv.width = GW; cv.height = GH;
  const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, GW, GH);
  const px = ctx.getImageData(0, 0, GW, GH).data, n = GW * GH, al = new Float32Array(n), gl = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0; al[i] = px[i * 4 + 3] / 255; gl[i] = al[i] * step(0.45, 0.8, sat) * step(120, 215, hi); }
  const { J, segs } = bones(rig), D = Array.from({ length: NB }, (_, b) => (segs.some(s => s[0] === b) ? reach(al, segs, b) : null));
  const V = (NX + 1) * (NY + 1), rest = new Float32Array(V * 2), W = new Float32Array(V * NB), lag = new Float32Array(V);
  for (let v = 0; v < V; v++) {
    const x = (v % (NX + 1)) / NX, y = (v / (NX + 1) | 0) / NY, i = Math.min(GH - 1, y * GH | 0) * GW + Math.min(GW - 1, x * GW | 0);
    rest[v * 2] = x; rest[v * 2 + 1] = y;
    let sum = 0, min = 9;
    for (let b = 0; b < NB; b++) if (D[b]) { const d = D[b][i], w = 1 / (d + 0.008) ** 3; W[v * NB + b] = w; sum += w; if (d < min) min = d; }
    for (let b = 0; b < NB; b++) W[v * NB + b] /= sum;
    lag[v] = step(0.025, 0.2, min) * (LAGS - 1);
  }
  const ix = new Uint16Array(NX * NY * 6); let k = 0;
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const a = y * (NX + 1) + x, c = a + NX + 1; ix.set([a, a + 1, c, a + 1, c + 1, c], k); k += 6; }
  const glow = blur(gl, GW, GH, 1), A = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { A[i * 4] = Math.min(1, glow[i] * 1.2) * 255; A[i * 4 + 3] = 255; }
  return { J, V, rest, W, lag, ix, A };
}

// Matriz [a, b, x, y] que leva o segmento p→q para P→Q (gira, move e estica o mínimo).
const fit = (p, q, P, Q) => { const x = q[0] - p[0], y = q[1] - p[1], X = Q[0] - P[0], Y = Q[1] - P[1], L = x * x + y * y, a = (x * X + y * Y) / L, b = (x * Y - y * X) / L; return [a, b, P[0] - a * p[0] + b * p[1], P[1] - b * p[0] - a * p[1]]; };
const spin = (p, P, ang, k = 1) => { const a = Math.cos(ang) * k, b = Math.sin(ang) * k; return [a, b, P[0] - a * p[0] + b * p[1], P[1] - b * p[0] - a * p[1]]; };
const go = (m, p) => [m[0] * p[0] - m[1] * p[1] + m[2], m[1] * p[0] + m[0] * p[1] + m[3]];
const DEG = Math.PI / 180, { sin } = Math;

// Onde está cada osso no instante t.
export function pose(J, t) {
  const sway = sin(t * 0.78) + 0.25 * sin(t * 1.31 + 1), br = sin(t * 1.75 + 0.35 * sin(t * 1.75)), fly = J.f ? 0.012 * sin(t * 1.05) : 0;
  const P = [J.p[0] + 0.019 * sway, J.p[1] + 0.005 * sway * sway - 0.001 * br + fly], dp = [P[0] - J.p[0], P[1] - J.p[1]];
  const lean = (-2.5 * sin(t * 0.78 - 0.35) + 0.5 * sin(t * 0.43)) * DEG, M = [[1, 0, 0, 0], [1, 0, dp[0], dp[1]]];
  M[2] = spin(J.p, P, lean, 1 + 0.014 * br);
  M[3] = spin(J.n, go(M[2], J.n), -lean * 0.5 + (3.6 * sin(t * 0.56 + 0.9) + 1.1 * sin(t * 1.23)) * DEG);
  const arm = (q, i, side) => {
    if (!q) return;
    const [s, e, , k] = q, S = go(M[2], s), up = lean * 0.4 + k * (5 * sin(t * 0.78 - 0.9 + side * 0.5) + side * 1.7 * br) * DEG;
    S[1] -= 0.0045 * br;
    M[i] = spin(s, S, up); M[i + 1] = spin(e, go(M[i], e), up + k * (6.5 * sin(t * 0.78 - 1.7 + side * 0.6) + 1.2 * sin(t * 1.6)) * DEG);
  };
  arm(J.a, 4, 1); arm(J.b, 6, -1);
  const leg = (q, i, side) => {
    const [h, k, f] = q, H = [h[0] + dp[0], h[1] + dp[1]], F = J.f ? [f[0], f[1] + fly * 0.5] : f, K = [k[0] + dp[0] * 0.55 + side * 0.0025 * sway, k[1] + dp[1] * 0.5];
    M[i] = fit(h, k, H, K); M[i + 1] = fit(k, f, K, F);
  };
  leg(J.l, 8, 1); leg(J.r, 10, -1);
  return M;
}

export function skin(m, t, out) {
  const P = Array.from({ length: LAGS }, (_, i) => pose(m.J, t - i / (LAGS - 1) * LAG));
  for (let v = 0; v < m.V; v++) {
    const x = m.rest[v * 2] * AR, y = m.rest[v * 2 + 1], g = m.lag[v], i = Math.min(LAGS - 2, g | 0), f = g - i; let X = 0, Y = 0;
    for (let b = 0; b < NB; b++) {
      const w = m.W[v * NB + b]; if (w < 0.002) continue;
      const p = P[i][b], q = P[i + 1][b], u = w * (1 - f), z = w * f;
      X += u * (p[0] * x - p[1] * y + p[2]) + z * (q[0] * x - q[1] * y + q[2]); Y += u * (p[1] * x + p[0] * y + p[3]) + z * (q[1] * x + q[0] * y + q[3]);
    }
    out[v * 2] = X / AR; out[v * 2 + 1] = Y;
  }
  return out;
}

export function setup(cv, img, rig) {
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (import.meta.env?.DEV) console.error(gl.getProgramInfoLog(pr), ...gl.getAttachedShaders(pr).map(s => gl.getShaderInfoLog(s))); return null; }
  gl.useProgram(pr);
  const m = mesh(img, rig), now = new Float32Array(m.V * 2), u = k => gl.getUniformLocation(pr, k);
  const attr = (name, data, use) => { const b = gl.createBuffer(), at = gl.getAttribLocation(pr, name); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); };
  attr('tc', m.rest, gl.STATIC_DRAW); attr('pos', now, gl.DYNAMIC_DRAW); // `pos` fica ligado para o draw
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.ix, gl.STATIC_DRAW);
  const tex = (slot, name, min, load) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); load(); gl.uniform1i(u(name), slot); };
  tex(0, 'tex', gl.LINEAR_MIPMAP_LINEAR, () => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); });
  tex(1, 'aux', gl.LINEAR, () => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GW, GH, 0, gl.RGBA, gl.UNSIGNED_BYTE, m.A); });
  const ut = u('t');
  return { gl, draw(t) {
    gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, skin(m, t, now)); gl.uniform1f(ut, t); gl.drawElements(gl.TRIANGLES, m.ix.length, gl.UNSIGNED_SHORT, 0);
  } };
}

export default function Idle({ agent, src }) {
  const ref = useRef(null), [on, setOn] = useState(false), key = agent.toLowerCase().replace(/[^a-z]/g, '');
  useEffect(() => {
    const cv = ref.current, img = new Image(); let raf = 0, dead = false, seen = true, last = 0, kit = null;
    const t0 = performance.now() - (agent.charCodeAt(0) * 977) % 9000, gap = window.matchMedia?.('(pointer: coarse)').matches ? 31 : 0;
    const loop = now => {
      raf = 0; if (dead || !kit || !seen || document.hidden) return;
      raf = requestAnimationFrame(loop);
      if (now - last < gap) return;
      last = now; kit.draw((now - t0) / 1000);
    };
    const wake = () => { if (kit && !raf && !dead) raf = requestAnimationFrame(loop); };
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); });
    const size = new ResizeObserver(() => { const k = Math.min(window.devicePixelRatio || 1, 2), w = Math.min(1000, Math.round(cv.clientWidth * k)); if (w && Math.abs(cv.width - w) > 1) { cv.width = w; cv.height = Math.round(w / AR); if (kit) kit.draw((performance.now() - t0) / 1000); } });
    const start = () => { if (dead) return; kit = setup(cv, img, RIG[key] || ANY); if (!kit) return; size.observe(cv); io.observe(cv); kit.draw((performance.now() - t0) / 1000); setOn(true); wake(); };
    // o navegador pode tirar a placa de vídeo da aba a qualquer hora: fica a arte parada até ela voltar
    const lost = e => { e.preventDefault(); kit = null; setOn(false); };
    img.onload = start; img.src = src;
    cv.addEventListener('webglcontextlost', lost); cv.addEventListener('webglcontextrestored', start); document.addEventListener('visibilitychange', wake);
    return () => {
      dead = true; cancelAnimationFrame(raf); io.disconnect(); size.disconnect(); cv.removeEventListener('webglcontextlost', lost); cv.removeEventListener('webglcontextrestored', start); document.removeEventListener('visibilitychange', wake);
      const gl = kit?.gl; if (gl) setTimeout(() => { if (!cv.isConnected) gl.getExtension('WEBGL_lose_context')?.loseContext(); }, 1500);
    };
  }, [agent, src, key]);
  return <span className={'idle' + (on ? ' on' : '')}><img src={src} alt="" draggable="false" /><canvas ref={ref} aria-hidden="true" /></span>;
}

// Pose parada que respira: a mesma imagem do agente, deformada aos poucos na placa de vídeo. Não gasta crédito de IA
// e vale para qualquer agente. Um mapa calculado da própria imagem diz o que é tronco (firme), o que é cabelo, pano ou
// fumaça (solto), o que brilha e o que flutua separado do corpo. A cabeça e as armas vêm marcadas à mão em RIG.
import { useEffect, useRef, useState } from 'react';

export const canWarp = typeof window !== 'undefined' && 'WebGL2RenderingContext' in window && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// [cabeça x, y, raio, peito x, y, flutua?, arma ou peça dura x1, y1, x2, y2, raio], em fração da imagem.
const RIG = {
  astra: [0.5, 0.21, 0.05, 0.49, 0.34, 0, 0.4, 0, 0.385, 0.32, 0.04], breach: [0.5, 0.175, 0.045, 0.5, 0.33, 0, 0.33, 0.52, 0.4, 0.43, 0.03],
  brimstone: [0.5, 0.16, 0.045, 0.51, 0.3, 0, 0.27, 0.28, 0.73, 0.09, 0.07], chamber: [0.495, 0.175, 0.045, 0.5, 0.32, 0, 0.42, 0.56, 0.42, 0.95, 0.04],
  clove: [0.5, 0.185, 0.05, 0.44, 0.3, 1, 0.44, 0.54, 0.43, 0.64, 0.03], cypher: [0.5, 0.165, 0.055, 0.5, 0.31, 0, 0.36, 0.52, 0.33, 0.77, 0.03],
  deadlock: [0.44, 0.19, 0.05, 0.46, 0.33, 0, 0.45, 0.38, 0.56, 0.73, 0.05], fade: [0.5, 0.19, 0.045, 0.5, 0.35, 0, 0.59, 0.42, 0.61, 0.7, 0.03],
  gekko: [0.46, 0.1, 0.055, 0.52, 0.25, 0, 0.37, 0.48, 0.4, 0.61, 0.04], harbor: [0.53, 0.18, 0.045, 0.52, 0.33, 0, 0.25, 0.65, 0.43, 0.42, 0.05],
  hush: [0.555, 0.2, 0.045, 0.51, 0.29, 1], iso: [0.505, 0.19, 0.045, 0.52, 0.33, 0], jett: [0.505, 0.19, 0.045, 0.5, 0.31, 0, 0.49, 0.6, 0.5, 0.86, 0.03],
  kayo: [0.49, 0.16, 0.05, 0.5, 0.28, 0, 0.25, 0.41, 0.64, 0.48, 0.07], killjoy: [0.515, 0.19, 0.05, 0.52, 0.33, 0, 0.38, 0.47, 0.6, 0.56, 0.06],
  miks: [0.49, 0.2, 0.05, 0.5, 0.36, 0, 0.28, 0.57, 0.36, 0.49, 0.04], neon: [0.505, 0.2, 0.045, 0.49, 0.35, 0], omen: [0.5, 0.2, 0.05, 0.5, 0.34, 0, 0.26, 0.76, 0.44, 0.4, 0.04],
  phoenix: [0.5, 0.17, 0.045, 0.49, 0.35, 0], raze: [0.485, 0.2, 0.05, 0.48, 0.33, 0, 0.24, 0.66, 0.44, 0.5, 0.06],
  reyna: [0.5, 0.2, 0.045, 0.49, 0.31, 0, 0.32, 0, 0.41, 0.31, 0.06], sage: [0.495, 0.2, 0.05, 0.5, 0.33, 0, 0.6, 0.41, 0.62, 0.75, 0.03],
  skye: [0.49, 0.2, 0.05, 0.5, 0.34, 0, 0.59, 0.6, 0.69, 0.7, 0.04], sova: [0.5, 0.18, 0.045, 0.51, 0.33, 0, 0.21, 0.79, 0.6, 0.23, 0.05],
  tejo: [0.48, 0.16, 0.05, 0.48, 0.3, 0, 0.49, 0.5, 0.45, 0.65, 0.04], veto: [0.515, 0.13, 0.05, 0.51, 0.25, 0, 0.32, 0.58, 0.39, 0.46, 0.04],
  viper: [0.5, 0.19, 0.045, 0.51, 0.32, 0, 0.37, 0.46, 0.38, 0.69, 0.04], vyse: [0.505, 0.16, 0.055, 0.5, 0.26, 0, 0.42, 0.45, 0.67, 0.34, 0.04],
  waylay: [0.485, 0.22, 0.045, 0.49, 0.35, 0], yoru: [0.51, 0.18, 0.05, 0.49, 0.32, 0, 0.6, 0.47, 0.6, 0.84, 0.04],
};
const AR = 1.1;

const VERT = `#version 300 es
in vec2 a; out vec2 uv; void main() { uv = vec2(a.x, 1. - a.y); gl_Position = vec4(a * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D tex, aux, part;
uniform float t, flo; uniform vec3 head; uniform vec2 chest;
const vec2 S = vec2(${AR}, 1.);
vec2 turn(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y) - v; }
vec2 bend(vec2 p) {
  vec4 m = texture(aux, p), q = texture(part, p);
  float own = 1. - q.a * .8, h = clamp((.95 - p.y) / .8, 0., 1.1), th = t * 1.65 - h * .5, br = sin(th + .35 * sin(th)), w = 1. - m.b;
  vec2 d = vec2(0.);
  // peso passando de uma perna para a outra, com o quadril na direção contrária
  d.x += .0125 * pow(h, 1.5) * sin(t * .74 - h * .7) - .0045 * exp(-pow((h - .5) / .2, 2.)) * sin(t * .74 - .2);
  // respiração: ombros sobem e o peito abre
  d.y -= .0075 * smoothstep(.3, .72, h) * br;
  vec2 c = (p - chest) * S; d += (p - chest) * .03 * exp(-dot(c, c) / .012) * br;
  // giro leve do tronco: o meio da figura anda mais que a borda
  d.x += .008 * m.b * h * sin(t * .53 + .6);
  // cabeça inclina em torno do pescoço, sempre inteira
  float k = 1. - smoothstep(head.z * .9, head.z * 2.4, length((p - head.xy) * S));
  d += turn((p - head.xy - vec2(0., head.z * 1.5)) * S, .034 * sin(t * .61 + .4) + .015 * sin(t * 1.37)) / S * k;
  // cabelo, pano e fumaça: a onda nasce no corpo e cresce até a ponta
  vec2 f = vec2(sin(t * 2.05 - w * 5.5 + p.y * 9.), .7 * cos(t * 1.7 - w * 5. + p.x * 8.)) + .45 * vec2(sin(t * 3.3 + p.y * 17. + p.x * 6.), cos(t * 2.9 + p.x * 15. - p.y * 5.));
  d += f * .0105 * m.r * (1. - k);
  d *= own;
  // peças soltas no ar: cada uma sobe, desce e gira no seu ritmo
  float ph = q.z * 12.566;
  d += q.a * (vec2(.006 * sin(t * .9 + ph), .017 * sin(t * 1.25 + ph * 1.3)) + turn((p - q.xy) * S, .09 * sin(t * .8 + ph * .7)) / S);
  d.y += flo * .012 * sin(t * .95);
  return d;
}
void main() {
  vec2 s = uv - bend(uv);
  vec4 c = texture(tex, s, -.6) * step(0., s.y);
  float g = texture(aux, s).g, pulse = .5 + .5 * sin(t * 2.2 - s.y * 16. + s.x * 9.);
  c.rgb += c.rgb * g * (.08 + .42 * pulse);
  o = c + vec4(0., 0., 0., texture(aux, s - vec2(0., .045)).b * .5 * (1. - c.a));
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

// Lê a imagem em tamanho pequeno e devolve os dois mapas: [solto, brilho, miolo] e [centro x, centro y, ritmo, flutua].
export function maps(img, rig) {
  const w = 220, h = 200, n = w * h, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, w, h);
  const px = ctx.getImageData(0, 0, w, h).data, al = new Float32Array(n), gl = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2], hi = Math.max(r, g, b), sat = hi ? (hi - Math.min(r, g, b)) / hi : 0; al[i] = px[i * 4 + 3] / 255; gl[i] = al[i] * step(0.45, 0.8, sat) * step(120, 215, hi); }
  // pedaços separados do corpo
  const id = new Int32Array(n).fill(-1), bits = [];
  for (let s = 0; s < n; s++) {
    if (id[s] >= 0 || al[s] < 0.12) continue;
    const c = { n: 0, x: 0, y: 0, top: h }, q = [s]; id[s] = bits.length;
    while (q.length) { const i = q.pop(), x = i % w, y = (i - x) / w; c.n++; c.x += x; c.y += y; if (y < c.top) c.top = y; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy, j = Y * w + X; if (X >= 0 && Y >= 0 && X < w && Y < h && id[j] < 0 && al[j] >= 0.12) { id[j] = bits.length; q.push(j); } } }
    c.x /= c.n; c.y /= c.n; bits.push(c);
  }
  const main = bits.reduce((b, c, i) => (c.n > bits[b].n ? i : b), 0);
  bits.forEach((c, i) => { c.ground = c.top > h * 0.84; c.amt = i === main || c.ground || c.n > bits[main].n * 0.4 ? 0 : 1; c.seed = c.n >= 9 || i === main; });
  // cada ponto vazio pertence ao pedaço mais próximo, para a peça se mover inteira
  const own = new Int32Array(n).fill(-1); let wave = [];
  for (let i = 0; i < n; i++) if (id[i] >= 0 && bits[id[i]].seed) { own[i] = id[i]; wave.push(i); }
  while (wave.length) { const next = []; for (const i of wave) { const x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && own[j] < 0) { own[j] = own[i]; next.push(j); } } wave = next; }
  // miolo, pontas finas e distância do eixo do corpo
  const body = al.map((a, i) => (own[i] === main ? a : 0)), core = blur(body, w, h, 7), wide = blur(body, w, h, 13), mid = new Float32Array(h);
  for (let y = 0; y < h; y++) { let s = 0, t = 0; for (let x = 0; x < w; x++) { const v = wide[y * w + x] ** 2; s += v * x; t += v; } mid[y] = t > 0.01 ? s / t : rig[3] * w; }
  const axis = blur(mid, 1, h, 8), raw = new Float32Array(n), [, , , , , , x1, y1, x2, y2, rad] = rig;
  for (let i = 0; i < n; i++) {
    const x = i % w, y = (i - x) / w, far = Math.abs(x - axis[y]) / w;
    let v = (1 - step(0.3, 0.85, wide[i])) * (0.3 + 0.7 * step(0.04, 0.16, far)) * (1 - step(0.86, 0.95, y / h));
    if (rad) { const X = x / w, Y = y / h, dx = x2 - x1, dy = y2 - y1, k = Math.max(0, Math.min(1, ((X - x1) * dx + (Y - y1) * dy) / (dx * dx + dy * dy))); v *= step(rad * 0.8, rad * 2, Math.hypot(X - x1 - k * dx, Y - y1 - k * dy)); }
    raw[i] = v;
  }
  const loose = blur(raw, w, h, 3), glow = blur(gl, w, h, 1), A = new Uint8Array(n * 4), B = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const c = bits[own[i]] || { x: 0, y: 0, amt: 0 };
    A.set([loose[i] * 255, Math.min(1, glow[i] * 1.2) * 255, Math.min(1, core[i] * 1.15) * 255, 255], i * 4);
    B.set([(c.x / w) * 255, (c.y / h) * 255, ((c.x * 7 + c.y * 5) / w % 1) * 255, c.amt * 255], i * 4);
  }
  return { w, h, A, B };
}

function setup(cv, img, rig) {
  const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (import.meta.env?.DEV) console.error(gl.getProgramInfoLog(pr), ...gl.getAttachedShaders(pr).map(s => gl.getShaderInfoLog(s))); return null; }
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = k => gl.getUniformLocation(pr, k), m = maps(img, rig);
  const tex = (slot, name, min, mag, load) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag); load(); gl.uniform1i(u(name), slot); };
  const raw = d => () => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, m.w, m.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); };
  tex(0, 'tex', gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, () => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); });
  tex(1, 'aux', gl.LINEAR, gl.LINEAR, raw(m.A)); tex(2, 'part', gl.NEAREST, gl.NEAREST, raw(m.B));
  gl.uniform3f(u('head'), rig[0], rig[1], rig[2]); gl.uniform2f(u('chest'), rig[3], rig[4]); gl.uniform1f(u('flo'), rig[5]);
  const ut = u('t');
  return { gl, draw(t) { gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(ut, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } };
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
    const start = () => { if (dead) return; kit = setup(cv, img, RIG[key] || [0.5, 0.19, 0.05, 0.5, 0.33, 0]); if (!kit) return; size.observe(cv); io.observe(cv); kit.draw((performance.now() - t0) / 1000); setOn(true); wake(); };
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

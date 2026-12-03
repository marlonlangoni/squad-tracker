# Tira o fundo verde dos vídeos de pose "idle" e gera as animações dos cards da tela inicial.
# Uso (na pasta do projeto):  python tools/key-idle.py
# Precisa de ffmpeg no PATH e de numpy, scipy e Pillow.
# Entrada:  Assets/Agents Pose - card/<Agente>.mp4  (720x720, fundo verde chapado)
# Saída:    site/public/assets/agents/idle/<agente>.webm  (VP9 com transparência, em loop)
#           site/public/assets/agents/idle/<agente>.webp  (primeiro quadro, para quem não toca o vídeo)
import os, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'Assets', 'Agents Pose - card')
OUT = os.path.join(ROOT, 'site', 'public', 'assets', 'agents', 'idle')
W = H = 720
PAD = 36          # 792x720: mesma proporção das poses estáticas (1000x908), para o card não mudar de enquadramento
FADE = 12         # quadros de transição entre o fim e o começo, para o loop não dar pulo
FPS = 24


def frames(src):
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', src, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    while True:
        b = p.stdout.read(W * H * 3)
        if len(b) < W * H * 3:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3).astype(np.float32)


def key_color(f):
    # Cada vídeo veio com um verde diferente: usa a mediana das bordas.
    border = np.concatenate([f[:12].reshape(-1, 3), f[-12:].reshape(-1, 3), f[:, :12].reshape(-1, 3), f[:, -12:].reshape(-1, 3)])
    return np.median(border, 0)


def key(f, K, lo=0.30, hi=0.62):
    R, G, B = f[..., 0], f[..., 1], f[..., 2]
    g = G - np.maximum(R, B)                    # quanto o pixel é "verde de fundo"
    Kg = K[1] - max(K[0], K[2])
    a = 1 - np.clip((g - lo * Kg) / ((hi - lo) * Kg), 0, 1)
    # Some com respingos soltos (menos de 40 px) que sobram do fundo.
    lab, n = ndimage.label(a > 0.05)
    if n:
        sizes = ndimage.sum(a > 0.05, lab, range(1, n + 1))
        a = a * np.isin(lab, 1 + np.where(sizes >= 40)[0])
    rgb = f.copy()
    rgb[..., 1] = np.minimum(G, np.maximum(R, B))  # tira o verde que vaza nas bordas
    return rgb, a


def fix_astra(f):
    # O vídeo da Astra veio com duas linhas brancas finas (uma horizontal, uma vertical): interpola os vizinhos.
    f = f.copy()
    a, b = f[452], f[459]
    for i, y in enumerate(range(453, 459)):
        f[y, 150:680] = (a[150:680] * (6 - i) + b[150:680] * (i + 1)) / 7
    l, r = f[530:670, 438], f[530:670, 449]
    for i, x in enumerate(range(439, 449)):
        f[530:670, x] = (l * (10 - i) + r * (i + 1)) / 11
    return f


def build(name):
    src = os.path.join(SRC, name + '.mp4')
    raw = list(frames(src))
    if name.lower() == 'astra':
        raw = [fix_astra(f) for f in raw]
    K = key_color(raw[0])
    keyed = [key(f, K) for f in raw]
    # Loop sem pulo: os últimos FADE quadros se misturam com os primeiros (cor pré-multiplicada pelo alfa).
    n = len(keyed)
    loop = []
    for j in range(n - FADE):
        if j < FADE:
            w = j / FADE
            (c1, a1), (c0, a0) = keyed[n - FADE + j], keyed[j]
            a = a1 * (1 - w) + a0 * w
            c = (c1 * a1[..., None] * (1 - w) + c0 * a0[..., None] * w) / np.maximum(a, 1e-4)[..., None]
            loop.append((c, a))
        else:
            loop.append(keyed[j])

    slug = name.lower()
    os.makedirs(OUT, exist_ok=True)
    webm = os.path.join(OUT, slug + '.webm')
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{W + 2 * PAD}x{H}', '-r', str(FPS), '-i', '-',
                            '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '32', '-deadline', 'good', '-row-mt', '1',
                            '-auto-alt-ref', '0', '-an', webm], stdin=subprocess.PIPE)
    first = None
    for c, a in loop:
        rgba = np.zeros((H, W + 2 * PAD, 4), np.uint8)
        rgba[:, PAD:PAD + W, :3] = c.clip(0, 255)
        rgba[:, PAD:PAD + W, 3] = (a * 255).clip(0, 255)
        if first is None:
            first = rgba
        enc.stdin.write(rgba.tobytes())
    enc.stdin.close()
    enc.wait()
    Image.fromarray(first, 'RGBA').save(os.path.join(OUT, slug + '.webp'), quality=88, method=6)
    print(f'{slug}: {len(loop)} quadros, {os.path.getsize(webm) // 1024} KB')


if __name__ == '__main__':
    names = sys.argv[1:] or [os.path.splitext(f)[0] for f in sorted(os.listdir(SRC)) if f.lower().endswith('.mp4')]
    for nm in names:
        build(nm)

"""Builds the Doodle Guess robot: drawings it can draw and a tiny recognizer so it can guess.

Run by hand (needs numpy and the network); the outputs are committed, so the app never goes online:

    python tools/make-robot-doodles.py [cache-dir]

Data: the Quick, Draw! dataset (simplified strokes), CC BY 4.0, see THIRD_PARTY_NOTICES.md. Only the first slice of
each category file is fetched (an HTTP range), which holds plenty of drawings.

Writes
  content/doodle-guess/robot-doodles.json  word -> a few drawings, each a list of strokes [[x...], [y...]] in 0..255
  content/doodle-guess/robot-model.json    a 784 -> H -> C network (int8 weights), its classes, and a parity check

The rasterizer here must match `rasterize` in src/modules/doodle-guess/robot.ts exactly (robot.test.ts checks it
through the parity sample).
"""

import base64
import json
import math
import os
import sys
import urllib.parse
import urllib.request

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORDS = os.path.join(ROOT, 'content', 'doodle-guess', 'words.json')
OUT_DOODLES = os.path.join(ROOT, 'content', 'doodle-guess', 'robot-doodles.json')
OUT_MODEL = os.path.join(ROOT, 'content', 'doodle-guess', 'robot-model.json')
URL = 'https://storage.googleapis.com/quickdraw_dataset/full/simplified/{}.ndjson'
FETCH_BYTES = 900_000
LEVELS = ['easy', 'medium']
# Our word -> the dataset's category name, where they differ.
ALIAS = {
    'boat': 'sailboat',
    'drum': 'drums',
    'glasses': 'eyeglasses',
    'turtle': 'sea turtle',
    'fire': 'campfire',
    'fire truck': 'firetruck',
    'swing': 'swing set',
    'swimming pool': 'pool',
    'teddy bear': 'teddy-bear',
}
CATEGORIES_URL = 'https://raw.githubusercontent.com/googlecreativelab/quickdraw-dataset/master/categories.txt'

SIZE = 28
FIT = 22.0
RADIUS = 0.9
FEATHER = 0.9
HIDDEN = 192
PER_WORD_DOODLES = 5
TRAIN_PER_CLASS = 700


def fetch(url, cache, name, limit=None):
    path = os.path.join(cache, name)
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={'Range': f'bytes=0-{limit - 1}'} if limit else {})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        with open(path, 'wb') as f:
            f.write(data)
    with open(path, 'rb') as f:
        return f.read().decode('utf-8', 'ignore')


def rasterize(strokes):
    """Strokes [[xs], [ys]] -> SIZE*SIZE floats in 0..1, the drawing scaled to fit FIT px and centered."""
    xs = [x for s in strokes for x in s[0]]
    ys = [y for s in strokes for y in s[1]]
    img = np.zeros((SIZE, SIZE))
    if not xs:
        return img.ravel()
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    span = max(x1 - x0, y1 - y0, 1e-9)
    k = FIT / span
    ox = (SIZE - (x1 - x0) * k) / 2 - x0 * k
    oy = (SIZE - (y1 - y0) * k) / 2 - y0 * k
    segs = []
    for sx, sy in strokes:
        pts = [(x * k + ox, y * k + oy) for x, y in zip(sx, sy)]
        if len(pts) == 1:
            pts = pts * 2
        for a, b in zip(pts, pts[1:]):
            segs.append((a[0], a[1], b[0], b[1]))
    seg = np.array(segs)
    cx = np.arange(SIZE) + 0.5
    px, py = np.meshgrid(cx, cx)  # py: row (y), px: column (x)
    px = px.ravel()[:, None]
    py = py.ravel()[:, None]
    ax, ay, bx, by = seg[:, 0][None], seg[:, 1][None], seg[:, 2][None], seg[:, 3][None]
    dx, dy = bx - ax, by - ay
    ll = dx * dx + dy * dy
    t = np.where(ll > 0, ((px - ax) * dx + (py - ay) * dy) / np.where(ll > 0, ll, 1), 0)
    t = np.clip(t, 0, 1)
    qx, qy = ax + t * dx - px, ay + t * dy - py
    d = np.sqrt(qx * qx + qy * qy).min(axis=1)
    v = np.clip(1 - (d - RADIUS) / FEATHER, 0, 1)
    return v


def jitter(strokes, rng):
    """A slightly rotated, stretched copy, so the robot copes with wobbly drawings."""
    a = rng.uniform(-0.25, 0.25)
    sx, sy = rng.uniform(0.8, 1.2), rng.uniform(0.8, 1.2)
    c, s = math.cos(a), math.sin(a)
    out = []
    for xs, ys in strokes:
        out.append([[(x * c - y * s) * sx for x, y in zip(xs, ys)], [(x * s + y * c) * sy for x, y in zip(xs, ys)]])
    return out


def main():
    cache = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', '.quickdraw-cache')
    os.makedirs(cache, exist_ok=True)
    cats = set(fetch(CATEGORIES_URL, cache, 'categories.txt').split('\n'))
    words = json.load(open(WORDS, encoding='utf-8'))
    classes = []
    for level in LEVELS:
        for w in words[level]:
            cat = ALIAS.get(w['word'], w['word'])
            if cat in cats and w['word'] not in classes:
                classes.append(w['word'])
    print(len(classes), 'classes')

    rng = np.random.default_rng(7)
    data = {}
    for i, word in enumerate(classes):
        cat = ALIAS.get(word, word)
        text = fetch(URL.format(urllib.parse.quote(cat)), cache, cat + '.ndjson', FETCH_BYTES)
        drawings = []
        for line in text.split('\n'):
            try:
                d = json.loads(line)
            except ValueError:
                continue
            if d.get('recognized'):
                drawings.append(d['drawing'])
        data[word] = drawings
        print(f'{i + 1}/{len(classes)} {word}: {len(drawings)}', flush=True)

    X, Y, Xv, Yv = [], [], [], []
    for ci, word in enumerate(classes):
        ds = data[word][: TRAIN_PER_CLASS + 100]
        for j, d in enumerate(ds):
            if j < 100:
                Xv.append(rasterize(d))
                Yv.append(ci)
            else:
                X.append(rasterize(d))
                Y.append(ci)
                X.append(rasterize(jitter(d, rng)))
                Y.append(ci)
    X, Y, Xv, Yv = np.array(X, np.float32), np.array(Y), np.array(Xv, np.float32), np.array(Yv)
    print('train', X.shape, 'val', Xv.shape, flush=True)

    C = len(classes)
    W1 = rng.normal(0, math.sqrt(2 / 784), (784, HIDDEN)).astype(np.float32)
    b1 = np.zeros(HIDDEN, np.float32)
    W2 = rng.normal(0, math.sqrt(2 / HIDDEN), (HIDDEN, C)).astype(np.float32)
    b2 = np.zeros(C, np.float32)
    params = [W1, b1, W2, b2]
    m = [np.zeros_like(p) for p in params]
    v = [np.zeros_like(p) for p in params]
    lr, step = 0.002, 0

    def forward(x, ps):
        h = np.maximum(x @ ps[0] + ps[1], 0)
        return h, h @ ps[2] + ps[3]

    for epoch in range(14):
        order = rng.permutation(len(X))
        for s in range(0, len(X), 256):
            idx = order[s : s + 256]
            x, y = X[idx], Y[idx]
            h, z = forward(x, params)
            z = z - z.max(1, keepdims=True)
            p = np.exp(z)
            p /= p.sum(1, keepdims=True)
            p[np.arange(len(y)), y] -= 1
            p /= len(y)
            gW2 = h.T @ p + 1e-4 * params[2]
            gb2 = p.sum(0)
            dh = (p @ params[2].T) * (h > 0)
            gW1 = x.T @ dh + 1e-4 * params[0]
            gb1 = dh.sum(0)
            step += 1
            for k, g in enumerate([gW1, gb1, gW2, gb2]):
                m[k] = 0.9 * m[k] + 0.1 * g
                v[k] = 0.999 * v[k] + 0.001 * g * g
                params[k] -= lr * (m[k] / (1 - 0.9**step)) / (np.sqrt(v[k] / (1 - 0.999**step)) + 1e-8)
        lr *= 0.8
        _, zv = forward(Xv, params)
        top = np.argsort(-zv, 1)
        print(f'epoch {epoch}: val top1 {np.mean(top[:, 0] == Yv):.3f} top3 {np.mean((top[:, :3] == Yv[:, None]).any(1)):.3f}', flush=True)

    # int8 weights, one scale per matrix; the app dequantizes. Evaluate the quantized net.
    def q(a):
        s = float(np.abs(a).max()) / 127
        return np.round(a / s).astype(np.int8), s

    q1, s1 = q(params[0])
    q2, s2 = q(params[2])
    qp = [q1.astype(np.float32) * s1, params[1], q2.astype(np.float32) * s2, params[3]]
    _, zv = forward(Xv, qp)
    print(f'quantized val top1 {np.mean(zv.argmax(1) == Yv):.3f}')

    # Drawings for the robot: ones the net itself recognizes surely, with a few strokes.
    doodles = {}
    for ci, word in enumerate(classes):
        picks = []
        for d in data[word][TRAIN_PER_CLASS + 100 :] + data[word][:100]:
            n = sum(len(s[0]) for s in d)
            if not (2 <= len(d) <= 14 and 12 <= n <= 160):
                continue
            _, z = forward(rasterize(d)[None].astype(np.float32), qp)
            z = z[0] - z[0].max()
            pr = np.exp(z) / np.exp(z).sum()
            if pr.argmax() == ci and pr[ci] > 0.6:
                picks.append(d)
            if len(picks) >= PER_WORD_DOODLES:
                break
        doodles[word] = picks
        if len(picks) < PER_WORD_DOODLES:
            print('few doodles for', word, len(picks))
    doodles = {w: d for w, d in doodles.items() if d}
    with open(OUT_DOODLES, 'w', encoding='utf-8') as f:
        json.dump(doodles, f, separators=(',', ':'))

    sample = doodles[classes[0]][0]
    _, z = forward(rasterize(sample)[None].astype(np.float32), qp)
    model = {
        'source': 'Quick, Draw! dataset (CC BY 4.0), trained by tools/make-robot-doodles.py',
        'size': SIZE,
        'hidden': HIDDEN,
        'classes': classes,
        'w1': base64.b64encode(q1.tobytes()).decode(),
        's1': s1,
        'b1': [round(float(x), 6) for x in params[1]],
        'w2': base64.b64encode(q2.tobytes()).decode(),
        's2': s2,
        'b2': [round(float(x), 6) for x in params[3]],
        'check': {'word': classes[0], 'pixels': [round(float(x), 6) for x in rasterize(sample)], 'logits': [round(float(x), 4) for x in z[0]]},
    }
    with open(OUT_MODEL, 'w', encoding='utf-8') as f:
        json.dump(model, f, separators=(',', ':'))
    print('wrote', OUT_DOODLES, os.path.getsize(OUT_DOODLES), OUT_MODEL, os.path.getsize(OUT_MODEL))


if __name__ == '__main__':
    main()

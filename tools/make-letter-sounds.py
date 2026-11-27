"""Cuts the built-in letter sounds (T-01) out of Wikipedia's IPA recordings on Wikimedia Commons.

    python tools/make-letter-sounds.py <folder with the downloaded .ogg files>

Writes content/phonics/audio/<sound id>.mp3. Sources, authors and licenses are listed in THIRD_PARTY_NOTICES.md;
the clips are derivatives and keep their CC BY-SA 3.0 license.

The consonant recordings are syllables, so each sound is cut out at hand-picked times (see SOURCES).
x = k+s, qu = k+w and ai = e+ee are joined from finished sounds. Needs ffmpeg on PATH and numpy.
"""
import os
import subprocess
import sys

import numpy as np

SR = 22050
FRAME = 0.01  # seconds per analysis frame
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'content', 'phonics', 'audio')

# sound id -> (kind, file, start s, end s). The recordings are syllables ("ma ... ama"), so each sound is cut out by
# hand-picked times, read off a loudness/brightness map of each file:
#   vowel  an isolated vowel (start/end None: the whole sound)
#   held   a sound you can hold (m, s, l, sh, ...), taken from between two vowels and stretched to HOLD seconds
#   short  a stop or glide (p, t, w, ...) at the start of a syllable, plus about 0.1 s of the vowel fading out, so it
#          is heard as a sound and not a click
SOURCES = {
    'a': ('vowel', 'Near-open_front_unrounded_vowel.ogg', None, None),
    'i': ('vowel', 'Near-close_near-front_unrounded_vowel.ogg', None, None),
    'o': ('vowel', 'Open_back_rounded_vowel.ogg', None, None),
    'e': ('vowel', 'Open-mid_front_unrounded_vowel.ogg', None, None),
    'u': ('vowel', 'Open-mid_back_unrounded_vowel.ogg', None, None),
    'ee': ('vowel', 'Close_front_unrounded_vowel.ogg', None, None),
    'oo': ('vowel', 'Close_back_rounded_vowel.ogg', None, None),
    'ai-e': ('vowel', 'Close-mid_front_unrounded_vowel.ogg', None, None),
    's': ('held', 'Voiceless_alveolar_sibilant.ogg', 1.68, 1.98),
    'sh': ('held', 'Voiceless_palato-alveolar_sibilant.ogg', 1.56, 1.90),
    'z': ('held', 'Voiced_alveolar_sibilant.ogg', 1.33, 1.59),
    'm': ('held', 'Bilabial_nasal.ogg', 1.27, 1.49),
    'n': ('held', 'Alveolar_nasal.ogg', 1.48, 1.70),
    'ng': ('held', 'Velar_nasal.ogg', 1.18, 1.40),
    'l': ('held', 'Alveolar_lateral_approximant.ogg', 1.36, 1.64),
    'r': ('held', 'Alveolar_approximant.ogg', 0.86, 1.18),
    'th': ('held', 'Voiceless_dental_fricative.ogg', 1.34, 1.63),
    'f': ('held', 'Voiceless_labiodental_fricative.ogg', 0.20, 0.51),
    'v': ('held', 'Voiced_labiodental_fricative.ogg', 0.24, 0.48),
    'h': ('short', 'Voiceless_glottal_fricative.ogg', 0.25, 0.62),
    'p': ('short', 'Voiceless_bilabial_plosive.ogg', 0.97, 1.19),
    't': ('short', 'Voiceless_alveolar_plosive.ogg', 0.17, 0.37),
    'k': ('short', 'Voiceless_velar_plosive.ogg', 0.16, 0.38),
    'b': ('short', 'Voiced_bilabial_plosive.ogg', 0.16, 0.38),
    'd': ('short', 'Voiced_alveolar_plosive.ogg', 0.16, 0.38),
    'g': ('short', 'Voiced_velar_plosive_02.ogg', 0.17, 0.39),
    'w': ('short', 'Voiced_labio-velar_approximant.ogg', 0.01, 0.35),
    'y': ('short', 'Palatal_approximant.ogg', 0.23, 0.54),
    'j': ('short', 'Voiced_palato-alveolar_affricate.ogg', 0.02, 0.27),
    'ch': ('short', 'Voiceless_palato-alveolar_affricate.ogg', 0.17, 0.48),
}
JOINS = {'x': ('k', 's'), 'qu': ('k', 'w'), 'ai': ('ai-e', 'ee')}
HOLD = 0.6  # held sounds are stretched to at least this long


def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def frames(x):
    n = int(SR * FRAME)
    rms, cen = [], []
    fr = np.fft.rfftfreq(n, 1 / SR)
    for i in range(0, len(x) - n, n):
        w = x[i:i + n]
        rms.append(np.sqrt(np.mean(w ** 2)))
        f = np.abs(np.fft.rfft(w * np.hanning(n)))
        cen.append((f * fr).sum() / max(f.sum(), 1e-9))
    return np.array(rms), np.array(cen)


def segments(rms, floor=0.1):
    """Runs of frames louder than `floor` of the peak, merged across gaps under 60 ms."""
    on = rms > floor * rms.max()
    segs, start = [], None
    for i, v in enumerate(on):
        if v and start is None:
            start = i
        if not v and start is not None:
            segs.append([start, i])
            start = None
    if start is not None:
        segs.append([start, len(on)])
    merged = []
    for s in segs:
        if merged and s[0] - merged[-1][1] < 6:
            merged[-1][1] = s[1]
        else:
            merged.append(s)
    return [s for s in merged if s[1] - s[0] >= 8]


def cut(kind, x, start, end):
    if kind == 'vowel':
        rms, _ = frames(x)
        a, b = segments(rms)[0]
        n = int(SR * FRAME)
        return x[a * n:b * n]
    return x[int(start * SR):int(end * SR)]


def finish(y, method):
    if method == 'held' and len(y) < HOLD * SR:
        y = stretch(y, HOLD * SR / len(y))
    y = y - np.mean(y)
    # A quick fade in keeps the start crisp; a longer fade out lets short sounds end softly instead of being cut off.
    f = min(int(0.01 * SR), len(y) // 4)
    g = min(int((0.08 if method == 'short' else 0.04) * SR), len(y) // 2)
    env = np.ones(len(y))
    env[:f] = np.linspace(0, 1, f)
    env[-g:] = np.linspace(1, 0, g) ** 1.5
    y = y * env
    return y / max(np.abs(y).max(), 1e-9) * 0.8


def stretch(y, factor):
    """Pitch-preserving slow-down with ffmpeg's atempo (each stage between 0.5 and 1)."""
    tempo, chain = 1 / factor, []
    while tempo < 0.5:
        chain.append('atempo=0.5')
        tempo /= 0.5
    chain.append(f'atempo={tempo:.4f}')
    pcm = (y * 32767).astype(np.int16).tobytes()
    out = subprocess.run(['ffmpeg', '-v', 'quiet', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af',
                          ','.join(chain), '-f', 's16le', '-'], input=pcm, capture_output=True, check=True).stdout
    return np.frombuffer(out, np.int16).astype(np.float32) / 32768


def write(sound_id, y):
    pcm = (np.concatenate([np.zeros(int(0.05 * SR)), y, np.zeros(int(0.1 * SR))]) * 32767).astype(np.int16).tobytes()
    path = os.path.join(OUT, f'{sound_id}.mp3')
    subprocess.run(['ffmpeg', '-v', 'quiet', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a',
                    'libmp3lame', '-b:a', '64k', path], input=pcm, check=True)
    print(f'{sound_id:3} {len(y) / SR:.2f}s')


def main(src):
    os.makedirs(OUT, exist_ok=True)
    done = {}
    for sid, (kind, fn, start, end) in SOURCES.items():
        done[sid] = finish(cut(kind, load(os.path.join(src, fn)), start, end), kind)
        if not sid.endswith('-e'):
            write(sid, done[sid])
    for sid, (first, second) in JOINS.items():
        write(sid, finish(np.concatenate([done[first], done[second]]), 'join'))


if __name__ == '__main__':
    main(sys.argv[1])

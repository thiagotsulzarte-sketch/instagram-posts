# Gera uma trilha simples e animada (sem direitos autorais, feita do zero) + efeitos.
# Uso: python3 musica.py <saida.wav> <duracao_s> [tempos_ding separados por vírgula] [tempos_tick separados por vírgula]
import sys, wave, numpy as np
out, dur = sys.argv[1], float(sys.argv[2])
dings = [float(x) for x in sys.argv[3].split(',')] if len(sys.argv) > 3 and sys.argv[3] else []
ticks = [float(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 and sys.argv[4] else []
whooshes = [float(x) for x in sys.argv[5].split(',')] if len(sys.argv) > 5 and sys.argv[5] else []  # transição de slide
SR = 44100; N = int(SR * dur); t = np.arange(N) / SR
mix = np.zeros(N)
bpm = 118; beat = 60 / bpm
def add(sig, at, gain=1.0):
    i = int(at * SR)
    if i >= N: return
    seg = sig[: N - i]; mix[i:i + len(seg)] += seg * gain
def env(n, a=0.005, d=0.2):
    x = np.arange(n) / SR
    return np.minimum(1, x / a) * np.exp(-x / d)
def kick():
    n = int(.35 * SR); x = np.arange(n) / SR
    f = 120 * np.exp(-x * 18) + 45
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, .002, .12)
def hat():
    n = int(.06 * SR); return np.random.default_rng(1).uniform(-1, 1, n) * env(n, .001, .015)
def clap():
    n = int(.2 * SR); r = np.random.default_rng(2).uniform(-1, 1, n)
    return r * env(n, .002, .05)
def tone(freq, length, kind='saw', d=0.25):
    n = int(length * SR); x = np.arange(n) / SR
    if kind == 'saw': s = 2 * ((x * freq) % 1) - 1
    elif kind == 'sq': s = np.sign(np.sin(2 * np.pi * freq * x))
    else: s = np.sin(2 * np.pi * freq * x)
    return s * env(n, .005, d)
# progressão Am - F - C - G (1 compasso cada)
chords = [(220.0, [220.0, 261.63, 329.63]), (174.61, [174.61, 220.0, 261.63]),
          (130.81, [261.63, 329.63, 392.0]), (196.0, [196.0, 246.94, 293.66])]
bar = 4 * beat; nbars = int(dur / bar) + 1
for b in range(nbars):
    t0 = b * bar; root, ch = chords[b % 4]
    for k in range(4):
        add(kick(), t0 + k * beat, .9)
        if k in (1, 3): add(clap(), t0 + k * beat, .25)
    for k in range(8):
        add(hat(), t0 + k * beat / 2 + (beat / 2 if False else 0), .12 if k % 2 else .07)
        add(tone(root / 2, beat / 2, 'sq', .12), t0 + k * beat / 2, .10)  # baixo em colcheias
    for k in (0, 1.5, 2.5, 3):  # acordes "pluck"
        for f in ch: add(tone(f, .4, 'saw', .12), t0 + k * beat, .045)
# fade in/out
fade = np.ones(N); fi = int(.6 * SR); fo = int(1.5 * SR)
fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo)
mix *= fade * 0.55
for d in dings:  # "ding" da resposta
    add(tone(1318.5, .6, 'sine', .25) + .5 * tone(1975.5, .6, 'sine', .18), d, .35)
for k in ticks:  # tique do cronômetro
    add(tone(2000, .03, 'sine', .01), k, .25)
for k in whooshes:  # whoosh: ruído com volume em sino e brilho subindo
    n = int(.32 * SR); x = np.linspace(0, 1, n)
    r = np.random.default_rng(int(k * 100)).uniform(-1, 1, n)
    a = .35; lp = np.zeros(n); y = 0.0
    for j in range(n):
        a = .05 + .55 * x[j]; y += a * (r[j] - y); lp[j] = y
    add(lp * np.sin(np.pi * x) ** 2, k, .9)
mix = np.clip(mix / max(1e-9, np.abs(mix).max()) * 0.85, -1, 1)
data = (mix * 32767).astype(np.int16)
with wave.open(out, 'w') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(data.tobytes())
print(out, dur)

#!/usr/bin/env python3
"""BlindJam's own tune played by modelled instruments, in stereo and in a room.  band.py FOLDER [SECONDS]
The notes are those of jam_demo_controller.js. tune.mjs renders the bare synthesizer of the home page; films use this one.
Writes drums, bass, guitar, melody, vocals (a whistle) and the clicks press and land. Only numpy, no samples: all of it is ours."""
import sys, wave
from functools import lru_cache
from pathlib import Path
import numpy as np

SR, STEP = 48000, 60 / 108 / 4
ROOTS = [45, 41, 48, 43]
CHORDS = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]]
RIFF = {0: 76, 3: 74, 6: 72, 10: 69, 12: 72, 16: 77, 19: 76, 22: 72, 28: 69, 32: 79, 35: 76, 38: 74, 42: 72, 48: 74, 51: 71, 54: 67, 58: 71, 60: 74}
VOICE = {0: (69, 10), 12: (72, 6), 20: (72, 8), 30: (69, 4), 34: (67, 10), 46: (71, 4), 50: (74, 12)}
rng = np.random.default_rng(7)
hz = lambda note: 440 * 2 ** ((note - 69) / 12)
secs = lambda s: np.arange(int(s * SR)) / SR
noise = lambda s: rng.standard_normal(int(s * SR))


def shape(x, *curve):
    """Filters by a drawn curve: pairs of frequency and dB, straight lines between them."""
    f = np.fft.rfftfreq(len(x) + SR // 4, 1 / SR)
    at, db = zip(*curve)
    return np.fft.irfft(np.fft.rfft(x, len(x) + SR // 4) * 10 ** (np.interp(np.log10(f + 1), np.log10(np.array(at) + 1), db) / 20))[:len(x)]


def fade(x, s=0.004):
    n = min(len(x), int(s * SR))
    x[-n:] *= np.linspace(1, 0, n)
    return x


@lru_cache(None)
def kick():
    t = secs(0.32)
    body = np.sin(2 * np.pi * np.cumsum(53 + 130 * np.exp(-t / 0.018) + 260 * np.exp(-t / 0.004)) / SR) * np.exp(-t / 0.07)
    click = shape(noise(0.32), (0, -60), (1500, -20), (3500, 0), (8000, 0), (16000, -12)) * np.exp(-t / 0.0035)
    return fade(np.tanh(1.3 * body) + 0.8 * click)


@lru_cache(None)
def snare(take):
    t = secs(0.3)
    shell = (np.sin(2 * np.pi * (188 * t + 1.1 * (1 - np.exp(-t / 0.012)))) + 0.6 * np.sin(2 * np.pi * 331 * t)) * np.exp(-t / 0.045)
    wires = shape(noise(0.3), (0, -60), (700, -18), (1800, 0), (5200, 4), (11000, 0), (18000, -14)) * (0.75 * np.exp(-t / 0.055) + 0.35 * np.exp(-t / 0.012))
    clap = shape(noise(0.3), (0, -60), (600, -20), (1300, 3), (3000, 0), (9000, -12)) * sum(np.where(t >= d, np.exp(-np.maximum(0, t - d) / (0.006 if d < 0.02 else 0.05)), 0) for d in (0, 0.009, 0.021))
    return fade(np.tanh(0.75 * shell + 0.62 * wires + 0.3 * clap))


@lru_cache(None)
def hat(take, long):
    s = 0.3 if long else 0.09
    t = secs(s)
    metal = sum(np.sign(np.sin(2 * np.pi * f * t + take)) for f in (3170, 4110, 5440, 6790, 8210, 10530)) / 6
    x = shape(0.7 * metal + 0.5 * noise(s), (0, -80), (5000, -34), (7800, 0), (13000, 2), (20000, -10))
    return fade(x * np.exp(-t / (0.075 if long else 0.017)))


@lru_cache(None)
def bass(note, length, take):
    t, f = secs(length + 0.05), hz(note)
    x = sum(np.sin(2 * np.pi * f * k * t * np.sqrt(1 + 0.00012 * k * k)) * abs(np.sin(np.pi * k * 0.21)) / k ** 0.75 * np.exp(-t * (1.6 + 1.5 * k)) for k in range(1, 24))
    pick = shape(noise(len(t) / SR), (0, -60), (700, -8), (2400, 0), (5000, -8), (12000, -30)) * np.exp(-t / 0.005)
    x = np.tanh(1.25 * x) + 0.4 * pick
    n = int(0.03 * SR)
    x[-n:] *= np.linspace(1, 0, n) ** 2
    return x


@lru_cache(None)
def string(note, length, take):
    """A plucked string: a short burst goes round and round and loses its highs, like Karplus and Strong's."""
    n = int(SR / hz(note)); rate = n + 0.5
    burst = shape(np.random.default_rng(note * 9 + take).uniform(-1, 1, n * 4), (0, 0), (2500, 0), (7000, -5), (16000, -20))[:n]
    pluck = burst - np.roll(burst, int(n * 0.17))
    size = int((length + 0.08) * SR) + 2 * n
    out, row = [pluck], pluck
    while sum(map(len, out)) < size:
        row = 0.996 * (0.55 * row + 0.45 * np.concatenate([[row[-1]], row[:-1]]))
        out.append(row)
    x = np.concatenate(out)
    x = np.interp(np.arange(int((length + 0.08) * SR)) * rate / (SR / hz(note)), np.arange(len(x)), x)
    m = int(0.05 * SR)
    x[-m:] *= np.linspace(1, 0, m) ** 2
    return x


@lru_cache(None)
def mallet(note):
    """A marimba bar: its tone, the fourth and tenth partial, and the knock of the stick."""
    t, f = secs(0.75), hz(note)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.13) + 0.42 * np.sin(2 * np.pi * 3.93 * f * t) * np.exp(-t / 0.045) + 0.16 * np.sin(2 * np.pi * 9.5 * f * t) * np.exp(-t / 0.014)
    knock = shape(noise(0.75), (0, -60), (900, -8), (2600, 0), (6500, -4), (14000, -24)) * np.exp(-t / 0.004)
    return fade(x + 0.6 * knock, 0.05)


def whistle(notes, seconds):
    """Somebody whistles: nearly a pure tone that slides from note to note, with breath in it."""
    n = int(seconds * SR); pitch, level = np.zeros(n), np.zeros(n)
    for at, note, length in notes:
        a, b = int(at * SR), min(n, int((at + length) * SR))
        t = np.arange(b - a) / SR
        pitch[a:b] = hz(note + 12) * 2 ** ((-0.9 * np.exp(-t / 0.035) + 0.22 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.2) / 0.3, 0, 1)) / 12)
        level[a:b] = np.clip(t / 0.03, 0, 1) * np.clip((t[-1] - t) / 0.06, 0, 1) * (0.85 + 0.15 * np.exp(-t / 0.08))
    phase = 2 * np.pi * np.cumsum(pitch) / SR
    air = shape(rng.standard_normal(n), (0, -60), (1200, -20), (2500, 0), (7000, -4), (14000, -16))
    return level * (np.sin(phase) + 0.09 * np.sin(2 * phase) + 0.03 * np.sin(3 * phase) + 0.07 * air)


class Stem:
    def __init__(self, seconds): self.x = np.zeros((2, int(seconds * SR) + SR))

    def add(self, sound, at, gain=1.0, pan=0.0):
        a = int(round(at * SR)); b = min(self.x.shape[1], a + len(sound))
        if a >= 0 and b > a:
            for side, g in enumerate((np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4))): self.x[side, a:b] += sound[:b - a] * gain * g


def room(x, wet, long=0.42):
    """A small bright room, different left and right; no lows go in, so it cannot get muddy."""
    out = []
    for side in (0, 1):
        t = secs(long * 1.6); tail = np.random.default_rng(40 + side).standard_normal(len(t)) * np.exp(-t / (long / 5)) * np.clip((t - 0.008) / 0.006, 0, 1)
        tail = shape(tail, (0, -80), (300, -30), (700, -3), (2000, 0), (7000, -4), (15000, -18)); tail /= np.sqrt((tail ** 2).sum())
        n = x.shape[1] + len(tail)
        out.append(x[side] + wet * np.fft.irfft(np.fft.rfft(x.mean(0), n) * np.fft.rfft(tail, n), n)[:x.shape[1]])
    return np.array(out)


def save(path, x, level):
    """`level` is the loudness of the sounding parts, in dB."""
    x = np.atleast_2d(x); m = np.abs(x).max(0); loud = np.sqrt((x[:, m > m.max() * 0.02] ** 2).mean())
    x = x * 10 ** (level / 20) / loud; x = x / max(1, np.abs(x).max() / 0.95)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(len(x)); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x.T * 32767).astype("<i2").tobytes())


def main():
    folder, seconds = Path(sys.argv[1]), float(sys.argv[2]) if len(sys.argv) > 2 else 82
    folder.mkdir(parents=True, exist_ok=True)
    parts = {p: Stem(seconds) for p in ("drums", "bass", "guitar", "melody")}
    hit, kicks, sung = lambda spread: 1 + spread * rng.uniform(-1, 1), [], []
    for i in range(int(seconds / STEP)):
        step, beat, bar = i % 64, i % 16, i % 64 // 16
        at = i * STEP; loose = at + rng.uniform(0, 0.005)
        d = parts["drums"]
        if beat in (0, 7, 10): d.add(kick(), at, 1.0 if beat == 0 else 0.82); kicks.append(at)
        if beat in (4, 12): d.add(snare(i % 3), at, 0.95 * hit(0.05), 0.04)
        if beat in (9, 15) and bar % 2: d.add(snare(i % 3), loose, 0.17, 0.04)
        if beat % 2 == 0: d.add(hat(i % 4, beat % 8 == 6), loose, (0.3 if beat % 4 else 0.4) * hit(0.12), 0.3)
        elif rng.random() < 0.6: d.add(hat(i % 4, False), loose, 0.13, 0.3)
        if beat in (0, 3, 6, 8, 11, 14): parts["bass"].add(bass(ROOTS[bar] - (0 if beat == 11 else 12), STEP * (1.0 if beat != 8 else 1.6), i % 2), at, hit(0.06))
        if beat in (2, 5, 8, 10, 13):
            up = beat in (5, 13)
            for hand, pan in ((0, -0.62), (1, 0.62)):  # Two guitars, one on each side, never quite together.
                for k, note in enumerate(reversed(CHORDS[bar]) if up else CHORDS[bar]):
                    parts["guitar"].add(string(note + (12 if hand and k == 0 else 0), STEP * (1.0 if beat == 8 else 0.45), i % 3 + 3 * hand), loose + hand * 0.007 + k * 0.009, hit(0.12) * (0.8 if up else 1), pan)
        if step in RIFF:
            parts["melody"].add(mallet(RIFF[step]), at, hit(0.08), -0.12)
            parts["melody"].add(mallet(RIFF[step] + 12), at + 0.004, 0.3, 0.3)
        if step in VOICE: sung.append((at, VOICE[step][0], STEP * VOICE[step][1]))
    # The kick makes room for itself: bass and guitar step back for a moment.
    dip = np.ones(parts["bass"].x.shape[1]); t = secs(0.16)
    for at in kicks:
        a = int(at * SR); n = min(len(t), len(dip) - a); dip[a:a + n] = np.minimum(dip[a:a + n], 1 - 0.55 * np.exp(-t[:n] / 0.055))
    tone = lambda x, *curve: np.array([shape(side, *curve) for side in x])
    out = {
        "drums": (room(parts["drums"].x, 0.07, 0.25), -21), "bass": (tone(parts["bass"].x * dip, (0, -30), (38, 0), (190, 0), (300, -4), (700, 1), (2500, 2), (8000, -12)), -26),
        "guitar": (room(tone(parts["guitar"].x * (0.5 + 0.5 * dip), (0, -60), (150, -24), (260, -7), (450, -2), (1200, 0), (3000, 2), (7500, 3), (14000, -6)), 0.1), -29),
        "melody": (room(tone(parts["melody"].x, (0, -60), (300, -10), (600, 0), (2500, 1), (6000, 4), (14000, -4)), 0.14), -27),
        "vocals": (room(np.array([whistle(sung, seconds + 1)] * 2), 0.3), -32)}
    n = int(seconds * SR)
    for name, (x, level) in out.items(): save(folder / f"{name}.wav", x[:, :n], level)
    # Pressing a button: a bright tick with a small wooden pop. Landing: the same with weight and a slap of paper.
    t = secs(0.16)
    tick = lambda s, f: shape(noise(0.16), (0, -60), (f / 3, -26), (f, 0), (f * 2.4, 0), (18000, -14)) * np.exp(-t / s)
    pop = lambda f, s: np.sin(2 * np.pi * (f * t + 14 * (1 - np.exp(-t / 0.006)))) * np.exp(-t / s)
    save(folder / "press.wav", fade(0.5 * tick(0.0022, 3400) + 0.55 * pop(620, 0.016) + 0.3 * np.roll(tick(0.0018, 4600), int(0.07 * SR))), -20)
    save(folder / "land.wav", fade(np.tanh(1.1 * pop(118, 0.04)) + 1.1 * tick(0.006, 1900) + 0.3 * pop(420, 0.012)), -17)


if __name__ == "__main__":
    main()

"""Cut the chosen takes out of the Sonniss GDC 2026 bundle into one mp3 sprite for Arc Lancer.
usage: python build_pack.py <bundle dir> <out dir>
writes <out>/sfx.mp3, <out>/sfx.js (offsets) and <out>/SOURCES.md"""
import sys, json, subprocess, pathlib
import numpy as np

B, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
SR = 44100
FILES = {p.name: p for p in B.rglob('*.wav')}

def src(part):
    m = [n for n in FILES if part.lower() in n.lower()]
    assert len(m) == 1, (part, m)
    return FILES[m[0]]

_cache = {}
def load(part):
    if part not in _cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(src(part)), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                             capture_output=True, check=True).stdout
        _cache[part] = np.frombuffer(raw, np.float32).copy()
    return _cache[part]

def env_db(x):
    hop = SR // 200
    n = max(1, len(x) // hop)
    e = np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    return 20 * np.log10(e), hop

def clip(part, a, b, peak_align=None, fade=0.06, gain_db=0.0, fade_in=0.002):
    """a..b seconds; the start is moved up to 5 ms before the sound begins; a short fade at both ends;
    peak_align=(pre, post): cut around the loudest moment instead (a swing that ends in its impact)"""
    x = load(part)
    s = x[int(a * SR):int(b * SR)]
    if peak_align:
        pk = int(np.argmax(np.abs(s)))
        s = s[max(0, pk - int(peak_align[0] * SR)):pk + int(peak_align[1] * SR)]
    db, hop = env_db(s)
    on = np.argmax(db > db.max() - 40)
    s = s[max(0, on * hop - int(0.005 * SR)):].copy()
    # drop the quiet tail beyond -50 dB of the peak
    db, hop = env_db(s)
    last = len(db) - 1 - np.argmax(db[::-1] > db.max() - 50)
    s = s[:min(len(s), (last + 2) * hop)]
    fi, fo = int(fade_in * SR), min(int(fade * SR), len(s) // 3)
    s[:fi] *= np.linspace(0, 1, fi)
    s[-fo:] *= np.linspace(1, 0, fo) ** 2
    s = s / (np.abs(s).max() + 1e-9) * 10 ** ((-3 + gain_db) / 20)
    return s

# key: (file part, start, end, extra)  — variants are key1, key2 ... and picked at random in the game
C = {}
def add(key, part, a, b, **kw):
    C[key] = (part, clip(part, a, b, **kw))

SWING = 'SWING SCRAPE Swift Melee'
add('swing', SWING, 0.0, 0.75)
add('swingChain', 'Metal, Slow Whoosh, Rattle', 0.0, 1.2, fade=0.25)
add('dash', 'Wind, Rush, Whoosh, Long', 0.0, 1.05, fade=0.3)
add('special', 'Sword Slice Special Move', 0.1, 1.95, fade=0.3)
for i, (a, b) in enumerate([(0.15, 0.50), (1.12, 1.60), (2.16, 2.50), (3.16, 3.60)]):
    add(f'body{i+1}', '4 x Punch, Body', a, b, fade=0.05)
for i, (a, b) in enumerate([(0.12, 0.70), (2.23, 2.85), (4.31, 4.90), (6.31, 6.95), (8.45, 9.10), (10.79, 11.45)]):
    add(f'blade{i+1}', 'Sword Slide Cuts, Metallic', a, b, fade=0.1)
for i, (a, b) in enumerate([(0.02, 0.35), (0.62, 0.98), (1.28, 1.70), (1.96, 2.35), (4.34, 4.80)]):
    add(f'staff{i+1}', 'Spear And Stick Impact, Wooden', a, b, fade=0.08)
for i, (a, b) in enumerate([(27.0, 27.7), (30.0, 30.7), (36.0, 36.6), (0.05, 0.7), (39.1, 39.7)]):
    add(f'heavy{i+1}', 'SWING IMPACTS Quick Heavy', a, b, peak_align=(0.03, 0.45), fade=0.15)
for i, (a, b) in enumerate([(4.70, 4.95), (2.90, 3.25), (0.34, 0.52), (2.64, 2.82)]):
    add(f'snip{i+1}', 'Hair Scissor, Snips', a, b, fade=0.04)
add('splat', 'Hit Blood Spill Splat', 0.0, 0.33)
add('gore', 'Gore Designed Transient Heavy', 0.0, 1.1, fade=0.3)
add('whip', 'WHIP Snap Crack', 0.1, 1.0, fade=0.2)
add('ring', 'METAL SWING HIT Weapon Swing', 0.0, 2.0, peak_align=(0.02, 1.6), fade=0.6)
for i, p in enumerate(['Booms_Vol2_011', 'Booms_Vol2_075', 'Booms_Vol2_214']):
    add(f'boom{i+1}', p, 0.2, 4.8, fade=1.5)
add('braam', 'Huge-32', 0.0, 6.0, fade=2.0)
add('drop', 'Bass Drop & Downer Fast 16', 0.0, 1.85, fade=0.4)
add('impact', 'Impact Cut Sweep', 0.3, 2.2, fade=0.5)
add('slam1', "Wooden Hit, Dark, Heavy", 78.6, 79.4, fade=0.2)
add('slam2', "Wooden Hit, Dark, Heavy", 2.2, 2.95, fade=0.2)
add('hurt1', 'Adult Warrior Breaths 40', 0.0, 0.30, fade=0.05)
add('hurt2', 'Adult Warrior Breaths 40', 0.36, 0.70, fade=0.05)
add('hurt3', 'Schoolgirl Fight Exhale', 0.0, 0.50, fade=0.08)
add('yell', 'Elf Princess Aggressive Yell', 0.0, 1.35, fade=0.3)
add('dieVox', 'Pain Vocal Female Dying', 0.0, 1.5, fade=0.2)
add('dieBoss', 'Ethereal Entity Grim Pain', 0.0, 1.65, fade=0.4)
add('grunt', 'Violent Humanoid Creature Exhale', 0.0, 0.42, fade=0.08)
add('roar', 'Orc Male Attack Long Heavy', 0.0, 2.5, fade=0.5)
add('charge', 'ArcPowerUpDesign04', 0.0, 5.0, fade=0.4)
add('burst', 'Electric Tonal Deep Movement', 0.0, 2.7, fade=0.6)
add('zap', 'ArcDesign15', 0.0, 0.95, fade=0.2)
add('clear', 'Power Up Bright Positive', 0.0, 1.1, fade=0.3)
add('spell', 'Magic Light Spell Enchantment', 0.0, 2.3, fade=0.8)
add('iceBreak', 'Freeze Whoosh Break Impact', 0.0, 1.5, fade=0.4)
add('door', 'StairWellDoor01', 0.05, 1.5, fade=0.3)
add('latch', 'Click Deep Mechanism Latch', 0.0, 0.3, fade=0.05)
add('card', 'Game Play Cards Dry Show Flip', 0.0, 0.17, fade=0.03)
add('click', 'UI Button Analog Vintage Double Click', 0.0, 0.17, fade=0.03)
add('ok', 'Interface Accept Glassy Snap', 0.0, 0.35, fade=0.08)
add('gust', 'Loop Weather Wind Whipping', 0.0, 4.2, fade=1.4, fade_in=0.9)

PAD = int(0.15 * SR)
parts, offs, t = [np.zeros(PAD, np.float32)], {}, PAD
for k, (_, s) in C.items():
    offs[k] = [round(t / SR, 4), round(len(s) / SR, 4)]
    parts += [s.astype(np.float32), np.zeros(PAD, np.float32)]
    t += len(s) + PAD
pcm = np.concatenate(parts)
p = subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-codec:a', 'libmp3lame', '-q:a', '3', str(OUT / 'sfx.mp3')], input=pcm.tobytes(), check=True)
(OUT / 'sfx.js').write_text(
    '// Arc Lancer sound effects: one mp3 sprite, [start s, length s] per take. Built by tools/build-sfx.py\n'
    '// from the Sonniss GDC 2026 Game Audio Bundle (royalty free, commercial use, no credit required) - see SOURCES.md\n'
    f'export const SFX = {{ url: new URL(\'./sfx.mp3\', import.meta.url).href, clips: {json.dumps(offs)} }};\n', encoding='utf-8')
src_lines = ['# 효과음 출처', '', 'Sonniss.com GDC 2026 Game Audio Bundle (로열티 프리, 상업 이용 가능, 출처 표기 불필요). 원본 파일을 그대로 재배포하지 않고 잘라서 게임에 넣은 것만 저장.', '',
             '| 키 | 원본 파일 |', '|---|---|']
src_lines += [f'| {k} | {src(part).parent.name} / {src(part).name} |' for k, (part, _) in C.items()]
(OUT / 'SOURCES.md').write_text('\n'.join(src_lines) + '\n', encoding='utf-8')
print(len(C), 'clips', round(len(pcm) / SR, 1), 's', (OUT / 'sfx.mp3').stat().st_size // 1024, 'KB')

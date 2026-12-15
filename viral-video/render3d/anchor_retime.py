"""Re-time existing (already paid) HeyGen anchor videos to a NEW voice track - no new lip-sync render.

For each short chunk of the new voice, pick the stretch of source footage whose mouth/voice envelope
matches best (speech vs. pause, syllable rhythm), prefer continuing the current stretch, avoid
re-using the same stretch, and cross-fade at cuts. Gestures and expressions are real HeyGen motion;
the lips follow the rhythm of the new voice (not phoneme-exact), which reads fine at picture-in-picture size.

usage: python3 anchor_retime.py target_timeline.json out.mp4 src1.mp4 [src2.mp4 ...]   (envelopes from the audio tracks;
       optional src.mp4:timeline.json only used when no voice.wav sits next to the target timeline)
env:   CROP=x,y,w,h (source crop, default 160,960,760,760)  SIZE=output px (default 320)
Output: a SIZE x SIZE green-screen video (anchor head + shoulders), same fps as the target timeline.
"""
import json, os, subprocess, sys
import numpy as np

TGT, OUT = sys.argv[1:3]
SRCS = [a.split(":") for a in sys.argv[3:]]
CX, CY, CW, CH = map(int, os.environ.get("CROP", "160,960,760,760").split(","))
S = int(os.environ.get("SIZE", "320"))
tl = json.load(open(TGT)); FPS = tl["fps"]
NT = int(tl["total"] * FPS)

def env_from_audio(path, n=None):
    """Speech envelope per video frame (RMS of the audio track, compressed) - same measure for sources and target."""
    sr = 16000
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-vn", "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.int16).astype(np.float32) / 32768
    hop = sr / FPS; m = int(len(a) / hop)
    e = np.array([np.sqrt(np.mean(a[int(i * hop):int((i + 1) * hop)] ** 2) + 1e-9) for i in range(m)], np.float32)
    e = np.convolve(e, np.ones(3) / 3, "same") ** 0.6
    if n is not None: e = np.pad(e, (0, max(0, n - len(e))))[:n]
    return e

TV = os.path.join(os.path.dirname(TGT), "voice.wav")     # target voice next to the timeline
if os.path.exists(TV):
    mt = env_from_audio(TV, NT)
else:
    mt = np.array(tl["mouth"], np.float32); mt = np.pad(mt, (0, max(0, NT - len(mt))))[:NT]

def norm(m):
    p = np.percentile(m[m > 0.02], 90) if (m > 0.02).any() else 1.0
    return np.clip(m / max(p, 1e-3), 0, 1.5)

# ---- decode sources (cropped + scaled) into one frame bank
frames, env, valid = [], [], []
for src in SRCS:
    vid = src[0]
    if len(src) > 1 and os.path.exists(TV) is False:
        m = np.array(json.load(open(src[1]))["mouth"], np.float32)
    else:
        m = env_from_audio(vid)                                      # envelope straight from the HeyGen video's own audio
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", vid, "-vf", f"fps={FPS},crop={CW}:{CH}:{CX}:{CY},scale={S}:{S}:flags=lanczos",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    n = len(raw) // (S * S * 3)
    fr = np.frombuffer(raw, np.uint8)[:n * S * S * 3].reshape(n, S, S, 3)
    m = np.pad(m, (0, max(0, n - len(m))))[:n]
    frames.append(fr); env.append(norm(m))
    v = np.ones(n, bool); v[-12:] = False          # don't run off the end of a source
    valid.append(v)
    print(f"source {vid}: {n} frames")
BANK = np.concatenate(frames); ES = np.concatenate(env); VS = np.concatenate(valid)
NS = len(BANK)
# tiny thumbnails for visual continuity at cuts (prefer jumping to a similar pose)
TH = np.stack([BANK[:, y0:y0 + S // 2, :].reshape(NS, S // 16, 8, S // 16, 8, 3)[:, :, 0, :, 0, :] for y0 in [0]])[0].reshape(NS, -1).astype(np.float32) / 255.0 if False else \
     BANK[:, ::S // 20, ::S // 20, :].reshape(NS, -1).astype(np.float32) / 255.0
VIS = float(os.environ.get("VIS", "4.0"))
ET = norm(mt)

# ---- chunking: cut the target at pauses, max ~0.8 s per chunk
silent = ET < 0.06
chunks, a = [], 0
while a < NT:
    b = min(NT, a + 24)
    if b < NT:   # end the chunk at the next silence edge if one is near
        for k in range(a + 10, min(NT, a + 34)):
            if silent[k] != silent[k - 1]: b = k; break
    chunks.append((a, b)); a = b

# ---- greedy matching with continuation bonus and anti-repeat penalty
used = np.zeros(NS, np.float32)
mapping = np.zeros(NT, np.int64); cut = np.zeros(NT, bool)
prev_end = None; MC = []
for a, b in chunks:
    L = b - a; seg = ET[a:b]
    win = np.lib.stride_tricks.sliding_window_view(ES, L)            # (NS-L+1, L)
    cost = np.abs(win - seg[None, :]).mean(1)
    # weight speech/pause agreement strongly
    cost += 0.8 * np.abs((win > 0.06).mean(1) - (seg > 0.06).mean())
    okv = np.lib.stride_tricks.sliding_window_view(VS, L).all(1)
    cost[~okv] = 1e9
    upen = 0.35 * np.lib.stride_tricks.sliding_window_view(used, L).mean(1)
    cost += upen
    CUTC = float(os.environ.get("CUTCOST", "0.22"))
    cost += CUTC                                                     # cost of a cut
    if prev_end is not None:
        ref = TH[min(prev_end, NS - 1)]
        dv = np.abs(TH[:len(cost)] - ref).mean(1)
        cost += VIS * dv
    if prev_end is not None and prev_end + L <= NS and okv[prev_end]:
        cost[prev_end] -= VIS * dv[prev_end]
        cost[prev_end] -= CUTC + upen[prev_end]                       # continuing = no cut, not a repeat
    s = int(np.argmin(cost)); MC.append(float(np.abs(ES[s:s + L] - seg).mean()))
    mapping[a:b] = np.arange(s, s + L)
    if prev_end is not None and s != prev_end: cut[a] = True
    if prev_end is None or s != prev_end: used[max(0, s - 30):s + L + 30] += 1.0
    else: used[s:s + L] += 1.0
    prev_end = s + L

# ---- render with 4-frame cross-fades at cuts
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{S}x{S}", "-r", str(FPS), "-i", "-",
                       "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", OUT], stdin=subprocess.PIPE)
XF = 4
for i in range(NT):
    f = BANK[mapping[i]].astype(np.float32)
    # if a cut happened within the last XF frames, blend in the continuation of the previous stretch
    for k in range(1, XF + 1):
        j = i - k + 1
        if j > 0 and cut[j]:
            old = mapping[j - 1] + k
            if old < NS:
                w = 1 - k / (XF + 1)
                f = f * (1 - w) + BANK[old].astype(np.float32) * w
            break
    ff.stdin.write(np.clip(f, 0, 255).astype(np.uint8).tobytes())
ff.stdin.close(); ff.wait()
print(f"done {OUT}: {NT} frames, {len(chunks)} chunks, {int(cut.sum())} cuts, mean match cost {np.mean(MC):.3f}")

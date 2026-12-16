"""Free lip-sync with Wav2Lip (GAN, 96 px, ONNX via onnxruntime – CPU only, no PyTorch).

Replaces the mouth region of an anchor clip (e.g. the picture-in-picture clip from anchor_retime.py)
so that the lips follow a new voice track phoneme by phoneme.

usage: python3 lipsync_w2l.py model.onnx in.mp4 voice.wav out.mp4 [start_s dur_s]
  model.onnx  wav2lip_gan_96.onnx (FaceFusion models-3.0.0 on Hugging Face)
  in.mp4      anchor clip (any size, 30 fps), aligned with voice.wav from t=0
"""
import subprocess, sys
import cv2, librosa, numpy as np, onnxruntime as ort

MODEL, VID, WAV, OUT = sys.argv[1:5]
T0 = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
DUR = float(sys.argv[6]) if len(sys.argv) > 6 else None
FPS = 30

# ---- audio → mel exactly like Wav2Lip's audio.py (16 kHz, 80 mels, hop 200, symmetric [-4, 4])
wav, _ = librosa.load(WAV, sr=16000)
pre = np.append(wav[0], wav[1:] - 0.97 * wav[:-1])
S = np.abs(librosa.stft(pre, n_fft=800, hop_length=200, win_length=800))
M = librosa.filters.mel(sr=16000, n_fft=800, n_mels=80, fmin=55, fmax=7600) @ S
M = 20 * np.log10(np.maximum(1e-5, M)) - 20
MEL = np.clip(8 * ((M + 100) / 100) - 4, -4, 4).astype(np.float32)     # (80, T), 80 mel frames per second
MSTEP = 80.0 / FPS

# ---- video frames
probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", VID], capture_output=True, text=True).stdout
W, H = map(int, probe.strip().split(","))
cmd = ["ffmpeg", "-loglevel", "error"] + (["-ss", str(T0)] if T0 else []) + ["-i", VID] + (["-t", str(DUR)] if DUR else []) + ["-vf", f"fps={FPS}", "-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
raw = subprocess.run(cmd, capture_output=True, check=True).stdout
F = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).copy()
N = len(F)

# ---- face boxes: template tracking (eyes/nose patch) from a start box; robust for a mostly frontal anchor
import os
bx = [float(v) for v in os.environ.get("FACEBOX", "95,65,130,150").split(",")]       # x, y, w, h in clip pixels
def patch(f, b):
    x, y, w, h = [int(round(v)) for v in b]; return cv2.cvtColor(f[y + int(0.2 * h):y + int(0.62 * h), x + int(0.05 * w):x + int(0.95 * w)], cv2.COLOR_BGR2GRAY)
ref = patch(F[0], bx); th, tw = ref.shape
ox, oy = int(bx[0] + 0.05 * bx[2]), int(bx[1] + 0.2 * bx[3])
boxes = []
for f in F:
    g = cv2.cvtColor(f, cv2.COLOR_BGR2GRAY)
    R = cv2.matchTemplate(g, ref, cv2.TM_CCOEFF_NORMED)
    _, mx, _, loc = cv2.minMaxLoc(R)
    dx, dy = loc[0] - ox, loc[1] - oy
    boxes.append([bx[0] + dx, bx[1] + dy, bx[2], bx[3]])
B = np.array(boxes, np.float32)
k = 2; Bs = np.array([np.median(B[max(0, i - k):i + k + 1], 0) for i in range(N)])   # temporal smoothing

# ---- inference
sess = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])
yy = np.linspace(0, 1, 96)[:, None]
feather = np.clip((yy - 0.52) / 0.12, 0, 1) * np.clip((0.86 - yy) / 0.08, 0, 1) * np.ones((96, 96))   # mouth band only
xx = np.linspace(-1, 1, 96)[None, :]; feather *= np.clip((0.62 - np.abs(xx)) / 0.22, 0, 1)
feather = cv2.GaussianBlur(feather.astype(np.float32), (0, 0), 2.0)
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                       "-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", OUT], stdin=subprocess.PIPE)
BS = 16
for s0 in range(0, N, BS):
    idx = range(s0, min(N, s0 + BS)); faces, mels, crops = [], [], []
    for i in idx:
        x, y, w, h = Bs[i]; x0, y0 = int(max(0, x)), int(max(0, y)); x1, y1 = int(min(W, x + w)), int(min(H, y + h + 0.08 * h))
        crop = F[i, y0:y1, x0:x1]; crops.append((x0, y0, x1, y1))
        fc = cv2.resize(crop, (96, 96), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0
        masked = fc.copy(); masked[48:] = 0
        faces.append(np.concatenate([masked, fc], 2).transpose(2, 0, 1))
        m0 = int((T0 * FPS + i) * MSTEP); m0 = min(m0, MEL.shape[1] - 16)
        mels.append(MEL[:, m0:m0 + 16][None])
    out = sess.run(None, {"source": np.stack(mels).astype(np.float32), "target": np.stack(faces).astype(np.float32)})[0]
    for j, i in enumerate(idx):
        x0, y0, x1, y1 = crops[j]
        p = np.clip(out[j].transpose(1, 2, 0) * 255, 0, 255).astype(np.float32)
        orig = cv2.resize(F[i, y0:y1, x0:x1], (96, 96), interpolation=cv2.INTER_AREA).astype(np.float32)
        blended = orig * (1 - feather[..., None]) + p * feather[..., None]
        # paste back only the change, at full resolution
        big_new = cv2.resize(blended, (x1 - x0, y1 - y0), interpolation=cv2.INTER_CUBIC)
        bl = cv2.GaussianBlur(big_new, (0, 0), 1.2); big_new = cv2.addWeighted(big_new, 1.6, bl, -0.6, 0)   # unsharp: counter the 96-px softness
        big_old = cv2.resize(orig, (x1 - x0, y1 - y0), interpolation=cv2.INTER_CUBIC)
        F[i, y0:y1, x0:x1] = np.clip(F[i, y0:y1, x0:x1].astype(np.float32) + (big_new - big_old), 0, 255).astype(np.uint8)
        ff.stdin.write(F[i].tobytes())
    if s0 % 480 == 0: print(f"frame {s0}/{N}", flush=True)
ff.stdin.close(); ff.wait()
print("done", OUT, N, "frames")

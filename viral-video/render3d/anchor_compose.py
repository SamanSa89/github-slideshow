"""Animated 2D anchor (from a single portrait) over the 3D studio background + news overlays.

usage: python3 anchor_compose.py anchor.png mask.png bgframes workdir out.mp4 [still_frame_index]
- Lip sync: jaw/lower-lip warp + painted mouth interior driven by voice level
- Blink, brow raise on highlighted words, head tilt/nod, breathing
- Camera: smooth wide <-> close-up per scene with parallax against the background
"""
import json, math, subprocess, sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

A_PNG, M_PNG, BGF, WORK, OUT = sys.argv[1:6]
STILL = int(sys.argv[6]) if len(sys.argv) > 6 else None
import os
BOARD = os.environ.get("BOARD")      # dir with transparent Leinwand frames s00000.png (foreground)
HEYGEN = os.environ.get("HEYGEN")
HGL = bool(HEYGEN) or os.environ.get('DESK') == '1'   # HeyGen layout: anchor raised, smaller board, desk bar for captions/chyron
CAP_Y, CHY_Y, LIFT, BOARD_S = (1712, 1788, 150, 0.76) if HGL else (1560, 1700, 0, 1.0)
TIKTOK = os.environ.get('TIKTOK') == '1'   # keep text out of TikTok's bottom caption overlay and right button column
if TIKTOK: CAP_Y, CHY_Y = 1290, 1372
LANG = os.environ.get('LANG_UI', 'de')    # optional green-screen HeyGen video (1080x1920, anchor 1000px wide, bottom-aligned)
TL = json.load(open(f"{WORK}/timeline.json"))
W, H, FPS = 1080, 1920, TL["fps"]
TXT_W = 820 if TIKTOK else W - 120; TXT_CX = 460 if TIKTOK else W / 2
# PIP=1: board large in the upper half with a camera that follows the pen, anchor in a round picture-in-picture bottom-left
PIP = os.environ.get('PIP') == '1'
CHY_X = 40
if PIP:
    CAP_Y, CHY_Y = 1298, 1372
    CHY_X = 375; TXT_W = 570 if TIKTOK else 665; TXT_CX = CHY_X + TXT_W / 2
    VP_Y, VP_H = 98, 1182                       # board viewport
    PIP_C, PIP_R = (190, 1440), 150             # anchor circle (center, radius)
    if os.environ.get('PIP_POS') == 'top':      # anchor small in the top-right corner, board gets the full height
        VP_Y, VP_H = 98, 1250
        PIP_C, PIP_R = (930, 250), 128
        CAP_Y, CHY_Y = 1372, 1452
        CHY_X = 40; TXT_W = 820 if TIKTOK else W - 120; TXT_CX = 460 if TIKTOK else W / 2
PIPVID = os.environ.get('PIPVID')               # pre-cropped square anchor clip (anchor_retime.py) instead of a full HeyGen frame
NF = int(TL["total"] * FPS)

# ------------------------------------------------------------------ anchor setup (original image coordinates)
img = cv2.cvtColor(cv2.imread(A_PNG), cv2.COLOR_BGR2RGB)
mask = cv2.imread(M_PNG, 0)
ys_, xs_ = np.where(mask > 20)
BX0, BX1, BY0, BY1 = xs_.min() - 4, xs_.max() + 4, max(0, ys_.min() - 4), img.shape[0]
PERSON = np.dstack([img, mask])[BY0:BY1, BX0:BX1].copy()          # RGBA crop
FACE = (1305 - BX0, 520 - BY0)                                     # face anchor point in crop
MOUTH_X, LIP_Y = 1305 - BX0, 632 - BY0
MX_C, MX_HW, MT_Y = 1306 - BX0, 84.0, 617.5 - BY0
EYES = [(1211 - BX0, 441 - BY0), (1396 - BX0, 441 - BY0)]
BROWS = [(1210 - BX0, 385 - BY0), (1400 - BX0, 385 - BY0)]
PIVOT = (1305 - BX0, 835 - BY0)
# head patch
HX0, HX1, HY0, HY1 = 760 - BX0, 1860 - BX0, 0, 920 - BY0
HX0 = max(HX0, 0); HX1 = min(HX1, PERSON.shape[1])
gy, gx = np.mgrid[HY0:HY1, HX0:HX1].astype(np.float32)

# closed-eye patches: vertical skin gradient + lash line
def closed_eye(cx, cy):
    rx, ry = 50, 27
    x0, x1, y0, y1 = cx - rx, cx + rx, cy - ry, cy + ry
    top = PERSON[y0 - 3, x0:x1, :3].astype(np.float32); bot = PERSON[y1 + 3, x0:x1, :3].astype(np.float32)
    k = np.linspace(0, 1, y1 - y0)[:, None, None]
    patch = top[None] * (1 - k) + bot[None] * k
    patch = cv2.GaussianBlur(patch, (0, 0), 2)
    xx = np.arange(x1 - x0) - rx
    lash = (cy + 3 - y0 + 6 * (1 - (xx / rx) ** 2)).astype(int)
    for i, ly in enumerate(lash):
        if abs(xx[i]) < rx * 0.92:
            patch[max(0, ly - 2):ly + 2, i] = patch[max(0, ly - 2):ly + 2, i] * 0.35 + np.array([40, 25, 20]) * 0.65
    m = np.zeros((y1 - y0, x1 - x0), np.float32)
    cv2.ellipse(m, (rx, ry), (rx - 6, ry - 5), 0, 0, 360, 1, -1)
    m = cv2.GaussianBlur(m, (0, 0), 3)
    return (x0, y0, patch, m)
CLOSED = [closed_eye(*e) for e in EYES]

def animate_head(a, blink, brow, theta, nod):
    patch = PERSON[HY0:HY1, HX0:HX1].astype(np.float32)
    X, Y = gx, gy
    # 1) mouth model: closed lips at rest (lower lip covers the teeth crescent), single opening when speaking
    o = clamp(a)
    u = np.clip((X - MX_C) / MX_HW, -1, 1)
    T = MT_Y - 7.5 * u ** 2                                   # bottom edge of upper lip (top of teeth)
    G = np.clip(15.0 * (1 - u ** 2), 0, None)                 # original teeth height
    E = 15.0 * np.clip(1 - u ** 2, 0, None) ** 0.8            # extra opening when speaking
    inmouth = (np.abs(X - MX_C) < MX_HW).astype(np.float32)
    s_lip = (-G + o * (G + E)) * inmouth
    s_c = -15.0 + o * 30.0
    s_jaw = s_c * np.exp(-((X - MX_C) / 115.0) ** 2)
    k = np.clip((Y - (T + 22)) / 30.0, 0, 1)
    shift = s_lip * (1 - k) + s_jaw * k
    wy = np.clip(Y - T + 0.5, 0, 1) * np.clip((870 - BY0 - Y) / 90.0, 0, 1)
    mapy = Y - shift * wy
    bw = sum(np.exp(-((X - bx) / 75.0) ** 2 - ((Y - by) / 30.0) ** 2) for bx, by in BROWS)
    mapy = mapy + brow * 7.0 * bw
    p1 = cv2.remap(patch, (X - HX0).astype(np.float32), (mapy - HY0).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    # 2) fill the opening: real upper teeth hang from the lip, dark mouth cavity below
    gap = o * (G + E) * inmouth
    rel = Y - T
    inside = np.clip(gap - rel, 0, 1) * np.clip(rel + 0.5, 0, 1)
    if inside.max() > 0.01:
        teethH = np.minimum(gap, G * 0.92)
        tm = np.clip(teethH - rel, 0, 1)[..., None]
        yy = np.clip((rel - teethH) / np.maximum(gap - teethH, 1), 0, 1)
        cav = np.stack([70 + 55 * yy, 20 + 22 * yy, 24 + 22 * yy], -1)
        fill = patch[..., :3] * tm * (1 - 0.25 * np.clip((rel - teethH + 3) / 3, 0, 1)[..., None]) + cav * (1 - tm)
        al = inside[..., None]
        p1[..., :3] = p1[..., :3] * (1 - al) + fill * al
    # 3) blink
    if blink > 0.01:
        for (x0, y0, cp, m) in CLOSED:
            hh, ww = m.shape; sy, sx = y0 - HY0, x0 - HX0
            al = (m * blink)[..., None]
            p1[sy:sy + hh, sx:sx + ww, :3] = p1[sy:sy + hh, sx:sx + ww, :3] * (1 - al) + cp * al
    # 4) head rotation + nod (weighted so the neck/shoulders stay put)
    w = np.clip((PIVOT[1] - 60 - Y) / 70.0 + 1, 0, 1)
    th = np.deg2rad(theta) * w
    dx, dy = X - PIVOT[0], Y - PIVOT[1]
    sx = PIVOT[0] + dx * np.cos(-th) - dy * np.sin(-th)
    sy = PIVOT[1] + dx * np.sin(-th) + dy * np.cos(-th) - nod * w
    p2 = cv2.remap(p1, (sx - HX0).astype(np.float32), (sy - HY0).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    out = PERSON.copy()
    out[HY0:HY1, HX0:HX1] = np.clip(p2, 0, 255).astype(np.uint8)
    return out

# ------------------------------------------------------------------ timing helpers
clamp = lambda x, a=0.0, b=1.0: max(a, min(b, x))
ease = lambda x: 1 - (1 - clamp(x)) ** 3
eio = lambda x: (lambda x: 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2)(clamp(x))
SCN = TL["scenes"]
def scene_at(t):
    cur = SCN[0]
    for s in SCN:
        if t >= s["start"] - 0.05: cur = s
    return cur
HLT = [w["t0"] for w in TL["words"] if w["hl"]]
def close_target(t):
    s = scene_at(t); k = (t - s["start"]) / max(0.1, s["end"] - s["start"])
    if s["name"] == "hook": return 1.0 if k < 0.62 else 0.0
    if s["name"] == "cta": return 1.0
    if s["name"] == "verdict": return 1.0 if k > 0.35 else 0.0
    return 0.0 if k < 0.55 else 1.0
# smooth closeness by integrating toward target (precompute)
CL = np.zeros(NF + 1); c = 1.0
for i in range(NF + 1):
    tgt = close_target(i / FPS); c += (tgt - c) * 0.075; CL[i] = c
CL = np.array([eio(x) for x in CL])
mouth = np.array(TL["mouth"] + [0] * 10)
blinks = []; tb = 1.3; rs = np.random.default_rng(5)
while tb < TL["total"]: blinks.append(tb); tb += rs.uniform(2.4, 5.2)
def blink_at(t):
    for b in blinks:
        if 0 <= t - b < 0.2: x = (t - b) / 0.2; return 1 - abs(2 * x - 1) ** 1.5
    return 0.0
def pulse(t, t0, up=0.2, hold=0.5, down=0.5):
    if t < t0: return 0.0
    if t < t0 + up: return eio((t - t0) / up)
    if t < t0 + up + hold: return 1.0
    return 1 - eio((t - t0 - up - hold) / down)

# ------------------------------------------------------------------ overlays (same look as compose.py)
FD = "/usr/share/fonts/truetype/dejavu/"; _fc = {}
def font(s, b=True):
    if (s, b) not in _fc: _fc[(s, b)] = ImageFont.truetype(FD + ("DejaVuSans-Bold.ttf" if b else "DejaVuSans.ttf"), s)
    return _fc[(s, b)]
RED, WHITE, YEL, GREY = (220, 22, 42), (248, 248, 248), (255, 214, 60), (190, 198, 220)
def wt(scene, tok):
    for w in TL["words"]:
        if w["scene"] == scene and tok.lower() in w["w"].lower(): return w["t0"]
    return next((s["start"] for s in SCN if s["name"] == scene), 0.0)
CHY = {
 "hook": [("DER DECODER", "WEM GEHÖRT DER HIMMEL?", None)],
 "starship": [("TEXAS · 14.11.2026", "SPACEX FÄNGT STARSHIP AUS DEM ORBIT", None), ("SPACEX", "+26 STARLINK-SATELLITEN AUSGESETZT", wt("starship", "26"))],
 "vulcan": [("FLORIDA · 15.11.2026", "ULA VULCAN STARTET FÜR AMAZON LEO", None), ("ANOMALIE NACH ~10 MIN", "40 VON 40 SATELLITEN VERLOREN", TL["events"].get("anomaly", 0.0)),
            ("AMAZON LEO", "398 IM ORBIT · 3.236 BENÖTIGT", wt("vulcan", "400"))],
 "connect": [("ANALYSE", "SATELLITEN = INTERNET = MACHT", None), ("UKRAINE", "STARLINK SCHALTET AB 161 KM/H AB", wt("connect", "161"))],
 "genf": [("GENF · HEUTE", "128 STAATEN VERHANDELN ÜBER KILLERROBOTER", None), ("BERICHTE · UNBESTÄTIGT", "USA & RUSSLAND GEGEN MENSCHLICHE KONTROLLE?", wt("genf", "Berichten"))],
 "verdict": [("FAZIT", "PHYSIK + GELD = KONTROLLE", None)],
 "cta": [("PRÜF MICH", "QUELLEN IN DER BESCHREIBUNG", None)],
}
if TL.get("chyrons"):
    CHY = {}
    for sc_, k, h, tt in TL["chyrons"]: CHY.setdefault(sc_, []).append((k, h, tt))
def chyron(d, t, s):
    items = [(k, h, a if a is not None else s["start"] + 0.4) for k, h, a in CHY.get(s["name"], [])]
    items = [i for i in items if t >= i[2]]
    if not items: return
    k, h, a = items[-1]; lt = t - a; out = s["end"] + 0.3 - t
    p = ease(lt / 0.45) * (ease(out / 0.35) if out < 0.35 else 1)
    if p <= 0: return
    y = CHY_Y; x0 = CHY_X; fk, fh = font(30), font(46)
    hw = d.textlength(h, font=fh)
    if hw > TXT_W - 40: fh = font(int(46 * (TXT_W - 40) / hw)); hw = d.textlength(h, font=fh)
    kw = d.textlength(k, font=fk)
    if kw > TXT_W - 40: fk = font(int(30 * (TXT_W - 40) / kw)); kw = d.textlength(k, font=fk)
    kc = YEL if ("UNBEST" in k or "UNCONFIRMED" in k) else RED
    d.rectangle([x0, y + 50, x0 + int((hw + 60) * p), y + 128], fill=(255, 255, 255, 240))
    d.rectangle([x0, y + 50, x0 + 8, y + 128], fill=RED)
    d.rectangle([x0, y, x0 + int((kw + 36) * p), y + 50], fill=kc + (255,))
    if p > 0.6:
        a_ = int(255 * clamp((p - 0.6) / 0.4))
        d.text((x0 + 18, y + 8), k, font=fk, fill=(0, 0, 0, a_) if kc == YEL else (255, 255, 255, a_))
        d.text((x0 + 30, y + 64), h, font=fh, fill=(10, 20, 60, a_))
GROUPS, cur = [], []
for w in TL["words"]:
    if cur and (len(cur) >= 4 or cur[-1]["scene"] != w["scene"] or cur[-1]["w"][-1] in ".?!:" or w["t0"] - cur[-1]["t1"] > 0.6):
        GROUPS.append(cur); cur = []
    cur.append(w)
GROUPS.append(cur)
def captions(d, t):
    for g in GROUPS:
        if g[0]["t0"] - 0.05 <= t < g[-1]["t1"] + 0.25:
            f = font(64); sp = d.textlength(" ", font=f)
            tot = sum(d.textlength(w["w"], font=f) for w in g) + sp * (len(g) - 1)
            if tot > TXT_W: f = font(int(64 * TXT_W / tot)); sp = d.textlength(" ", font=f); tot = sum(d.textlength(w["w"], font=f) for w in g) + sp * (len(g) - 1)
            x = TXT_CX - tot / 2; y = CAP_Y
            for w in g:
                col = RED if w["hl"] else (YEL if w["t0"] <= t < w["t1"] + 0.05 else WHITE)
                d.text((x, y), w["w"], font=f, fill=col, stroke_width=5, stroke_fill=(0, 0, 0)); x += d.textlength(w["w"], font=f) + sp
            return
TOPBAR = Image.new("RGBA", (W, 96)); td = ImageDraw.Draw(TOPBAR)
td.rectangle([0, 0, W, 96], fill=(4, 14, 48, 200)); td.rectangle([0, 92, W, 96], fill=RED)
td.text((80, 24), "THE DECODER" if LANG == "en" else "DER DECODER", font=font(40), fill=WHITE)
lab = "AI-GENERATED" if LANG == "en" else "KI-GENERIERT"; td.text((W - 40 - td.textlength(lab, font=font(28, False)), 32), lab, font=font(28, False), fill=GREY)

# ------------------------------------------------------------------ PIP layout helpers
if PIP:
    _pen = json.load(open(os.environ.get('PEN') or f"{BOARD}/pen.json"))
    _pm = {round(tp * FPS): pp for tp, pp in _pen}
    CY0 = 430.0 if not os.path.exists(f"{BOARD}/portrait") else 585.0
    CAM = np.zeros((NF + 1, 3)); fx, fy, act = 540.0, CY0, 0.0
    for i in range(NF + 1):
        pp = _pm.get(i)
        on = 1.0 if pp else 0.0
        act += (on - act) * 0.035
        tx, ty = ((60 + pp['x'], 50 + pp['y']) if pp else (540.0, CY0))
        k_ = 0.05 if pp else 0.015
        fx += (tx - fx) * k_; fy += (ty - fy) * k_
        CAM[i] = (fx, fy, act)
    # look-ahead so the camera arrives before the stroke rather than chasing it
    LA = int(0.5 * FPS); CAM = np.vstack([CAM[LA:], np.repeat(CAM[-1:], LA, 0)])
    _yy, _xx = np.mgrid[0:2 * PIP_R, 0:2 * PIP_R]
    PIP_MASK = (np.clip(PIP_R - np.hypot(_xx - PIP_R + 0.5, _yy - PIP_R + 0.5), 0, 1))[..., None]
    def pip_frame(fi, t, bg, hg):
        bw_, bh_ = int(W * 1.06), int(H * 1.06)
        bgr = np.asarray(bg.resize((bw_, bh_), Image.BILINEAR)).astype(np.float32)
        frame = bgr[(bh_ - H) // 2:(bh_ - H) // 2 + H, (bw_ - W) // 2:(bw_ - W) // 2 + W]
        frame = cv2.GaussianBlur(frame, (0, 0), 6) * 0.55
        img_o = Image.fromarray(np.clip(frame, 0, 255).astype(np.uint8))
        # board with pen-following zoom
        try: bd = Image.open(f"{BOARD}/s{fi:05d}.png").convert("RGBA")
        except FileNotFoundError: bd = None
        if bd is not None:
            fx, fy, act = CAM[min(fi, NF)]
            z = 1.0 + (0.24 if bd.height < 1000 else 0.16) * eio(act)
            sw, sh = int(bd.width * z), int(bd.height * z)
            bz = bd.resize((sw, sh), Image.BICUBIC)
            ox = W / 2 - fx * z; oy = VP_H / 2 - fy * z
            ox = min(0, max(W - sw, ox)) if sw >= W else (W - sw) / 2
            oy = min(0, max(VP_H - sh, oy)) if sh >= VP_H else (VP_H - sh) / 2
            vp = Image.new("RGBA", (W, VP_H)); vp.alpha_composite(bz, (int(ox), int(oy))) if (ox >= 0 and oy >= 0) else vp.paste(bz, (int(ox), int(oy)), bz)
            img_o.paste(vp, (0, VP_Y), vp)
        # anchor picture-in-picture
        cx, cy = PIP_C; R = PIP_R
        disc = np.zeros((2 * R, 2 * R, 3), np.float32); disc[:] = (20, 55, 150)
        g_ = np.linspace(0, 1, 2 * R)[:, None, None]; disc = disc * (1.25 - 0.5 * g_)
        if hg is not None:
            crop = hg if PIPVID else hg[960:1720, 160:920]
            crop = cv2.resize(crop, (2 * R, 2 * R), interpolation=cv2.INTER_AREA).astype(np.float32)
            al = crop[..., 3:4] / 255.0
            disc = disc * (1 - al) + crop[..., :3] * al
        o = np.asarray(img_o).astype(np.float32)
        # shadow + ring
        sh_ = np.zeros(o.shape[:2], np.float32); cv2.circle(sh_, (cx + 6, cy + 10), R + 12, 1, -1); sh_ = cv2.GaussianBlur(sh_, (0, 0), 12)[..., None]
        o = o * (1 - 0.55 * sh_)
        ring = np.zeros(o.shape[:2], np.float32); cv2.circle(ring, (cx, cy), R + 9, 1, -1, cv2.LINE_AA); ring = ring[..., None]
        o = o * (1 - ring) + np.array(RED, np.float32) * ring
        sub = o[cy - R:cy + R, cx - R:cx + R]
        o[cy - R:cy + R, cx - R:cx + R] = sub * (1 - PIP_MASK) + disc * PIP_MASK
        return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8))

# ------------------------------------------------------------------ frame loop
ff = None
if STILL is None:
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                           "-i", f"{WORK}/mix.wav", "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p",
                           "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "44100", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", OUT], stdin=subprocess.PIPE)
lastbg = None; msm = 0.0
hg_proc = None
HGW, HGH = (1080, 1920)
if PIPVID:
    HEYGEN = PIPVID
    HGW, HGH = map(int, subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", PIPVID], capture_output=True, text=True).stdout.strip().split(","))
if HEYGEN:
    hg_proc = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-i", HEYGEN, "-vf", f"fps={FPS},scale={HGW}:{HGH}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    if STILL: hg_proc.stdout.read(HGW * HGH * 3 * STILL)
def heygen_layer():
    raw = hg_proc.stdout.read(HGW * HGH * 3) if hg_proc else b""
    if len(raw) < HGW * HGH * 3: return None
    f = np.frombuffer(raw, np.uint8).reshape(HGH, HGW, 3).astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    key = np.clip((g - np.maximum(r, b) - 25) / 45.0, 0, 1)           # 1 = green screen
    alpha = 1 - key
    g2 = np.minimum(g, np.maximum(r, b) * 1.05 + 8)                     # despill
    rgba = np.dstack([r, g2, b, alpha * 255]).astype(np.uint8)
    return rgba
HG_S0 = 1000.0 / PERSON.shape[1]; HG_FACE = (40 + FACE[0] * HG_S0, 1000 + FACE[1] * HG_S0)
for fi in ([STILL] if STILL is not None else range(NF)):
    t = fi / FPS; s = scene_at(t); c = float(CL[fi])
    # --- anchor animation params
    lv = float(mouth[fi]); msm = 0.55 * msm + 0.45 * lv
    a = clamp(msm * 1.15) ** 0.85
    if os.environ.get('FORCE_A'): a = float(os.environ['FORCE_A'])
    hl = max([pulse(t, h - 0.12) for h in HLT if -0.2 < t - h < 1.5] + [0])
    q = any(w["t0"] <= t < w["t1"] + 0.4 and w["w"].endswith("?") for w in TL["words"])
    theta = 1.1 * math.sin(t * 0.55) + 0.5 * math.sin(t * 1.37 + 1) + (1.6 if q else 0) * 1.0
    nod = 3.5 * msm + 2.0 * math.sin(t * 2.1) * msm + hl * 3
    if BOARD: c = 0.205 + 0.05 * hl
    hg = heygen_layer() if HEYGEN else None
    if PIP:
        try: bg = Image.open(f"{BGF}/f{fi:05d}.jpg").convert("RGB"); lastbg = bg
        except FileNotFoundError: bg = lastbg if lastbg is not None else Image.new("RGB", (720, 1280), (6, 20, 60))
        img_o = pip_frame(fi, t, bg, hg)
        ov = Image.new("RGBA", (W, H)); d = ImageDraw.Draw(ov)
        ov.alpha_composite(TOPBAR)
        if int(t * 1.6) % 2 == 0: d.ellipse([36, 34, 60, 58], fill=RED)
        chyron(d, t, s); captions(d, t)
        d.rectangle([0, H - 8, int(W * t / TL["total"]), H], fill=RED)
        out = Image.alpha_composite(img_o.convert("RGBA"), ov).convert("RGB")
        if STILL is not None: out.save(OUT); break
        ff.stdin.write(out.tobytes()); continue
    person = None if hg is not None else animate_head(a, blink_at(t), hl, theta, nod)
    # --- camera framing
    sc = 0.668 + (1.02 - 0.668) * c
    breath = 1 + 0.004 * math.sin(t * 1.5)
    sway = 10 * math.sin(t * 0.31) * (1 - 0.4 * c)
    if hg is None:
        ph, pw = person.shape[:2]
        tw, th_ = int(pw * sc), int(ph * sc * breath)
        pr = cv2.resize(person, (tw, th_), interpolation=cv2.INTER_AREA)
        px = int(540 + sway - FACE[0] * sc); py = H - th_ + int(6 * c) - max(0, LIFT - 40)
    else:
        k = sc / HG_S0
        tw, th_ = int(1080 * k), int(1920 * k)
        pr = cv2.resize(hg, (tw, th_), interpolation=cv2.INTER_AREA)
        face_y = H - (PERSON.shape[0] - FACE[1]) * sc + 6 * c
        px = int(540 + sway - HG_FACE[0] * k); py = int(face_y - HG_FACE[1] * k) - LIFT
    # --- background with zoom/parallax + DOF
    try:
        bg = Image.open(f"{BGF}/f{fi:05d}.jpg").convert("RGB"); lastbg = bg
    except FileNotFoundError:
        bg = lastbg if lastbg is not None else Image.new("RGB", (720, 1280), (6, 20, 60))
    z = (1.0 + 0.02 * c) if HGL else (1.04 + 0.16 * c)
    bw_, bh_ = int(W * z), int(H * z)
    bgr = np.asarray(bg.resize((bw_, bh_), Image.BILINEAR))
    ox = int(min(max((bw_ - W) / 2 - sway * 0.35, 0), bw_ - W)); oy = int((bh_ - H) * 0.35)
    frame = bgr[oy:oy + H, ox:ox + W].astype(np.float32)
    if c > 0.05: frame = cv2.GaussianBlur(frame, (0, 0), 0.5 + 2.2 * c)
    # --- composite person
    x0, y0 = max(px, 0), max(py, 0); x1, y1 = min(px + tw, W), min(py + th_, H)
    sub = pr[y0 - py:y1 - py, x0 - px:x1 - px].astype(np.float32)
    al = sub[..., 3:4] / 255.0
    frame[y0:y1, x0:x1] = frame[y0:y1, x0:x1] * (1 - al) + sub[..., :3] * al
    img_o = Image.fromarray(np.clip(frame, 0, 255).astype(np.uint8))
    if BOARD:
        try:
            bd = Image.open(f"{BOARD}/s{fi:05d}.png")
            if BOARD_S != 1.0: bd = bd.resize((int(bd.width * BOARD_S), int(bd.height * BOARD_S)), Image.LANCZOS)
            img_o.paste(bd, ((W - bd.width) // 2, 95), bd)
        except FileNotFoundError:
            pass
    ov = Image.new("RGBA", (W, H)); d = ImageDraw.Draw(ov)
    for i in range(0, 420, 10): d.rectangle([0, H - 420 + i, W, H - 410 + i], fill=(0, 0, 20, int(120 * i / 420)))
    ov.alpha_composite(TOPBAR)
    if HGL:   # news desk bar covering the cut edge of the anchor
        for i in range(0, 230, 5): d.rectangle([0, 1690 + i, W, 1695 + i], fill=(6, 18, 52, min(255, 200 + i)))
        d.rectangle([0, 1688, W, 1694], fill=RED + (255,))
    if int(t * 1.6) % 2 == 0: d.ellipse([36, 34, 60, 58], fill=RED)
    chyron(d, t, s); captions(d, t)
    d.rectangle([0, H - 8, int(W * t / TL["total"]), H], fill=RED)
    out = Image.alpha_composite(img_o.convert("RGBA"), ov).convert("RGB")
    if STILL is not None: out.save(OUT); break
    ff.stdin.write(out.tobytes())
if ff: ff.stdin.close(); ff.wait()
print("done", OUT)

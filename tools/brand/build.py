#!/usr/bin/env python3
"""polik 品牌識別產生器：輸出 assets/brand/ 內所有 SVG／PNG。
概念：日全食「鑽石環」——小寫 p 的碗是日冕光環、內部是月面、行星化為鑽石亮點；
HUD 語言：l、k 頂端與 p 直線底部 45° 切角，i 點為菱形。
用法：python3 tools/brand/build.py（需 rsvg-convert）"""
import math, random, subprocess, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "brand"
OUT.mkdir(parents=True, exist_ok=True)

CX, CY, R, W = 80, 72, 36, 11        # 碗心、半徑、筆畫
BA = -42                              # 鑽石亮點角度（右上）
DESC = 152                            # 直線底
SUN = "#fbbf24"
THEMES = {"dark": ("#eef2f9", "#b9c4d6"), "light": ("#0b1220", "#2a3850")}
CATS = {"brand": "#ea580c", "edu": "#22d3ee", "cre": "#f472b6", "sys": "#a78bfa", "lab": "#a3e635"}


def P(a, r=R, cx=CX, cy=CY):
    a = math.radians(a)
    return cx + r * math.cos(a), cy + r * math.sin(a)


def f(v):
    return f"{v:.1f}".rstrip("0").rstrip(".")


def defs(ink, ink2, tail, top=0, bottom=DESC):
    bx, by = P(BA)
    lx, ly = P(BA + 180)
    ro = R + W / 2
    return f"""<defs>
<linearGradient id="ring" gradientUnits="userSpaceOnUse" x1="{f(bx)}" y1="{f(by)}" x2="{f(lx)}" y2="{f(ly)}">
<stop offset="0" stop-color="#fffbea"/><stop offset=".2" stop-color="#ffe382"/><stop offset=".56" stop-color="{SUN}"/><stop offset="1" stop-color="{tail}"/></linearGradient>
<radialGradient id="moon" cx="36%" cy="72%" r="78%"><stop offset="0" stop-color="#111a2e"/><stop offset=".78" stop-color="#05070d"/><stop offset="1" stop-color="#010208"/></radialGradient>
<radialGradient id="rayfade" gradientUnits="userSpaceOnUse" cx="{CX}" cy="{CY}" r="{ro + 32}">
<stop offset="{f(ro / (ro + 32))}" stop-color="#ffd76e"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></radialGradient>
<radialGradient id="bead"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#fff7d6"/><stop offset="1" stop-color="#ffd25a" stop-opacity="0"/></radialGradient>
<linearGradient id="fh"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="fv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="{top}" x2="0" y2="{bottom}"><stop offset="0" stop-color="{ink}"/><stop offset="1" stop-color="{ink2}"/></linearGradient>
<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation=".55"/></filter>
<filter id="softer" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.1"/></filter>
</defs>"""


def corona(light, n=220, km=16):
    """日冕：短而密的底層＋幾條有疏密的長流線，皆沿半徑漸隱。"""
    rnd = random.Random(20261122)
    r0 = R + W / 2 - 1.5
    streams = [(BA, 16, 1.0), (BA + 138, 13, .75), (BA + 196, 18, .9), (BA + 262, 11, .6)]

    def bump(a):
        return max(math.exp(-(((a - c + 180) % 360 - 180) ** 2) / (2 * s * s)) * k for c, s, k in streams)

    short, long_ = [], []
    for i in range(n):
        a = i * 360 / n + rnd.uniform(-.8, .8)
        L = rnd.uniform(2, 7) * (1 + .9 * bump(a))
        x1, y1 = P(a, r0); x2, y2 = P(a, r0 + L)
        short.append(f'<line x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}" stroke-width="{rnd.uniform(.45, 1.1):.2f}" stroke-opacity="{rnd.uniform(.35, .85):.2f}"/>')
    for c, s, k in streams:
        for _ in range(int(km * k)):
            a = c + rnd.gauss(0, s * .7)
            L = 8 + k * rnd.uniform(8, 27) * bump(a)
            x1, y1 = P(a, r0); x2, y2 = P(a + rnd.uniform(-2.5, 2.5), r0 + L)
            long_.append(f'<line x1="{f(x1)}" y1="{f(y1)}" x2="{f(x2)}" y2="{f(y2)}" stroke-width="{rnd.uniform(.4, .9):.2f}" stroke-opacity="{rnd.uniform(.2, .55):.2f}"/>')
    op = .8 if light else 1
    return (f'<g stroke="url(#rayfade)" stroke-linecap="round" opacity="{op}">'
            f'<g filter="url(#softer)">{"".join(long_)}</g><g filter="url(#soft)">{"".join(short)}</g></g>')


def stem(x, y1, y2, w):
    h, c = w / 2, w * .8          # 左下 45° HUD 切角
    return f'<path d="M{f(x - h)} {y1}H{f(x + h)}V{y2}H{f(x - h + c)}L{f(x - h)} {f(y2 - c)}Z" fill="url(#ink)"/>'


def mark(light=False, fx=True, lite=False):
    s = ""
    if fx:
        s += f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{SUN}" stroke-width="{W * 2.3}" opacity="{.32 if light else .5}" filter="url(#glow)"/>'
        s += corona(light, 110, 9) if lite else corona(light)
    s += stem(CX - R, CY, DESC, W + 1)
    s += f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="url(#moon)" stroke="url(#ring)" stroke-width="{W}"/>'
    rr = R - W / 2 - 2.6                                   # 地照細邊
    a1, a2 = P(105, rr), P(205, rr)
    s += f'<path d="M{f(a1[0])} {f(a1[1])}A{f(rr)} {f(rr)} 0 0 1 {f(a2[0])} {f(a2[1])}" fill="none" stroke="#7dd3fc" stroke-opacity=".3" stroke-width="1.1" stroke-linecap="round"/>'
    bx, by = P(BA, R + .5)
    if fx:
        s += f'<circle cx="{f(bx)}" cy="{f(by)}" r="15" fill="url(#bead)"/>'
        s += (f'<g transform="rotate(-8 {f(bx)} {f(by)})"><rect x="{f(bx - 26)}" y="{f(by - .65)}" width="52" height="1.3" fill="url(#fh)"/>'
              f'<rect x="{f(bx - .65)}" y="{f(by - 14)}" width="1.3" height="28" fill="url(#fv)"/></g>')
    s += f'<circle cx="{f(bx)}" cy="{f(by)}" r="{5 if fx else 6}" fill="#fff"/>'
    return s


def word():
    top, base = CY - R - W / 2, CY + R + W / 2
    asc, w = top - 30, W + 1
    h = w / 2
    s = ""
    ox = CX + R + W + 15 + R
    s += f'<circle cx="{ox}" cy="{CY}" r="{R}" fill="none" stroke="url(#ink)" stroke-width="{W}"/>'

    def bar(x, y1, y2, chamfer=True):
        c = w * .9
        t = f"M{f(x - h)} {f(y1 + c)}L{f(x - h + c)} {f(y1)}H{f(x + h)}" if chamfer else f"M{f(x - h)} {f(y1)}H{f(x + h)}"
        return f'<path d="{t}V{f(y2)}H{f(x - h)}Z" fill="url(#ink)"/>'

    lx = ox + R + W / 2 + 19
    s += bar(lx, asc, base)
    ix = lx + 34
    s += bar(ix, top, base, False)
    d = 6.4
    s += f'<rect x="{f(ix - d)}" y="{f(asc + 7 - d)}" width="{f(2 * d)}" height="{f(2 * d)}" transform="rotate(45 {f(ix)} {f(asc + 7)})" fill="url(#ink)"/>'
    kx = ix + 34
    s += bar(kx, asc, base)
    # k：手臂與腿以 clipPath 切出水平端面，腿從手臂中段分出（墨阱）
    ax0, ay0, ax1, ay1 = kx + h - 1, CY + 17, kx + h + 37, top
    dx, dy = ax1 - ax0, ay1 - ay0
    L = math.hypot(dx, dy); ux, uy = dx / L, dy / L
    t = .44; sx, sy = ax0 + dx * t, ay0 + dy * t
    ex, ey = kx + h + 38, base
    lx2, ly2 = ex - sx, ey - sy; LL = math.hypot(lx2, ly2)
    s += f'<clipPath id="kc"><rect x="{f(kx)}" y="{f(top)}" width="80" height="{f(base - top)}"/></clipPath>'
    s += (f'<g clip-path="url(#kc)" stroke="url(#ink)" stroke-width="{W}" fill="none">'
          f'<path d="M{f(ax0 - ux * 8)} {f(ay0 - uy * 8)}L{f(ax1 + ux * 12)} {f(ay1 + uy * 12)}"/>'
          f'<path d="M{f(sx)} {f(sy)}L{f(ex + lx2 / LL * 12)} {f(ey + ly2 / LL * 12)}"/></g>')
    return s, kx + h + 38 + W


def svg(w, h, body, vb=None):
    vb = vb or f"0 0 {w} {h}"
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="{vb}">{body}</svg>\n'


def write(name, text):
    (OUT / name).write_text(text)
    return OUT / name


def png(src, out, w, h=None):
    cmd = ["rsvg-convert", "-w", str(w)] + (["-h", str(h)] if h else []) + [str(src), "-o", str(OUT / out)]
    subprocess.run(cmd, check=True)


MARK_VB = "0 -4 160 166"
built = []
for th, (ink, ink2) in THEMES.items():
    light = th == "light"
    sfx = "" if th == "dark" else "-light"
    for cat, tail in CATS.items():
        name = f"polik-mark{'' if cat == 'brand' else '-' + cat}{sfx}.svg"
        built.append(write(name, svg(160, 166, defs(ink, ink2, tail, CY, DESC) + mark(light), MARK_VB)))
    wbody, wend = word()
    top = CY - R - W / 2 - 34
    built.append(write(f"polik-header{sfx}.svg",
                       svg(int(wend + 8), 172, defs(ink, ink2, CATS["brand"], top, DESC) + mark(light, lite=True) + wbody, f"0 -10 {int(wend + 8)} 172")))
    bx_, by_ = P(BA, R + .5)
    print(f"bead%: {bx_ / (wend + 8) * 100:.2f} {(by_ + 10) / 172 * 100:.2f} ratio {(wend + 8) / 172:.4f}")
    built.append(write(f"polik-wordmark{sfx}.svg",
                       svg(int(wend + 8), 172, defs(ink, ink2, CATS["brand"], top, DESC) + mark(light) + wbody, f"0 -10 {int(wend + 8)} 172")))

# 單色（currentColor）：日冕與漸層全拿掉，鑽石以挖空表現
bx, by = P(BA, R)
mono = (f'<mask id="m"><rect width="200" height="200" fill="#fff"/><circle cx="{f(bx)}" cy="{f(by)}" r="10" fill="#000"/></mask>'
        f'<g fill="currentColor"><g mask="url(#m)"><circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="currentColor" stroke-width="{W}"/>'
        f'<path d="M{CX - R - 6} {CY}H{CX - R + 6}V{DESC}H{f(CX - R - 6 + 9.6)}L{CX - R - 6} {f(DESC - 9.6)}Z"/></g>'
        f'<circle cx="{f(bx)}" cy="{f(by)}" r="6"/></g>')
built.append(write("polik-mono.svg", svg(160, 166, mono, MARK_VB)))

# favicon：深色圓角磁磚，任何分頁底色都清楚
def tile(size_vb=32, rx=7.5, fx=False):
    s = f'<rect width="32" height="32" rx="{rx}" fill="#05070d"/>'
    cx, cy, r = 18.2, 13.6, 8.1
    s += (f'<defs><linearGradient id="r" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3c4"/>'
          f'<stop offset=".45" stop-color="{SUN}"/><stop offset="1" stop-color="#ea580c"/></linearGradient></defs>')
    s += f'<path d="M5.6 13.6H10.2V27.4H7.9L5.6 25.1Z" fill="#eef2f9"/>'
    s += f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#0b1220" stroke="url(#r)" stroke-width="3.8"/>'
    b = P(BA, r, cx, cy)
    s += f'<circle cx="{f(b[0])}" cy="{f(b[1])}" r="2.7" fill="#fff"/>'
    return s
fav = write("favicon.svg", svg(32, 32, tile()))
png(fav, "favicon-32.png", 32)
png(fav, "favicon-16.png", 16)

# App 圖示（180／512）：完整特效標誌置於深空磁磚
app_body = ('<defs><radialGradient id="sky" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#121a33"/><stop offset="1" stop-color="#03040a"/></radialGradient></defs>'
            '<rect width="160" height="160" fill="url(#sky)"/>'
            f'<g transform="translate(6 9) scale(.92)">{defs(*THEMES["dark"], CATS["brand"], CY, DESC)}{mark()}</g>')
app = write("app-icon.svg", svg(160, 160, app_body))
png(app, "apple-touch-icon.png", 180)
png(app, "icon-512.png", 512)

# 社群分享圖 1200×630
rnd = random.Random(7)
stars = "".join(f'<circle cx="{rnd.uniform(0, 1200):.0f}" cy="{rnd.uniform(0, 630):.0f}" r="{rnd.choice([.6, .8, 1, 1.3, 1.7])}" fill="#fff" opacity="{rnd.uniform(.15, .75):.2f}"/>' for _ in range(220))
wbody, wend = word()
scale = 2.55
gx = (1200 - wend * scale) / 2 + 20
tag = "".join(f'<tspan fill="{c}">●</tspan><tspan dx="10">{t}</tspan><tspan dx="34"> </tspan>'
              for t, c in [("教學現場", CATS["edu"]), ("內容創作", CATS["cre"]), ("系統診斷", CATS["sys"]), ("互動實驗", CATS["lab"])])
og = ('<defs><radialGradient id="sky" cx="30%" cy="35%" r="90%"><stop offset="0" stop-color="#151d38"/><stop offset=".6" stop-color="#070a16"/><stop offset="1" stop-color="#02030a"/></radialGradient></defs>'
      f'<rect width="1200" height="630" fill="url(#sky)"/>{stars}'
      f'<g transform="translate({gx:.0f} 96) scale({scale})">{defs(*THEMES["dark"], CATS["brand"], CY - R - W / 2 - 34, DESC)}{mark()}{wbody}</g>'
      f'<text x="600" y="548" text-anchor="middle" font-family="PingFang TC, Noto Sans TC, sans-serif" font-size="30" letter-spacing="3" fill="#c9d3e3">{tag}</text>'
      '<text x="600" y="592" text-anchor="middle" font-family="Menlo, monospace" font-size="18" letter-spacing="6" fill="#6b7a93">POLIK18.GITHUB.IO</text>')
ogs = OUT / "_og.svg"; ogs.write_text(svg(1200, 630, og))
subprocess.run(["rsvg-convert", str(ogs), "-o", str(OUT / "polik-og.png")], check=True)
ogs.unlink()
print("\n".join(p.name for p in sorted(OUT.iterdir())))

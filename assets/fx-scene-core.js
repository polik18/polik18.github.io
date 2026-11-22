/* Polik Projects — 分類頁 3D 形象展示共用核心（由 fx.js 視裝置能力延遲載入）
   負責：WebGL 畫布、尺寸、捲出畫面／分頁隱藏暫停、滑鼠命中測試，
   以及與首頁星系一致的鎖定 HUD（準星 ACQUIRING → LOCKED、引導線、解碼資料卡、點擊開啟）。
   各分類場景只需實作 build(ctx)，回傳 { update, targets }。 */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
export { THREE };

// 透明畫布上的加法發光（顏色與 alpha 都直接相加）
export const ADD = {
  transparent: true, depthWrite: false, premultipliedAlpha: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
};

// Ashima Arts / Stefan Gustavson 3D simplex noise（MIT）＋fbm
export const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float f=0.0,a=0.5;for(int i=0;i<5;i++){f+=a*snoise(p);p*=2.03;a*=0.5;}return f;}
`;

export const hex = (c) => "#" + c.toString(16).padStart(6, "0");

const GLYPHS = "▮▯░▒01<>/#%&*+=";
export function scramble(el, text, ms = 420) {
  const t0 = performance.now();
  const id = (el._scr = (el._scr || 0) + 1);
  const step = (now) => {
    if (el._scr !== id) return;
    const k = Math.min(1, (now - t0) / ms);
    const shown = Math.floor(text.length * k);
    let out = text.slice(0, shown);
    for (let i = shown; i < text.length; i++) out += text[i] === " " || text[i] === "\n" ? text[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    el.textContent = out;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* 鎖定 HUD：準星（ACQUIRING → LOCKED）、引導線、解碼資料卡，可選 AR 放大鏡。
   首頁星系與分類頁共用；樣式在 portfolio.css 的 .gx-* 區段。 */
export function createHud(stage, { lens = false } = {}) {
  stage.insertAdjacentHTML("beforeend", `
    <svg class="gx-svg"><polyline class="gx-lead" pathLength="1" points="0,0 0,0"/><circle class="gx-dot" r="2.5"/></svg>
    <div class="gx-reticle"><i></i><i></i><i></i><i></i><b></b><span class="gx-tag">ACQUIRING</span></div>
    ${lens ? '<div class="gx-ar"><div class="gx-lens"><canvas></canvas><span class="gx-scan"></span></div></div>' : ""}
    <div class="gx-card"><small class="gx-id"></small><strong class="gx-name"></strong><span class="gx-data"></span><em>CLICK ▸ ENTER</em></div>`);
  const $ = (q) => stage.querySelector(q);
  const reticle = $(".gx-reticle"), tag = $(".gx-tag"), lead = $(".gx-lead"), dot = $(".gx-dot");
  const card = $(".gx-card"), idEl = $(".gx-id"), nameEl = $(".gx-name"), dataEl = $(".gx-data");
  return {
    lensCanvas: lens ? $(".gx-lens canvas") : null,
    acquire(color) {
      if (color) stage.style.setProperty("--gx", color);
      stage.classList.remove("is-locked");
      stage.classList.add("is-acq");
      tag.textContent = "ACQUIRING";
      nameEl.textContent = idEl.textContent = dataEl.textContent = "";
    },
    lock({ id, name, data }) {
      stage.classList.add("is-locked");
      tag.textContent = "LOCKED";
      scramble(idEl, id, 300);
      scramble(nameEl, name, 480);
      scramble(dataEl, data, 620);
    },
    release() { stage.classList.remove("is-acq", "is-locked"); },
    // 資料卡上緣（引導線預設終點）
    cardPoint() { return { x: card.offsetLeft + 26, y: card.offsetTop - 4 }; },
    // c：目標的畫面座標；size：準星邊長；end：引導線終點
    place(c, size, end = this.cardPoint()) {
      reticle.style.left = `${c.x}px`;
      reticle.style.top = `${c.y}px`;
      reticle.style.setProperty("--s", `${size}px`);
      stage.classList.toggle("tag-up", c.y > stage.clientHeight * 0.5 || c.y + size / 2 + 34 > card.offsetTop);
      const dy = end.y - c.y, dx = end.x - c.x, m = Math.min(Math.abs(dy), Math.abs(dx));
      const mid = { x: c.x + Math.sign(dx) * m, y: c.y + Math.sign(dy) * m };
      const L = Math.hypot(mid.x - c.x, mid.y - c.y) || 1;
      const st = { x: c.x + ((mid.x - c.x) / L) * size * 0.55, y: c.y + ((mid.y - c.y) / L) * size * 0.55 };
      lead.setAttribute("points", `${st.x.toFixed(1)},${st.y.toFixed(1)} ${mid.x.toFixed(1)},${mid.y.toFixed(1)} ${end.x.toFixed(1)},${end.y.toFixed(1)}`);
      dot.setAttribute("cx", end.x.toFixed(1));
      dot.setAttribute("cy", end.y.toFixed(1));
    },
  };
}

export function mountScene(host, { color = 0x67e8f9, hint = "HOVER TO SCAN", fov = 35, build }) {
  const stage = document.createElement("div");
  stage.className = "galaxy-stage scene-stage";
  stage.setAttribute("aria-hidden", "true");
  stage.style.setProperty("--gx", hex(color));
  const hud = createHud(stage);
  stage.insertAdjacentHTML("beforeend", `<div class="gx-hint">${hint}</div>`);
  host.appendChild(stage);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.domElement.className = "gx-main";
  stage.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);

  const ctx = {
    THREE, stage, renderer, scene, camera,
    time: { value: 0 }, ndc: new THREE.Vector2(9, 9), inside: false,
    focus: null, locked: false, W: 1, H: 1,
  };
  const api = build(ctx);
  const targets = api.targets;
  const hits = targets.map((tg) => { tg.hit.userData.target = tg; return tg.hit; });

  const resize = () => {
    ctx.W = stage.clientWidth; ctx.H = stage.clientHeight;
    renderer.setSize(ctx.W, ctx.H, false);
    camera.aspect = ctx.W / ctx.H;
    camera.updateProjectionMatrix();
    api.resize?.(ctx);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // 滑鼠
  const ray = new THREE.Raycaster();
  let hover = null, lockT = 0, lostT = 0;
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    ctx.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ctx.inside = true;
  });
  stage.addEventListener("pointerleave", () => { ctx.ndc.set(9, 9); ctx.inside = false; });
  stage.addEventListener("click", (e) => {
    if (hover && ctx.locked) location.href = hover.info.url;
    else api.click?.(ctx, e);
  });

  const setTarget = (tg, now) => {
    if (ctx.focus && ctx.focus !== tg) ctx.focus.onRelease?.(ctx);
    ctx.focus = tg;
    ctx.locked = false;
    lockT = now;
    hud.acquire();
  };
  const confirmLock = () => {
    const tg = ctx.focus;
    ctx.locked = true;
    const data = typeof tg.info.data === "function" ? tg.info.data() : tg.info.data;
    hud.lock({ id: tg.info.id, name: tg.info.name, data });
    tg.onLock?.(ctx);
  };
  const release = () => {
    ctx.focus?.onRelease?.(ctx);
    ctx.focus = null;
    ctx.locked = false;
    hud.release();
  };

  const v = new THREE.Vector3(), w = new THREE.Vector3(), camRight = new THREE.Vector3();
  const scr = (vec) => { w.copy(vec).project(camera); return { x: (w.x * 0.5 + 0.5) * ctx.W, y: (-w.y * 0.5 + 0.5) * ctx.H }; };
  let visible = true, last = performance.now();
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(stage);

  const frame = (now) => {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now * 0.001;
    ctx.time.value = t;

    ray.setFromCamera(ctx.ndc, camera);
    const hit = ray.intersectObjects(hits, false)[0];
    hover = hit ? hit.object.userData.target : null;
    stage.classList.toggle("is-hover", !!hover);
    if (hover && hover !== ctx.focus) setTarget(hover, now);
    if (hover) lostT = now;
    if (ctx.focus && !hover && now - lostT > 160) release();
    if (ctx.focus && !ctx.locked && now - lockT > 300) confirmLock();

    api.update(t, dt, ctx);
    renderer.render(scene, camera);

    if (ctx.focus) {
      const tg = ctx.focus;
      tg.anchor.getWorldPosition(v);
      const c = scr(v);
      camRight.setFromMatrixColumn(camera.matrixWorld, 0);
      const e = scr(w.copy(v).addScaledVector(camRight, tg.radius));
      const size = Math.max(40, Math.min(220, Math.hypot(e.x - c.x, e.y - c.y) * 2));
      hud.place(c, size);
    }
  };
  requestAnimationFrame(frame);
  return ctx;
}

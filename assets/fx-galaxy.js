/* Polik Projects — 3D 專案星系（由 fx.js 視裝置能力延遲載入）
   中央是 shader 太陽；14 個專案化為 4 類程序化行星，在軌道上運行並拖著尾跡。
   滑到行星：準星鎖定（ACQUIRING → LOCKED）、其他行星變暗放慢、AR 放大鏡即時特寫行星表面，
   點擊開啟專案。分頁隱藏或捲出畫面時暫停算圖。 */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";

const COLOR = { edu: 0x22d3ee, cre: 0xf472b6, sys: 0xa78bfa, lab: 0xa3e635 };
const ORBIT = { edu: 1.55, cre: 2.3, sys: 3.0, lab: 3.65 };
const TILT = { edu: 0.1, cre: -0.07, sys: 0.08, lab: -0.12 };

// 用 canvas 畫一張柔光貼圖，給星球光暈與核心使用
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,0.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── 太陽 ──────────────────────────────────────────────
   表面：3D simplex noise 的 domain-warp fbm 做出翻騰對流，加米粒組織、黑子與臨邊昏暗。
   日冕：面向鏡頭的平面 shader，放射狀流光＋色球層火焰邊。
   日珥：從表面一點拱到另一點的磁力迴圈（多股 TubeGeometry），電漿沿迴圈流動，
         會從表面長出、停留、消散，再換位置重生。 */
const SUN_R = 0.5;

// Ashima Arts / Stefan Gustavson 3D simplex noise（MIT）
const NOISE = /* glsl */ `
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

const SURFACE_VS = /* glsl */ `
varying vec3 vPos; varying vec3 vN; varying vec3 vV;
void main(){
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const SURFACE_FS = /* glsl */ `
uniform float uTime;
varying vec3 vPos; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  vec3 p = normalize(vPos);
  float t = uTime;
  // domain warp：讓大尺度對流像液體一樣扭動
  vec3 q = p * 2.6;
  vec3 w = vec3(fbm(q + vec3(0.0, t*0.06, 0.0)), fbm(q + vec3(5.2, -t*0.05, 1.3)), fbm(q + vec3(9.1, 2.8, t*0.04)));
  float cells = fbm(p * 3.4 + w * 1.6 + t * 0.03);
  // 米粒組織：細碎、快速翻滾的亮點
  float gran = snoise(p * 34.0 + w * 2.5 + vec3(t * 0.25)) * 0.5 + 0.5;
  gran = pow(gran, 1.6);
  // 黑子：緩慢漂移的暗斑（本影＋半影）
  float spotN = fbm(p * 1.5 + vec3(13.0, t * 0.008, 7.0));
  float penumbra = smoothstep(0.30, 0.40, spotN);
  float umbra = smoothstep(0.40, 0.48, spotN);
  float heat = 0.68 + cells * 0.6 + gran * 0.18;
  heat = mix(heat, heat * 0.45, penumbra);
  heat = mix(heat, 0.08, umbra);
  heat = clamp(heat, 0.0, 1.2);
  vec3 col = mix(vec3(0.5, 0.1, 0.0), vec3(1.0, 0.55, 0.04), smoothstep(0.05, 0.55, heat));
  col = mix(col, vec3(1.0, 0.86, 0.32), smoothstep(0.55, 0.9, heat));
  col = mix(col, vec3(1.0, 0.97, 0.78), smoothstep(0.9, 1.2, heat));
  // 臨邊昏暗＋邊緣橘紅發光
  float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
  col *= 0.42 + 0.58 * pow(mu, 0.45);
  col += vec3(1.0, 0.38, 0.06) * pow(1.0 - mu, 2.5) * 0.55;
  gl_FragColor = vec4(col * 1.2, 1.0);
}`;

const CORONA_VS = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// 平面邊長 = SUN_R * 2 * 3.2，所以太陽半徑在 [-1,1] 座標中是 1/3.2
const CORONA_FS = /* glsl */ `
uniform float uTime;
varying vec2 vUv;
${NOISE}
void main(){
  vec2 c = vUv * 2.0 - 1.0;
  float r = length(c);
  float rs = 1.0 / 3.2;
  float d = max(r - rs, 0.0) / rs;           // 以太陽半徑為單位的高度
  vec2 dir = c / max(r, 1e-4);
  float t = uTime;
  // 放射狀日冕流光（低頻＋高頻，沿半徑緩慢外流）
  float streak = snoise(vec3(dir * 1.8, t * 0.07)) * 0.5 + 0.5;
  float fine = snoise(vec3(dir * 7.0, t * 0.12 - d * 0.6)) * 0.5 + 0.5;
  float rays = 0.45 + streak * 0.9 + fine * 0.35;
  // 色球層：貼著邊緣、細碎跳動的火焰（針狀體）
  float spic = snoise(vec3(dir * 22.0, t * 0.9 - d * 4.0)) * 0.5 + 0.5;
  float chromo = exp(-d * 26.0) * (0.55 + spic * 0.9);
  float corona = exp(-d * 3.2) * 0.55 * rays + exp(-d * 9.0) * 0.6;
  float fade = smoothstep(1.0, 0.75, r);
  vec3 col = vec3(1.0, 0.42, 0.08) * corona + vec3(1.0, 0.28, 0.05) * chromo * 1.4;
  col += vec3(1.0, 0.85, 0.55) * exp(-d * 14.0) * 0.35;
  col *= fade * step(rs * 0.98, r);
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;

const PROM_VS = /* glsl */ `
uniform float uGrow; uniform float uTime; uniform float uSeed;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  vUv = uv;
  // 由太陽表面往外「長出來」：只縮放高出表面的部分
  float len = length(position);
  vec3 n = position / len;
  float h = (len - ${SUN_R.toFixed(3)}) * uGrow;
  vec3 p = n * (${SUN_R.toFixed(3)} + h);
  // 磁場擾動：讓迴圈輕微扭動
  p += vec3(snoise(position * 3.0 + vec3(uTime * 0.4, uSeed, 0.0)),
            snoise(position * 3.0 + vec3(uSeed, uTime * 0.4, 3.0)),
            snoise(position * 3.0 + vec3(7.0, uSeed, uTime * 0.4))) * 0.035 * smoothstep(0.0, 0.25, h);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalMatrix * normal;
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const PROM_FS = /* glsl */ `
uniform float uTime; uniform float uSeed; uniform float uLife;
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  // 電漿沿迴圈兩側往下流（uv.x：沿著管子，uv.y：繞管子一圈）
  float along = vUv.x;
  float flow = snoise(vec3(abs(along - 0.5) * 9.0 + uTime * 0.9, vUv.y * 3.0, uSeed)) * 0.5 + 0.5;
  float knots = snoise(vec3(along * 26.0 - uTime * 0.5, vUv.y * 5.0, uSeed * 2.0)) * 0.5 + 0.5;
  float dens = pow(flow * 0.7 + knots * 0.5, 2.0);
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float body = 0.4 + pow(rim, 1.5) * 0.8;
  float ends = smoothstep(0.0, 0.06, along) * smoothstep(1.0, 0.94, along);
  float a = dens * body * ends * uLife;
  vec3 col = mix(vec3(1.0, 0.16, 0.03), vec3(1.0, 0.48, 0.14), knots);
  col *= a * 1.35;
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;

// 透明畫布上的正確加法發光：顏色與 alpha 都直接相加（premultiplied）
const ADD = {
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
};

function createSun() {
  const group = new THREE.Group();
  const time = { value: 0 };

  const surface = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_R, 96, 96),
    new THREE.ShaderMaterial({ uniforms: { uTime: time }, vertexShader: SURFACE_VS, fragmentShader: SURFACE_FS })
  );
  group.add(surface);

  const corona = new THREE.Mesh(
    new THREE.PlaneGeometry(SUN_R * 2 * 3.2, SUN_R * 2 * 3.2),
    new THREE.ShaderMaterial({
      uniforms: { uTime: time }, vertexShader: CORONA_VS, fragmentShader: CORONA_FS,
      transparent: true, depthWrite: false, ...ADD,
    })
  );
  corona.renderOrder = -1;

  // 日珥：數個磁力迴圈輪流生滅
  const PROMS = 6, STRANDS = 3;
  const proms = [];
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), axis = new THREE.Vector3();
  const camLocal = new THREE.Vector3(0, 0, 1);
  const randUnit = (v) => v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();

  const spawn = (pr, now) => {
    pr.meshes.forEach((m) => { m.geometry.dispose(); pr.holder.remove(m); });
    pr.meshes.length = 0;
    // 生在「鏡頭看過去的臨邊」：根部垂直於視線，迴圈也沿臨邊展開，才會像照片中的拱形凸出輪廓
    randUnit(tmpA);
    tmpA.addScaledVector(camLocal, -tmpA.dot(camLocal) + (Math.random() - 0.5) * 0.35).normalize();
    axis.copy(camLocal).add(randUnit(tmpB).multiplyScalar(0.35)).normalize();
    const span = 0.32 + Math.random() * 0.45;
    tmpB.copy(tmpA).applyAxisAngle(axis, span);
    const height = 0.22 + Math.random() * 0.55;
    for (let s = 0; s < STRANDS; s++) {
      const jitter = () => new THREE.Vector3((Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.08);
      const a = tmpA.clone().add(jitter()).normalize().multiplyScalar(SUN_R * 0.99);
      const b = tmpB.clone().add(jitter()).normalize().multiplyScalar(SUN_R * 0.99);
      const mid = a.clone().add(b).normalize();
      const hS = height * (0.8 + Math.random() * 0.35);
      const c1 = a.clone().lerp(mid.clone().multiplyScalar(SUN_R), 0.15).normalize().multiplyScalar(SUN_R * (1 + hS * 1.25));
      const c2 = b.clone().lerp(mid.clone().multiplyScalar(SUN_R), 0.15).normalize().multiplyScalar(SUN_R * (1 + hS * 1.25));
      const curve = new THREE.CubicBezierCurve3(a, c1, c2, b);
      const geo = new THREE.TubeGeometry(curve, 72, (0.014 + Math.random() * 0.02) * SUN_R / 0.72, 10, false);
      const m = new THREE.Mesh(geo, pr.mat);
      pr.holder.add(m);
      pr.meshes.push(m);
    }
    pr.mat.uniforms.uSeed.value = Math.random() * 100;
    pr.life = 9 + Math.random() * 8;
    pr.born = now;
  };

  for (let i = 0; i < PROMS; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: time, uSeed: { value: 0 }, uLife: { value: 0 }, uGrow: { value: 0 } },
      vertexShader: PROM_VS, fragmentShader: PROM_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, ...ADD,
    });
    const holder = new THREE.Group();
    group.add(holder);
    const pr = { mat, holder, meshes: [], born: null, life: 10 };
    proms.push(pr); // 第一幀拿到鏡頭位置後才生成
  }

  const ease = (x) => 1 - Math.pow(1 - x, 3);
  const update = (t, dt, camera) => {
    time.value = t;
    group.rotation.y += dt * 0.05; // 太陽自轉
    corona.quaternion.copy(camera.quaternion);
    camLocal.copy(camera.position);
    group.worldToLocal(camLocal).normalize();
    proms.forEach((pr) => {
      if (pr.born === null) { spawn(pr, t); pr.born = t - Math.random() * pr.life * 0.9; }
      const k = (t - pr.born) / pr.life;
      if (k >= 1) { spawn(pr, t); return; }
      // 0~25% 長出，25~75% 停留飄動，75~100% 消散
      const grow = k < 0.25 ? ease(k / 0.25) : 1 + (k - 0.25) * 0.25;
      const lifeA = k < 0.12 ? k / 0.12 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      pr.mat.uniforms.uGrow.value = grow;
      pr.mat.uniforms.uLife.value = Math.max(0, lifeA);
    });
  };

  return { group, corona, update };
}

/* ── 行星 ──────────────────────────────────────────────
   四種分類各有程序化表面：教學＝類地海洋行星、創作＝氣態巨行星、系統＝環狀冰晶行星、
   實驗＝熔岩行星。以太陽（世界原點）為光源，有晝夜交界、大氣邊光與背光面燈光。
   同一套 shader 也用在 AR 放大鏡，所以特寫看到的就是同一顆星。 */
const TYPE = { edu: 0, cre: 1, sys: 2, lab: 3 };
const SIZE = { edu: 0.16, cre: 0.21, sys: 0.145, lab: 0.15 };
const CLASS = { edu: "TERRA · 類地海洋", cre: "GAS GIANT · 氣態巨行星", sys: "RINGED · 環狀冰晶", lab: "MAGMA · 熔岩行星" };

const PLANET_VS = /* glsl */ `
varying vec3 vObj; varying vec3 vWorld; varying vec3 vN;
void main(){
  vObj = position;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const PLANET_FS = /* glsl */ `
uniform float uTime; uniform float uType; uniform float uSeed; uniform float uDim;
uniform vec3 uColor; uniform vec3 uSunPos;
varying vec3 vObj; varying vec3 vWorld; varying vec3 vN;
${NOISE}
void main(){
  vec3 p = normalize(vObj);
  vec3 s = vec3(uSeed, uSeed * 1.7, uSeed * 0.3);
  float t = uTime;
  vec3 N = normalize(vN);
  vec3 L = normalize(uSunPos - vWorld);
  vec3 V = normalize(cameraPosition - vWorld);
  float ndl = dot(N, L);
  float day = smoothstep(-0.08, 0.3, ndl);
  vec3 base; vec3 glow = vec3(0.0);
  if (uType < 0.5) {            // 類地：海洋、陸地、雲層、夜側城市燈
    float h = fbm(p * 2.0 + s);
    vec3 ocean = mix(vec3(0.01, 0.05, 0.14), uColor * 0.4, 0.35 + 0.65 * smoothstep(-0.5, 0.0, h));
    vec3 land = mix(vec3(0.12, 0.3, 0.2), vec3(0.62, 0.56, 0.4), smoothstep(0.08, 0.45, h));
    float isLand = smoothstep(0.0, 0.04, h);
    base = mix(ocean, land, isLand);
    float cl = smoothstep(0.05, 0.55, fbm(p * 3.2 + s + vec3(t * 0.02, 0.0, 0.0)));
    base = mix(base, vec3(0.92, 0.96, 1.0), cl * 0.75);
    float city = step(0.55, snoise(p * 38.0 + s)) * isLand * (1.0 - cl);
    glow = vec3(1.0, 0.78, 0.42) * city * (1.0 - day) * 0.9;
  } else if (uType < 1.5) {     // 氣態巨行星：亂流色帶＋大風暴
    float turb = fbm(p * vec3(1.5, 4.0, 1.5) + s + vec3(t * 0.015, 0.0, 0.0));
    float b = sin((p.y + turb * 0.18) * 16.0 + uSeed) * 0.5 + 0.5;
    float b2 = sin((p.y + turb * 0.3) * 41.0) * 0.5 + 0.5;
    base = mix(uColor * 0.42, mix(uColor, vec3(1.0, 0.93, 0.88), 0.55), b);
    base *= 0.85 + b2 * 0.25;
    vec2 sc = vec2(atan(p.z, p.x) - 0.8 - t * 0.02, (p.y + 0.3) * 3.2);
    float storm = 1.0 - smoothstep(0.25, 0.42, length(vec2(sin(sc.x) * 1.4, sc.y)));
    base = mix(base, vec3(1.0, 0.78, 0.82), storm * 0.75);
  } else if (uType < 2.5) {     // 環狀冰晶：冰裂紋＋夜側科技經緯格
    float h = fbm(p * 3.5 + s);
    float cr = 1.0 - smoothstep(0.0, 0.035, abs(snoise(p * 6.0 + s)));
    base = mix(vec3(0.18, 0.16, 0.32), mix(uColor, vec3(0.92, 0.92, 1.0), 0.55), h * 0.5 + 0.5);
    base += vec3(0.6, 0.7, 1.0) * cr * 0.25;
    vec2 g = abs(fract(vec2(atan(p.z, p.x) * 3.8197, p.y * 6.0)) - 0.5);
    float grid = 1.0 - smoothstep(0.0, 0.035, min(g.x, g.y));
    glow = uColor * grid * (1.0 - day) * 0.6;
  } else {                      // 熔岩：暗色岩殼＋脈動發光裂縫
    float h = fbm(p * 3.0 + s + vec3(0.0, t * 0.015, 0.0));
    float cr = 1.0 - smoothstep(0.0, 0.07, abs(h));
    base = mix(vec3(0.05, 0.06, 0.04), vec3(0.22, 0.24, 0.16), h * 0.5 + 0.5);
    float pulse = 0.75 + 0.25 * sin(t * 2.0 + uSeed);
    glow = mix(uColor, vec3(1.0, 0.95, 0.6), cr * cr) * cr * 1.3 * pulse;
  }
  vec3 col = base * (0.2 + 0.95 * max(ndl * 0.8 + 0.2, 0.0) * day);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += uColor * rim * (0.45 + 0.55 * day);
  col += glow;
  col *= mix(1.0, 0.25, uDim);
  gl_FragColor = vec4(col, 1.0);
}`;

const RING_VS = /* glsl */ `
varying vec3 vObj;
void main(){ vObj = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const RING_FS = /* glsl */ `
uniform vec3 uColor; uniform float uDim; uniform float uSeed;
varying vec3 vObj;
void main(){
  float k = (length(vObj.xy) - 1.4) / 0.6;
  float bands = 0.5 + 0.5 * sin(k * 58.0 + uSeed) * sin(k * 21.0 + 1.3);
  float a = smoothstep(0.0, 0.06, k) * smoothstep(1.0, 0.86, k) * (0.18 + 0.5 * bands);
  a *= mix(1.0, 0.25, uDim);
  gl_FragColor = vec4(mix(uColor, vec3(0.95), 0.45), a);
}`;

function planetMaterial(cat, seed, time) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: time, uType: { value: TYPE[cat] }, uSeed: { value: seed }, uDim: { value: 0 },
      uColor: { value: new THREE.Color(COLOR[cat]) }, uSunPos: { value: new THREE.Vector3() },
    },
    vertexShader: PLANET_VS, fragmentShader: PLANET_FS,
  });
}

function ringMesh(color, seed) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(1.4, 2.0, 96),
    new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uDim: { value: 0 }, uSeed: { value: seed } },
      vertexShader: RING_VS, fragmentShader: RING_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  m.rotation.x = -Math.PI / 2 + 0.42;
  return m;
}

const hex = (c) => "#" + c.toString(16).padStart(6, "0");
const GLYPHS = "▮▯░▒01<>/#%&*+=";
function scramble(el, text, ms = 420) {
  const t0 = performance.now();
  const id = (el._scr = (el._scr || 0) + 1);
  const step = (now) => {
    if (el._scr !== id) return;
    const k = Math.min(1, (now - t0) / ms);
    const shown = Math.floor(text.length * k);
    let out = text.slice(0, shown);
    for (let i = shown; i < text.length; i++) out += text[i] === "\n" || text[i] === " " ? text[i] : GLYPHS[(Math.random() * GLYPHS.length) | 0];
    el.textContent = out;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function mount(panel, projects, cats) {
  const stage = document.createElement("div");
  stage.className = "galaxy-stage";
  stage.setAttribute("aria-hidden", "true");
  stage.innerHTML = `
    <svg class="gx-svg"><polyline class="gx-lead" pathLength="1" points="0,0 0,0"/><circle class="gx-dot" r="2.5"/></svg>
    <div class="gx-reticle"><i></i><i></i><i></i><i></i><b></b><span class="gx-tag">ACQUIRING</span></div>
    <div class="gx-ar"><div class="gx-lens"><canvas></canvas><span class="gx-scan"></span></div></div>
    <div class="gx-card"><small class="gx-id"></small><strong class="gx-name"></strong><span class="gx-data"></span><em>CLICK ▸ ENTER</em></div>
    <div class="gx-hint">HOVER A PLANET TO SCAN</div>`;
  const $ = (s) => stage.querySelector(s);
  const reticle = $(".gx-reticle"), tag = $(".gx-tag"), lead = $(".gx-lead"), dot = $(".gx-dot");
  const lensCanvas = $(".gx-lens canvas");
  const idEl = $(".gx-id"), nameEl = $(".gx-name"), dataEl = $(".gx-data");
  const label = panel.querySelector(".panel-label");
  (label ? label.after(stage) : panel.prepend(stage));
  panel.classList.add("has-galaxy");

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.domElement.className = "gx-main";
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.set(0, 8.4, 8.6);
  camera.lookAt(0, 0, 0);

  const world = new THREE.Group();
  scene.add(world);
  const time = { value: 0 };

  // 太陽
  const sun = createSun();
  world.add(sun.group);
  scene.add(sun.corona);
  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff9a2e, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  coreGlow.scale.set(3.4, 3.4, 1);
  world.add(coreGlow);

  // 背景星點：少而淡，只做景深
  const starGeo = new THREE.BufferGeometry();
  const N = 520, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 12 + Math.random() * 16, th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph), r * Math.sin(ph) * Math.sin(th)], i * 3);
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x94a3b8, size: 0.045, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(stars);

  // 軌道、行星、尾跡
  const TRAIL = 36, TRAIL_ARC = 0.85;
  const planets = [];
  const byCat = {};
  projects.forEach((p) => (byCat[p.cat] ||= []).push(p));
  let idx = 0;
  Object.entries(byCat).forEach(([cat, list]) => {
    const orbit = new THREE.Group();
    orbit.rotation.x = TILT[cat];
    orbit.rotation.z = TILT[cat] * 0.5;
    world.add(orbit);
    const ringPts = [];
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * ORBIT[cat], 0, Math.sin(a) * ORBIT[cat]));
    }
    const orbitMat = new THREE.LineBasicMaterial({ color: COLOR[cat], transparent: true, opacity: 0.1, depthWrite: false });
    orbit.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), orbitMat));
    const c = new THREE.Color(COLOR[cat]);
    list.forEach((p, i) => {
      const seed = Math.random() * 50;
      const holder = new THREE.Group();
      const body = new THREE.Group();
      const mat = planetMaterial(cat, seed, time);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(SIZE[cat], 40, 40), mat);
      body.add(ball);
      let ring = null;
      if (cat === "sys") { ring = ringMesh(COLOR[cat], seed); ring.scale.setScalar(SIZE[cat]); body.add(ring); }
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 10), new THREE.MeshBasicMaterial({ visible: false }));
      holder.add(body, hit);
      orbit.add(holder);
      // 尾跡：沿軌道往後淡出的弧線
      const tGeo = new THREE.BufferGeometry();
      tGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 3), 3));
      const tCol = new Float32Array(TRAIL * 4);
      for (let k = 0; k < TRAIL; k++) tCol.set([c.r, c.g, c.b, Math.pow(k / (TRAIL - 1), 1.6) * 0.5], k * 4);
      tGeo.setAttribute("color", new THREE.BufferAttribute(tCol, 4));
      const tMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
      const trail = new THREE.Line(tGeo, tMat);
      orbit.add(trail);
      const planet = {
        p, cat, idx: idx++, holder, body, ball, ring, mat, trail, tMat, seed,
        r: ORBIT[cat], a: (i / list.length) * Math.PI * 2 + Math.random() * 0.3,
        speed: 0.16 / Math.sqrt(ORBIT[cat]), mul: 1, dim: 0,
      };
      hit.userData.planet = planet;
      planets.push(planet);
    });
  });
  const hits = planets.map((pl) => pl.holder.children[1]);

  // AR 放大鏡（第一次鎖定時才建立第二個 WebGL）
  let lens = null;
  const makeLens = () => {
    const r = new THREE.WebGLRenderer({ canvas: lensCanvas, antialias: true, alpha: true, powerPreference: "low-power" });
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.setSize(lensCanvas.clientWidth || 112, lensCanvas.clientHeight || 112, false);
    const s = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    const mat = planetMaterial("edu", 0, time);
    const body = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 96), mat);
    const ring = ringMesh(COLOR.sys, 0);
    body.add(ball, ring);
    s.add(body);
    return { r, s, cam, mat, body, ball, ring };
  };

  // 尺寸
  let W = 1, H = 1;
  const resize = () => {
    W = stage.clientWidth; H = stage.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // 互動狀態
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  let targetX = 0, targetY = 0, curX = 0, curY = 0, drag = null, spin = 0;
  let hover = null;      // 滑鼠目前指到的行星
  let target = null;     // 正在鎖定（含淡出中）的行星
  let lockT = 0, lostT = 0, locked = false;
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    if (drag !== null) { spin += (e.clientX - drag) * 0.006; drag = e.clientX; }
    if (!target) { targetY = ndc.x * 0.12; targetX = -ndc.y * 0.06; }
  });
  stage.addEventListener("pointerleave", () => { ndc.set(9, 9); drag = null; targetX = 0; targetY = 0; });
  stage.addEventListener("pointerdown", (e) => { if (!hover) { drag = e.clientX; stage.classList.add("is-drag"); } });
  addEventListener("pointerup", () => { drag = null; stage.classList.remove("is-drag"); });
  stage.addEventListener("click", () => { if (hover && locked) location.href = hover.p.url; });

  const setTarget = (pl, now) => {
    target = pl;
    locked = false;
    lockT = now;
    const color = hex(COLOR[pl.cat]);
    stage.style.setProperty("--gx", color);
    stage.classList.remove("is-locked");
    stage.classList.add("is-acq");
    tag.textContent = "ACQUIRING";
    nameEl.textContent = idEl.textContent = dataEl.textContent = "";
  };
  const confirmLock = () => {
    locked = true;
    stage.classList.add("is-locked");
    tag.textContent = "LOCKED";
    const pl = target;
    const period = (Math.PI * 2) / pl.speed;
    scramble(idEl, `TGT-${String(pl.idx + 1).padStart(2, "0")} · ${cats[pl.cat]}`, 300);
    scramble(nameEl, pl.p.name, 480);
    scramble(dataEl, `${CLASS[pl.cat]}  ·  ORBIT ${pl.r.toFixed(2)} AU  ·  T ${period.toFixed(0)}s`, 620);
    if (!lens) lens = makeLens();
    lens.mat.uniforms.uType.value = TYPE[pl.cat];
    lens.mat.uniforms.uSeed.value = pl.seed;
    lens.mat.uniforms.uColor.value.set(COLOR[pl.cat]);
    lens.ring.visible = pl.cat === "sys";
    lens.ring.material.uniforms.uColor.value.set(COLOR[pl.cat]);
    lens.ring.material.uniforms.uSeed.value = pl.seed;
  };
  const release = () => {
    target = null;
    locked = false;
    stage.classList.remove("is-acq", "is-locked");
  };

  const v = new THREE.Vector3(), w = new THREE.Vector3(), camRight = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const scr = (vec) => { w.copy(vec).project(camera); return { x: (w.x * 0.5 + 0.5) * W, y: (-w.y * 0.5 + 0.5) * H }; };
  const LENS = 112, PAD = 12;
  let visible = true, last = performance.now();
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(stage);

  const frame = (now) => {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now * 0.001;
    time.value = t;

    curX += (targetX - curX) * 0.04;
    curY += (targetY - curY) * 0.04;
    world.rotation.x = curX;
    world.rotation.y = curY + spin;
    stars.rotation.y = t * 0.004;
    coreGlow.scale.setScalar(3.4 * (1 + Math.sin(t * 1.5) * 0.04));
    sun.update(t, dt, camera);

    // 命中測試
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hits, false)[0];
    hover = hit ? hit.object.userData.planet : null;
    stage.classList.toggle("is-hover", !!hover);
    if (hover && hover !== target) setTarget(hover, now);
    if (hover) lostT = now;
    if (target && !hover && now - lostT > 160) release();
    if (target && !locked && now - lockT > 300) confirmLock();

    // 行星運行：鎖定目標停住，其他放慢並變暗
    planets.forEach((pl) => {
      const focus = target && pl === target;
      const mulT = target ? (focus ? 0 : 0.15) : 1;
      pl.mul += (mulT - pl.mul) * 0.08;
      pl.a += pl.speed * pl.mul * dt;
      pl.holder.position.set(Math.cos(pl.a) * pl.r, 0, Math.sin(pl.a) * pl.r);
      pl.ball.rotation.y += dt * 0.35;
      const s = focus ? 1.45 : 1;
      pl.body.scale.lerp(v.set(s, s, s), 0.15);
      pl.dim += ((target && !focus ? 1 : 0) - pl.dim) * 0.1;
      pl.mat.uniforms.uDim.value = pl.dim;
      if (pl.ring) pl.ring.material.uniforms.uDim.value = pl.dim;
      pl.tMat.opacity = 1 - pl.dim * 0.8;
      const arr = pl.trail.geometry.attributes.position.array;
      for (let k = 0; k < TRAIL; k++) {
        const a = pl.a - TRAIL_ARC * (1 - k / (TRAIL - 1));
        arr[k * 3] = Math.cos(a) * pl.r; arr[k * 3 + 1] = 0; arr[k * 3 + 2] = Math.sin(a) * pl.r;
      }
      pl.trail.geometry.attributes.position.needsUpdate = true;
    });

    renderer.render(scene, camera);

    // HUD：準星、引導線、AR 放大鏡
    if (target) {
      target.ball.getWorldPosition(v);
      const c = scr(v);
      camRight.setFromMatrixColumn(camera.matrixWorld, 0);
      const e = scr(w.copy(v).addScaledVector(camRight, SIZE[target.cat] * target.body.scale.x * (target.ring ? 1.9 : 1)));
      const rad = Math.hypot(e.x - c.x, e.y - c.y);
      const size = Math.max(30, Math.min(72, rad * 2 + 20));
      reticle.style.left = `${c.x}px`;
      reticle.style.top = `${c.y}px`;
      reticle.style.setProperty("--s", `${size}px`);

      const left = c.x > W / 2;
      stage.classList.toggle("lens-left", left);
      stage.classList.toggle("lens-right", !left);
      const lc = { x: left ? PAD + LENS / 2 : W - PAD - LENS / 2, y: PAD + LENS / 2 };
      const end = { x: lc.x + (left ? LENS / 2 + 4 : -LENS / 2 - 4), y: lc.y };
      const dy = end.y - c.y, dx = end.x - c.x;
      const mid = { x: c.x + Math.sign(dx) * Math.min(Math.abs(dy), Math.abs(dx) * 0.7), y: end.y };
      const L = Math.hypot(mid.x - c.x, mid.y - c.y) || 1;
      const st = { x: c.x + ((mid.x - c.x) / L) * size * 0.55, y: c.y + ((mid.y - c.y) / L) * size * 0.55 };
      lead.setAttribute("points", `${st.x.toFixed(1)},${st.y.toFixed(1)} ${mid.x.toFixed(1)},${mid.y.toFixed(1)} ${end.x.toFixed(1)},${end.y.toFixed(1)}`);
      dot.setAttribute("cx", end.x.toFixed(1));
      dot.setAttribute("cy", end.y.toFixed(1));

      if (locked && lens) {
        // 放大鏡鏡頭沿主鏡頭的視線方向看向行星；鎖定瞬間由遠拉近
        const z = Math.min(1, (now - lockT - 300) / 650);
        const dist = (target.ring ? 5.0 : 3.75) + Math.pow(1 - z, 3) * 6;
        lens.cam.position.copy(camera.position).sub(v).normalize().multiplyScalar(dist);
        lens.cam.up.set(0, 1, 0);
        lens.cam.lookAt(0, 0, 0);
        lens.mat.uniforms.uSunPos.value.copy(v).multiplyScalar(-60);
        target.ball.getWorldQuaternion(q);
        lens.ball.quaternion.copy(q);
        target.body.getWorldQuaternion(q);
        if (target.ring) lens.ring.quaternion.copy(q).multiply(target.ring.quaternion);
        lens.r.render(lens.s, lens.cam);
      }
    }
  };
  requestAnimationFrame(frame);
}

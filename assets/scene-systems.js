/* 系統診斷 — 全像診斷艙
   三個全像模組立在掃描地台上，由電路走線串接、訊號脈衝持續流動，一道掃描平面來回掃過：
   ・晶片（YieldVitals）：核心陣列依負載閃動，上方浮出跑分長條
   ・硬碟（Polik Recovery）：碟片旋轉、讀寫臂擺動，四散的資料碎片在鎖定時飛回碟面重組
   ・網路拓撲（School IT Toolkit）：核心交換器 → 交換器 → AP／話機，封包沿線流動，故障節點被修復
   鎖定時其餘模組轉為 X 光半透明；左上角顯示訪客裝置的真實數據。 */
import { THREE, ADD, mountScene } from "./fx-scene-core.js?v=20261122e";

const C = 0xa78bfa;         // 系統類主色（紫）
const C2 = 0x67e8f9;        // 輔助色（青）
const OK = 0x4ade80, BAD = 0xf87171;

const HOLO_VS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const HOLO_FS = /* glsl */ `
uniform vec3 uColor; uniform float uTime; uniform float uScan; uniform float uDim; uniform float uBoost; uniform float uOpacity;
varying vec3 vN; varying vec3 vV; varying vec3 vW;
void main(){
  float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
  float lines = 0.72 + 0.28 * sin(vW.y * 70.0 - uTime * 3.0);
  float scan = exp(-pow((vW.x - uScan) * 2.4, 2.0));
  float a = (0.1 + fr * 0.8) * lines * uOpacity + scan * 0.22;
  a *= mix(1.0, 0.16, uDim) * (1.0 + uBoost * 0.7);
  vec3 col = uColor * a + vec3(0.8, 0.9, 1.0) * scan * 0.12 * (1.0 - uDim);
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;
const LINE_VS = /* glsl */ `
attribute float aD; varying float vD; varying vec3 vW;
void main(){ vD = aD; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const LINE_FS = /* glsl */ `
uniform vec3 uColor; uniform float uTime; uniform float uScan; uniform float uDim; uniform float uBoost; uniform float uOpacity; uniform float uFlow;
varying float vD; varying vec3 vW;
void main(){
  float scan = exp(-pow((vW.x - uScan) * 2.4, 2.0));
  float pulse = uFlow > 0.0 ? pow(fract(vD * 0.6 - uTime * uFlow), 14.0) * 1.6 : 0.0;
  float a = uOpacity * (0.5 + scan * 0.8) + pulse;
  a *= mix(1.0, 0.14, uDim) * (1.0 + uBoost * 0.6);
  vec3 col = uColor * a;
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;
const FLOOR_FS = /* glsl */ `
uniform vec3 uColor; uniform float uScan; varying vec3 vW;
void main(){
  vec2 g = abs(fract(vW.xz * 1.5) - 0.5);
  float line = 1.0 - smoothstep(0.0, 0.03, min(g.x, g.y));
  vec2 g2 = abs(fract(vW.xz * 0.375) - 0.5);
  float major = 1.0 - smoothstep(0.0, 0.012, min(g2.x, g2.y));
  float fade = 1.0 - smoothstep(3.0, 8.5, length(vW.xz * vec2(0.62, 1.4)));
  float scan = exp(-pow((vW.x - uScan) * 1.6, 2.0));
  float a = (line * 0.1 + major * 0.18 + scan * 0.1) * fade;
  vec3 col = uColor * a + uColor * scan * line * 0.5 * fade;
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;
const SCAN_FS = /* glsl */ `
uniform vec3 uColor; varying vec2 vUv;
void main(){
  float edge = exp(-pow((vUv.x - 0.5) * 40.0, 2.0));
  float body = exp(-pow((vUv.x - 0.5) * 6.0, 2.0)) * 0.12;
  float a = (edge * 0.28 + body * 0.8) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
  vec3 col = uColor * a;
  gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
}`;

export function mount(host, projects) {
  const proj = (path) => projects.find((p) => p.url.includes(path)) || { name: path, url: path };
  const device = {
    cores: navigator.hardwareConcurrency || 0,
    mem: navigator.deviceMemory || 0,
    scr: `${screen.width}×${screen.height}`,
    dpr: Math.round((devicePixelRatio || 1) * 100) / 100,
    fps: 0,
  };

  mountScene(host, {
    color: C,
    hint: "HOVER A MODULE TO DIAGNOSE",
    build(ctx) {
      const { scene, camera, time } = ctx;
      const scanU = { value: -8 };
      camera.position.set(0, 3.1, 8.9);
      camera.lookAt(0, 0.75, 0);
      const world = new THREE.Group();
      scene.add(world);

      // 共用材質工廠：每個模組共用一組 uDim／uBoost，鎖定時整組一起變化
      const holo = (u, color = C, opacity = 1) => new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uTime: time, uScan: scanU, uDim: u.uDim, uBoost: u.uBoost, uOpacity: { value: opacity } },
        vertexShader: HOLO_VS, fragmentShader: HOLO_FS, ...ADD, side: THREE.DoubleSide,
      });
      const lineMat = (u, color = C, opacity = 0.6, flow = 0) => new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(color) }, uTime: time, uScan: scanU, uDim: u.uDim, uBoost: u.uBoost, uOpacity: { value: opacity }, uFlow: { value: flow } },
        vertexShader: LINE_VS, fragmentShader: LINE_FS, ...ADD,
      });
      // 線段幾何（附沿線距離 aD，供脈衝流動）
      const withD = (geo) => {
        const p = geo.attributes.position, d = new Float32Array(p.count);
        for (let i = 1; i < p.count; i++) d[i] = d[i - 1] + Math.hypot(p.getX(i) - p.getX(i - 1), p.getY(i) - p.getY(i - 1), p.getZ(i) - p.getZ(i - 1));
        geo.setAttribute("aD", new THREE.BufferAttribute(d, 1));
        return geo;
      };
      const edges = (geo, mat) => new THREE.LineSegments(withD(new THREE.EdgesGeometry(geo)), mat);
      const solid = (geo, u, color, op) => {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(geo, holo(u, color, op)), edges(geo, lineMat(u, color, 0.75)));
        return g;
      };
      const mkU = () => ({ uDim: { value: 0 }, uBoost: { value: 0 } });
      const hitBox = (w, h, d, y) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
        m.position.y = y;
        return m;
      };

      // 地台與掃描平面
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 10), new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(C) }, uScan: scanU },
        vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: FLOOR_FS, ...ADD,
      }));
      floor.rotation.x = -Math.PI / 2;
      world.add(floor);
      const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(5, 3.4), new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(C2) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: SCAN_FS, ...ADD, side: THREE.DoubleSide,
      }));
      scanPlane.rotation.y = Math.PI / 2;
      scanPlane.position.y = 1.7;
      world.add(scanPlane);

      const modules = [];

      /* ── 模組 A：晶片（YieldVitals） ── */
      {
        const u = mkU(), g = new THREE.Group();
        g.position.set(-4.3, 0, 0);
        const base = solid(new THREE.BoxGeometry(2.1, 0.14, 2.1), u, C, 0.7);
        base.position.y = 0.2;
        const die = solid(new THREE.BoxGeometry(1.2, 0.1, 1.2), u, C2, 0.8);
        die.position.y = 0.32;
        g.add(base, die);
        // 針腳
        const pins = [];
        for (let i = 0; i < 9; i++) {
          const k = -0.85 + i * 0.2125;
          pins.push(k, 0.2, -1.05, k, 0.2, -1.3, k, 0.2, 1.05, k, 0.2, 1.3, -1.05, 0.2, k, -1.3, 0.2, k, 1.05, 0.2, k, 1.3, 0.2, k);
        }
        const pg = new THREE.BufferGeometry();
        pg.setAttribute("position", new THREE.Float32BufferAttribute(pins, 3));
        g.add(new THREE.LineSegments(withD(pg), lineMat(u, C, 0.55)));
        // 核心陣列
        const cores = [];
        for (let i = 0; i < 16; i++) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.22), new THREE.MeshBasicMaterial({ color: C2, ...ADD, opacity: 0.3 }));
          m.position.set(-0.39 + (i % 4) * 0.26, 0.39, -0.39 + Math.floor(i / 4) * 0.26);
          m.userData.phase = Math.random() * 10;
          g.add(m);
          cores.push(m);
        }
        // 跑分長條
        const bars = [];
        const scores = [0.55, 0.9, 0.7, 1.0, 0.62];
        for (let i = 0; i < 5; i++) {
          const b = solid(new THREE.BoxGeometry(0.22, 1, 0.22), u, i === 3 ? C2 : C, 0.9);
          b.position.set(-0.6 + i * 0.3, 0.75, -0.75);
          b.userData = { score: scores[i], h: 0.08 };
          g.add(b);
          bars.push(b);
        }
        const hit = hitBox(2.6, 2.4, 2.6, 1);
        g.add(hit);
        world.add(g);
        modules.push({
          u, g, hit, anchor: die, radius: 1.25, boost: 0,
          info: {
            id: "MOD-01 · BENCHMARK", name: proj("YieldVitals/").name, url: proj("YieldVitals/").url,
            data: () => `效能診斷 · 您的裝置 ${device.cores || "?"} 核心 · ${device.fps} FPS · ${device.scr}`,
          },
          update(t, dt, focus) {
            cores.forEach((m) => {
              const load = focus ? 0.5 + 0.5 * Math.sin(t * 14 + m.userData.phase * 3) : 0.5 + 0.5 * Math.sin(t * 1.6 + m.userData.phase);
              m.material.opacity = (0.12 + load * (focus ? 0.85 : 0.45)) * (1 - u.uDim.value * 0.8);
            });
            bars.forEach((b, i) => {
              const target = focus ? b.userData.score * 1.5 : 0.12 + 0.08 * Math.sin(t * 2 + i);
              b.userData.h += (target - b.userData.h) * (focus ? 0.08 : 0.1);
              b.scale.y = Math.max(0.02, b.userData.h);
              b.position.y = 0.45 + b.userData.h / 2;
            });
          },
        });
      }

      /* ── 模組 B：硬碟（Polik Recovery） ── */
      {
        const u = mkU(), g = new THREE.Group();
        const repair = { value: 0 };
        const case_ = solid(new THREE.BoxGeometry(2.3, 0.16, 2.9), u, C, 0.45);
        case_.position.y = 0.16;
        g.add(case_);
        const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.04, 96, 1), new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color(C2) }, uTime: time, uDim: u.uDim, uRepair: repair },
          vertexShader: `varying vec3 vO; void main(){ vO = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor; uniform float uDim; uniform float uRepair; varying vec3 vO;
            float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            void main(){
              float r = length(vO.xz); float ang = atan(vO.z, vO.x) / 6.28318 + 0.5;
              float ring = floor(r * 14.0); float sec = floor(ang * 36.0);
              float bad = step(0.86, h(vec2(ring, sec))) * step(0.25, r);
              float track = 0.55 + 0.45 * sin(r * 140.0);
              float rim = smoothstep(0.93, 1.0, r) + (1.0 - smoothstep(0.18, 0.24, r)) * step(0.12, r);
              vec3 good = mix(uColor, vec3(${new THREE.Color(OK).toArray().map((x) => x.toFixed(3)).join(",")}), uRepair * bad);
              vec3 col = mix(good, vec3(${new THREE.Color(BAD).toArray().map((x) => x.toFixed(3)).join(",")}), bad * (1.0 - uRepair));
              float a = (0.12 + track * 0.14 + rim * 0.5 + bad * 0.45) * step(0.12, r) * mix(1.0, 0.16, uDim);
              col *= a;
              gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
            }`,
          ...ADD, side: THREE.DoubleSide,
        }));
        platter.position.set(0, 0.32, -0.25);
        g.add(platter);
        // 讀寫臂
        const armPivot = new THREE.Group();
        armPivot.position.set(0.95, 0.38, 0.95);
        const arm = solid(new THREE.BoxGeometry(0.08, 0.04, 1.3), u, C, 0.9);
        arm.position.z = -0.6;
        armPivot.add(arm);
        g.add(armPivot);
        // 資料碎片
        const FR = 70;
        const frag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: C2, ...ADD, opacity: 0.85 }), FR);
        const fd = [];
        for (let i = 0; i < FR; i++) {
          const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.65;
          fd.push({
            out: new THREE.Vector3((Math.random() - 0.5) * 3.2, 0.7 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4),
            home: new THREE.Vector3(Math.cos(a) * r, 0.36, Math.sin(a) * r - 0.25),
            p: new THREE.Vector3(), k: 0, delay: Math.random() * 0.6, spin: Math.random() * 6,
          });
          fd[i].p.copy(fd[i].out);
        }
        g.add(frag);
        const hit = hitBox(2.7, 2.6, 3.1, 1.1);
        g.add(hit);
        world.add(g);
        const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e3 = new THREE.Euler(), sc = new THREE.Vector3();
        let spinV = 1.2, lockedAt = 0;
        modules.push({
          u, g, hit, anchor: platter, radius: 1.35, boost: 0,
          info: {
            id: "MOD-02 · RECOVERY", name: proj("polik-recovery/").name, url: proj("polik-recovery/").url,
            data: "資料救援 · 唯讀優先 · 碎片重組 SECTOR REBUILD",
          },
          onLock: (c) => { lockedAt = c.time.value; },
          update(t, dt, focus) {
            spinV += ((focus ? 7 : 1.2) - spinV) * 0.05;
            platter.rotation.y += spinV * dt;
            armPivot.rotation.y = -0.35 + Math.sin(t * (focus ? 5 : 0.8)) * 0.28;
            repair.value += ((focus && t - lockedAt > 0.9 ? 1 : 0) - repair.value) * 0.05;
            frag.material.opacity = 0.85 * (1 - u.uDim.value * 0.85);
            fd.forEach((f, i) => {
              const goHome = focus && t - lockedAt > f.delay;
              f.k += ((goHome ? 1 : 0) - f.k) * (goHome ? 0.07 : 0.04);
              const bob = Math.sin(t * 1.3 + i) * 0.08 * (1 - f.k);
              f.p.lerpVectors(f.out, f.home, f.k);
              f.p.y += bob;
              e3.set(t * f.spin * (1 - f.k), t * 0.7 * (1 - f.k), 0);
              qq.setFromEuler(e3);
              const s = 1 - f.k * 0.6;
              m4.compose(f.p, qq, sc.set(s, s, s));
              frag.setMatrixAt(i, m4);
            });
            frag.instanceMatrix.needsUpdate = true;
          },
        });
      }

      /* ── 模組 C：網路拓撲（School IT Toolkit） ── */
      {
        const u = mkU(), g = new THREE.Group();
        g.position.set(4.3, 0, 0);
        const nodes = [];
        const core = solid(new THREE.IcosahedronGeometry(0.24, 0), u, C2, 1);
        core.position.set(0, 1.75, 0);
        nodes.push(core);
        const sw = [], leaves = [];
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + 0.5;
          const n = solid(new THREE.BoxGeometry(0.34, 0.12, 0.22), u, C, 1);
          n.position.set(Math.cos(a) * 0.95, 1.05, Math.sin(a) * 0.65);
          nodes.push(n); sw.push(n);
        }
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + 0.2;
          const n = solid(new THREE.OctahedronGeometry(0.1, 0), u, C, 1);
          n.position.set(Math.cos(a) * 1.35, 0.35, Math.sin(a) * 1.0);
          nodes.push(n); leaves.push(n);
        }
        nodes.forEach((n) => g.add(n));
        const links = [];
        sw.forEach((s) => links.push([core.position, s.position]));
        leaves.forEach((l, i) => links.push([sw[Math.floor(i / 3)].position, l.position]));
        const lp = [];
        links.forEach(([a, b]) => lp.push(a.x, a.y, a.z, b.x, b.y, b.z));
        const lg = new THREE.BufferGeometry();
        lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
        g.add(new THREE.LineSegments(withD(lg), lineMat(u, C, 0.45)));
        // 故障節點
        const faulty = leaves[4];
        const alarm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), new THREE.MeshBasicMaterial({ color: BAD, ...ADD, opacity: 0.5 }));
        alarm.position.copy(faulty.position);
        g.add(alarm);
        // 封包
        const PK = 48;
        const pg = new THREE.BufferGeometry();
        const pp = new Float32Array(PK * 3);
        pg.setAttribute("position", new THREE.BufferAttribute(pp, 3));
        const pmat = new THREE.PointsMaterial({ color: C2, size: 0.09, ...ADD, opacity: 0.95 });
        const packets = new THREE.Points(pg, pmat);
        g.add(packets);
        const pk = Array.from({ length: PK }, () => ({ l: (Math.random() * links.length) | 0, k: Math.random(), sp: 0.3 + Math.random() * 0.5, dir: Math.random() < 0.5 ? 1 : -1 }));
        const hit = hitBox(3, 2.6, 2.6, 1.1);
        g.add(hit);
        world.add(g);
        let lockedAt = 0, fixed = 0;
        modules.push({
          u, g, hit, anchor: core, radius: 1.45, boost: 0,
          info: {
            id: "MOD-03 · AI OPS", name: proj("school-it-toolkit/").name, url: proj("school-it-toolkit/").url,
            data: "AI 系管 · 核心交換器 → 交換器 → AP／話機 · 故障自動定位",
          },
          onLock: (c) => { lockedAt = c.time.value; },
          update(t, dt, focus) {
            g.rotation.y = Math.sin(t * 0.25) * 0.25;
            fixed += ((focus && t - lockedAt > 1.0 ? 1 : 0) - fixed) * 0.06;
            alarm.material.color.lerpColors(new THREE.Color(BAD), new THREE.Color(OK), fixed);
            alarm.material.opacity = (0.25 + 0.35 * (fixed > 0.5 ? 0.6 : 0.5 + 0.5 * Math.sin(t * 9))) * (1 - u.uDim.value * 0.85);
            alarm.scale.setScalar(1 + fixed * 0.4 * Math.sin(t * 3) ** 2);
            pmat.opacity = 0.95 * (1 - u.uDim.value * 0.85);
            const active = focus ? PK : 22;
            const speed = focus ? 2.6 : 1;
            pk.forEach((p, i) => {
              if (i >= active) { pp[i * 3 + 1] = -99; return; }
              p.k += p.sp * speed * dt;
              if (p.k > 1) { p.k = 0; p.l = (Math.random() * links.length) | 0; p.dir = Math.random() < 0.5 ? 1 : -1; }
              const [a, b] = links[p.l];
              const k = p.dir > 0 ? p.k : 1 - p.k;
              pp[i * 3] = a.x + (b.x - a.x) * k; pp[i * 3 + 1] = a.y + (b.y - a.y) * k; pp[i * 3 + 2] = a.z + (b.z - a.z) * k;
            });
            pg.attributes.position.needsUpdate = true;
            nodes.forEach((n, i) => { n.rotation.y = t * (i === 0 ? 0.8 : 0.4); });
          },
        });
      }

      // 地面電路走線：晶片 → 硬碟 → 網路，脈衝流動
      const traceU = mkU();
      const path = (pts) => {
        const geo = withD(new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, 0.02, z))));
        world.add(new THREE.Line(geo, lineMat(traceU, C2, 0.22, 0.55)));
      };
      path([[-3.2, 0.3], [-2.2, 0.3], [-1.9, 0.6], [-1.2, 0.6]]);
      path([[-3.2, -0.4], [-2.5, -0.4], [-2.1, -0.8], [-1.2, -0.8]]);
      path([[1.2, 0.5], [1.9, 0.5], [2.3, 0.15], [3.0, 0.15]]);
      path([[1.2, -0.6], [2.0, -0.6], [2.4, -0.95], [3.1, -0.95]]);
      path([[-1.2, 1.5], [1.2, 1.5]]);

      // 即時裝置讀數（真實數據）
      const ro = document.createElement("div");
      ro.className = "sx-readout";
      ctx.stage.appendChild(ro);
      const memTxt = device.mem ? `${device.mem} GB+` : "—";
      let fpsN = 0, fpsT = performance.now();
      const paintRO = () => {
        ro.innerHTML = `<b>DIAGNOSTIC BAY · LIVE</b>` +
          `<span>CPU CORES</span><i>${device.cores || "—"}</i>` +
          `<span>MEMORY</span><i>${memTxt}</i>` +
          `<span>DISPLAY</span><i>${device.scr} @${device.dpr}x</i>` +
          `<span>FRAME RATE</span><i>${device.fps || "…"} fps</i>`;
      };
      paintRO();

      return {
        targets: modules.map((m) => ({ hit: m.hit, anchor: m.anchor, radius: m.radius, info: m.info, onLock: m.onLock, mod: m })),
        update(t, dt, c) {
          fpsN++;
          const now = performance.now();
          if (now - fpsT > 600) { device.fps = Math.round((fpsN * 1000) / (now - fpsT)); fpsN = 0; fpsT = now; paintRO(); }
          scanU.value = -7 + ((t * 2.2) % 14);
          scanPlane.position.x = scanU.value;
          const focusMod = c.focus ? c.focus.mod : null;
          // 視差
          const tx = c.inside && !focusMod ? c.ndc.x * 0.12 : 0;
          const ty = c.inside && !focusMod ? -c.ndc.y * 0.04 : 0;
          world.rotation.y += (tx + Math.sin(t * 0.15) * 0.06 - world.rotation.y) * 0.04;
          world.rotation.x += (ty - world.rotation.x) * 0.04;
          modules.forEach((m) => {
            const isF = m === focusMod;
            m.u.uDim.value += ((focusMod && !isF ? 1 : 0) - m.u.uDim.value) * 0.1;
            m.u.uBoost.value += ((isF && c.locked ? 1 : 0) - m.u.uBoost.value) * 0.1;
            m.update(t, dt, isF && c.locked);
          });
          traceU.uDim.value = focusMod ? 0.6 : 0;
        },
      };
    },
  });
}

/* 內容創作 — 光與聲的製作台
   中央是隨節拍變形的聲波球與 64 柱頻譜環；左邊的錄影機把畫面一格格收進環繞流動的底片帶；
   右邊的 9:16 手機播放短影音卡片。滑鼠左右移動像拖動播放頭，底片帶跟著前後捲動。
   「▶ 試聽節拍」用 WebAudio 即時合成音樂（不用麥克風），頻譜與聲波球改由真實音訊驅動。
   ・錄影機（Screenrecorder Pro）：鎖定時 REC 急閃、取景框閃光、底片加速
   ・聲波球（Audio Visualizer 3D）：鎖定時劇烈律動、頻譜柱拉高
   ・手機（YouTube Shorts Embed）：鎖定時快速上滑、愛心往上飄 */
import { THREE, ADD, NOISE, mountScene } from "./fx-scene-core.js?v=20261123b";

const C = 0xf472b6, C2 = 0xa78bfa, C3 = 0x22d3ee;

const SPHERE_VS = /* glsl */ `
uniform float uTime; uniform float uLevel; uniform float uAmp;
varying vec3 vN; varying vec3 vV; varying float vD;
${NOISE}
void main(){
  float n = snoise(normal * 1.6 + vec3(uTime * 0.35));
  float n2 = snoise(normal * 4.0 - vec3(uTime * 0.6));
  float d = (n * 0.6 + n2 * 0.25) * (0.12 + uLevel * 0.35) * uAmp + uLevel * 0.08 * uAmp;
  vD = d;
  vec3 p = position + normal * d;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SPHERE_FS = /* glsl */ `
uniform float uDim; uniform float uLevel;
varying vec3 vN; varying vec3 vV; varying float vD;
void main(){
  float fr = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.2);
  vec3 a = vec3(0.96, 0.45, 0.71), b = vec3(0.65, 0.55, 0.98), c = vec3(0.13, 0.83, 0.93);
  float k = clamp(vD * 3.0 + 0.5, 0.0, 1.0);
  vec3 col = mix(mix(b, a, smoothstep(0.2, 0.6, k)), c, smoothstep(0.7, 1.0, k));
  col = col * (0.25 + 0.5 * k) + col * fr * (1.2 + uLevel);
  col *= mix(1.0, 0.25, uDim);
  gl_FragColor = vec4(col, 1.0);
}`;

function thumb(i, w = 160, h = 96, vertical = false) {
  const c = document.createElement("canvas");
  c.width = vertical ? 108 : w; c.height = vertical ? 192 : h;
  const g = c.getContext("2d");
  const pals = [["#f472b6", "#7c3aed"], ["#22d3ee", "#1e3a8a"], ["#fbbf24", "#db2777"], ["#34d399", "#0f766e"], ["#a78bfa", "#be185d"], ["#fb7185", "#f59e0b"]];
  const [p, q] = pals[i % pals.length];
  const gr = g.createLinearGradient(0, 0, c.width, c.height);
  gr.addColorStop(0, p); gr.addColorStop(1, q);
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  g.globalAlpha = 0.35; g.fillStyle = "#fff";
  g.beginPath(); g.arc(c.width * (0.3 + (i % 3) * 0.2), c.height * 0.42, c.width * 0.22, 0, 7); g.fill();
  g.fillRect(c.width * 0.55, c.height * 0.25, c.width * 0.3, c.height * 0.3);
  g.globalAlpha = 0.9;
  if (vertical) {
    g.fillStyle = "rgba(255,255,255,.85)";
    g.fillRect(10, c.height - 34, c.width * 0.6, 7);
    g.fillRect(10, c.height - 22, c.width * 0.4, 6);
  } else {
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(0, c.height - 14, c.width, 14);
    g.fillStyle = "#fff"; g.fillRect(6, c.height - 9, c.width * (0.2 + (i % 4) * 0.15), 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function heartTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#fb7185";
  g.beginPath();
  g.moveTo(32, 56); g.bezierCurveTo(4, 36, 6, 10, 22, 10); g.bezierCurveTo(28, 10, 32, 16, 32, 20);
  g.bezierCurveTo(32, 16, 36, 10, 42, 10); g.bezierCurveTo(58, 10, 60, 36, 32, 56); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── 合成音樂：鼓、踩鈸、貝斯、撥弦（112 BPM，A 小調） ── */
function createSynth() {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const master = ac.createGain();
  master.gain.value = 0;
  const analyser = ac.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.78;
  master.connect(analyser);
  analyser.connect(ac.destination);
  const noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const env = (node, t, a, peak, d) => { node.gain.setValueAtTime(0.0001, t); node.gain.exponentialRampToValueAtTime(peak, t + a); node.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const kick = (t) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    env(g, t, 0.004, 0.9, 0.3); o.connect(g).connect(master); o.start(t); o.stop(t + 0.4);
  };
  const hat = (t, v) => {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = "highpass"; f.frequency.value = 7000;
    env(g, t, 0.002, v, 0.05); s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + 0.1);
  };
  const tone = (t, freq, type, v, d, cutoff) => {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = type; o.frequency.value = freq; f.type = "lowpass"; f.frequency.value = cutoff;
    env(g, t, 0.01, v, d); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + d + 0.05);
  };
  const BASS = [55, 55, 0, 55, 65.41, 0, 73.42, 0, 55, 55, 0, 82.41, 73.42, 0, 65.41, 0];
  const MEL = [440, 0, 523.25, 0, 659.25, 0, 587.33, 523.25, 440, 0, 392, 0, 440, 0, 0, 0];
  const step = 60 / 112 / 4;
  let next = 0, i = 0, timer = 0;
  const schedule = () => {
    while (next < ac.currentTime + 0.12) {
      const s = i % 16, bar = Math.floor(i / 16) % 4;
      if (s % 4 === 0) kick(next);
      if (s % 2 === 1) hat(next, s % 4 === 3 ? 0.18 : 0.08);
      if (BASS[s]) tone(next, BASS[s] * (bar === 3 ? 1.122 : 1), "sawtooth", 0.22, step * 1.6, 600);
      if (MEL[s] && bar % 2 === 1) tone(next, MEL[s], "triangle", 0.12, step * 2.2, 3000);
      next += step; i++;
    }
  };
  return {
    analyser, data: new Uint8Array(analyser.frequencyBinCount),
    start() {
      ac.resume();
      next = ac.currentTime + 0.05;
      timer = setInterval(schedule, 25);
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(0.3, ac.currentTime, 0.05);
    },
    stop() {
      clearInterval(timer);
      master.gain.setTargetAtTime(0, ac.currentTime, 0.08);
      setTimeout(() => ac.suspend(), 400);
    },
  };
}

export function mount(host, projects) {
  const proj = (path) => projects.find((p) => p.url.endsWith("/" + path)) || { name: path, url: path };
  let synth = null, playing = false;

  mountScene(host, {
    color: C,
    fov: 34,
    hint: "MOVE TO SCRUB · HOVER TO FOCUS",
    build(ctx) {
      const { scene, camera, time, stage } = ctx;
      camera.position.set(0, 2.3, 10.6);
      camera.lookAt(0, 1.05, 0);
      const world = new THREE.Group();
      scene.add(world);

      // 試聽按鈕
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cx-beat";
      btn.tabIndex = -1;
      btn.textContent = "▶ 試聽節拍";
      stage.appendChild(btn);
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        try {
          synth ||= createSynth();
          playing = !playing;
          playing ? synth.start() : synth.stop();
          btn.textContent = playing ? "■ 停止節拍" : "▶ 試聽節拍";
          btn.classList.toggle("is-on", playing);
        } catch { btn.remove(); }
      });

      const modules = [];
      const mkMod = (pos, hit, radius, info) => {
        const g = new THREE.Group();
        g.position.copy(pos);
        world.add(g);
        const h = new THREE.Mesh(new THREE.BoxGeometry(...hit), new THREE.MeshBasicMaterial({ visible: false }));
        h.position.y = hit[1] / 2;
        g.add(h);
        const anchor = new THREE.Object3D();
        anchor.position.y = hit[1] * 0.5;
        g.add(anchor);
        const m = { g, hit: h, anchor, radius, info, dim: 0, basics: [], update: () => {} };
        modules.push(m);
        return m;
      };
      const basic = (m, color, o = {}) => {
        const mt = new THREE.MeshBasicMaterial({ color, ...o });
        mt.userData.base = new THREE.Color(color);
        mt.userData.op = o.opacity ?? 1;
        m.basics.push(mt);
        return mt;
      };

      // 地台：暗色圓盤＋光環
      const floor = new THREE.Mesh(new THREE.CircleGeometry(6.5, 64), new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; varying vec2 vP;
          void main(){
            float r = length(vP * vec2(0.8, 1.6));
            float rings = pow(0.5 + 0.5 * sin(r * 9.0 - uTime * 1.5), 12.0) * 0.12;
            float a = (rings + exp(-r * 0.9) * 0.18) * (1.0 - smoothstep(3.5, 6.0, r));
            vec3 col = mix(vec3(0.96, 0.45, 0.71), vec3(0.65, 0.55, 0.98), smoothstep(0.0, 4.0, r)) * a;
            gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
          }`,
        ...ADD,
      }));
      floor.rotation.x = -Math.PI / 2;
      world.add(floor);

      /* ── 聲波球＋頻譜環（Audio Visualizer 3D） ── */
      const V = mkMod(new THREE.Vector3(0, 0, 0), [3.6, 3.2, 3.2], 1.55, {
        id: "FX-02 · VISUALIZE", name: proj("Audio-Visualizer-3D/").name, url: proj("Audio-Visualizer-3D/").url,
        data: "音樂視覺化 · 3D 頻譜 · 瀏覽器直接輸出 MP4",
      });
      const sphU = { uTime: time, uLevel: { value: 0 }, uAmp: { value: 1 }, uDim: { value: 0 } };
      const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 48), new THREE.ShaderMaterial({ uniforms: sphU, vertexShader: SPHERE_VS, fragmentShader: SPHERE_FS }));
      sphere.position.y = 1.45;
      V.g.add(sphere);
      const wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.08, 3), basic(V, C2, { wireframe: true, ...ADD, opacity: 0.18 }));
      wire.position.y = 1.45;
      V.g.add(wire);
      V.anchor.position.y = 1.4;
      const BARS = 64;
      const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1, 0.07), new THREE.MeshBasicMaterial({ ...ADD, opacity: 1 }), BARS);
      const barCol = new THREE.Color();
      for (let i = 0; i < BARS; i++) {
        barCol.setHSL(0.92 - (i / BARS) * 0.42, 0.85, 0.62);
        bars.setColorAt(i, barCol);
      }
      V.g.add(bars);
      const spec = new Float32Array(BARS);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
      V.update = (t, dt, focus, level) => {
        sphU.uAmp.value += ((focus ? 2.2 : 1) - sphU.uAmp.value) * 0.08;
        sphU.uLevel.value = level;
        sphU.uDim.value = V.dim;
        sphere.rotation.y += dt * 0.25;
        wire.rotation.y -= dt * 0.15;
        wire.scale.setScalar(1 + level * 0.12);
        for (let i = 0; i < BARS; i++) {
          const a = (i / BARS) * Math.PI * 2;
          const h = 0.05 + spec[i] * (focus ? 2.0 : 0.9);
          pv.set(Math.cos(a) * 1.7, h / 2, Math.sin(a) * 1.7);
          q.setFromAxisAngle(pv.clone().set(0, 1, 0), -a);
          m4.compose(pv, q, sv.set(1, h, 1));
          bars.setMatrixAt(i, m4);
        }
        bars.instanceMatrix.needsUpdate = true;
        bars.material.opacity = 1 - V.dim * 0.8;
      };

      /* ── 錄影機＋底片帶（Screenrecorder Pro） ── */
      const R = mkMod(new THREE.Vector3(-4.6, 0, 0.8), [1.9, 2.6, 1.8], 1.05, {
        id: "FX-01 · CAPTURE", name: proj("Screenrecorder/").name, url: proj("Screenrecorder/").url,
        data: "螢幕錄影 · 鏡頭子母畫面 · 本機處理不上傳",
      });
      const legMat = basic(R, 0x64748b);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.45), legMat);
        leg.position.set(Math.cos(a) * 0.28, 0.68, Math.sin(a) * 0.28);
        leg.rotation.set(Math.sin(a) * 0.38, 0, -Math.cos(a) * 0.38);
        R.g.add(leg);
      }
      const camBody = new THREE.Group();
      camBody.position.y = 1.55;
      camBody.rotation.y = -0.35;
      camBody.add(new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.5), basic(R, 0x1e1b2e)));
      const bodyEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.85, 0.52, 0.5)), new THREE.LineBasicMaterial({ color: C, transparent: true }));
      camBody.add(bodyEdge);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.36, 24), basic(R, 0x334155));
      lens.rotation.z = Math.PI / 2;
      lens.position.x = 0.58;
      camBody.add(lens);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), basic(R, C3, { ...ADD, opacity: 0.8 }));
      glass.rotation.y = Math.PI / 2;
      glass.position.x = 0.765;
      camBody.add(glass);
      const rec = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      rec.position.set(-0.3, 0.3, 0.12);
      camBody.add(rec);
      R.g.add(camBody);
      // 取景框（從鏡頭射向底片帶）
      const fr = new THREE.BufferGeometry().setFromPoints([
        [0, 0, 0], [2.4, 0.55, 0.75], [0, 0, 0], [2.4, -0.45, 0.75], [0, 0, 0], [2.4, 0.55, -0.75], [0, 0, 0], [2.4, -0.45, -0.75],
        [2.4, 0.55, 0.75], [2.4, -0.45, 0.75], [2.4, -0.45, 0.75], [2.4, -0.45, -0.75], [2.4, -0.45, -0.75], [2.4, 0.55, -0.75], [2.4, 0.55, -0.75], [2.4, 0.55, 0.75],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const frMat = new THREE.LineBasicMaterial({ color: C, ...ADD, opacity: 0.15 });
      const frustum = new THREE.LineSegments(fr, frMat);
      frustum.position.set(0.76, 0, 0);
      camBody.add(frustum);
      // 底片帶：環繞聲波球的傾斜橢圓
      const FRAMES = 16;
      const film = [];
      const filmGroup = new THREE.Group();
      world.add(filmGroup);
      const sprocket = basic(R, 0x0b0b14);
      for (let i = 0; i < FRAMES; i++) {
        const f = new THREE.Group();
        const back = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.72), sprocket);
        const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.5), basic(R, 0xffffff, { map: thumb(i), transparent: true }));
        pic.position.z = 0.002;
        const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, ...ADD, opacity: 0 }));
        flash.position.z = 0.004;
        f.add(back, pic, flash);
        back.material.side = pic.material.side = THREE.DoubleSide;
        filmGroup.add(f);
        film.push({ f, flash, a: (i / FRAMES) * Math.PI * 2 });
      }
      const filmPos = (a, out) => out.set(Math.cos(a) * 3.15, 1.45 + Math.sin(a) * 0.32, Math.sin(a) * 1.35);
      let filmSpeed = 0.25, nextShot = 0, recLock = false;
      R.onLock = () => { recLock = true; };
      R.onRelease = () => { recLock = false; };
      const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), camWorld = new THREE.Vector3();
      R.update = (t, dt, focus, level, c) => {
        const scrub = c.inside && !c.focus ? c.ndc.x * 0.9 : 0;
        filmSpeed += (((focus ? 1.3 : 0.22) + scrub) - filmSpeed) * 0.05;
        rec.visible = Math.sin(t * (focus ? 18 : 4)) > -0.2;
        frMat.opacity += ((focus ? 0.55 : 0.12) - frMat.opacity) * 0.1;
        bodyEdge.material.opacity = 1 - R.dim * 0.8;
        camBody.rotation.x = Math.sin(t * 0.7) * 0.03;
        // 拍攝：找出最靠近錄影機的格子打閃光
        camBody.getWorldPosition(camWorld);
        if (focus && t > nextShot) {
          let best = null, bd = 1e9;
          film.forEach((fm) => { fm.f.getWorldPosition(tmp); const d = tmp.distanceToSquared(camWorld); if (d < bd) { bd = d; best = fm; } });
          if (best) best.flash.material.opacity = 0.9;
          nextShot = t + 0.35;
        }
        film.forEach((fm) => {
          fm.a += filmSpeed * dt * 0.6;
          filmPos(fm.a, fm.f.position);
          filmPos(fm.a + 0.01, tmp2);
          fm.f.lookAt(camera.position);
          fm.flash.material.opacity *= 0.88;
          const back = fm.f.position.z < 0 ? 0.55 : 1;
          fm.f.scale.setScalar(back === 1 ? 1 : 0.92);
        });
        filmGroup.rotation.z = Math.sin(t * 0.3) * 0.04;
      };

      /* ── 手機（YouTube Shorts Embed） ── */
      const S = mkMod(new THREE.Vector3(4.5, 0, 0.7), [1.8, 3.2, 1.2], 1.2, {
        id: "FX-03 · EMBED", name: proj("ytshort/").name, url: proj("ytshort/").url,
        data: "YouTube Shorts 嵌入 · 直式播放 · 網頁一鍵貼上",
      });
      const phone = new THREE.Group();
      phone.position.y = 1.55;
      phone.rotation.y = -0.38;
      S.g.add(phone);
      phone.add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.45, 0.1), basic(S, 0x111827)));
      const pEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.3, 2.45, 0.1)), new THREE.LineBasicMaterial({ color: C, transparent: true }));
      phone.add(pEdge);
      const screenBg = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 2.22), basic(S, 0x020617));
      screenBg.position.z = 0.052;
      phone.add(screenBg);
      const clipTop = new THREE.Plane(), clipBot = new THREE.Plane();
      const cards = [0, 1, 2, 3].map((i) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 2.0), basic(S, 0xffffff, { map: thumb(i + 2, 0, 0, true), clippingPlanes: [clipTop, clipBot] }));
        m.position.z = 0.055;
        phone.add(m);
        return m;
      });
      // 右側互動圖示
      [0.15, -0.15, -0.45].forEach((y, i) => {
        const ic = new THREE.Mesh(new THREE.CircleGeometry(0.07, 18), basic(S, [0xfb7185, 0xffffff, 0xffffff][i], { transparent: true, opacity: 0.9 }));
        ic.position.set(0.45, y, 0.06);
        phone.add(ic);
      });
      const hearts = [];
      const hTex = heartTexture();
      for (let i = 0; i < 14; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: hTex, transparent: true, opacity: 0, depthWrite: false }));
        sp.scale.setScalar(0.18);
        sp.userData = { t: Math.random(), x: (Math.random() - 0.5) * 0.3 };
        phone.add(sp);
        hearts.push(sp);
      }
      let scroll = 0, target = 0, nextSwipe = 0;
      const pq = new THREE.Quaternion(), pp = new THREE.Vector3(), up = new THREE.Vector3();
      S.update = (t, dt, focus) => {
        if (t > nextSwipe) { target += 1; nextSwipe = t + (focus ? 0.55 : 2.2); }
        scroll += (target - scroll) * (focus ? 0.2 : 0.14);
        cards.forEach((m, i) => {
          let k = ((i - scroll) % 4 + 4) % 4;
          if (k > 2) k -= 4;
          m.position.y = -k * 2.06;
        });
        phone.position.y = 1.55 + Math.sin(t * 1.1) * 0.05;
        // 裁切面：螢幕上下緣
        phone.updateWorldMatrix(true, false);
        phone.getWorldQuaternion(pq);
        up.set(0, 1, 0).applyQuaternion(pq);
        clipTop.setFromNormalAndCoplanarPoint(up.clone().negate(), pp.set(0, 1.1, 0).applyMatrix4(phone.matrixWorld));
        clipBot.setFromNormalAndCoplanarPoint(up, pp.set(0, -1.1, 0).applyMatrix4(phone.matrixWorld));
        pEdge.material.opacity = 1 - S.dim * 0.8;
        hearts.forEach((h) => {
          const u = h.userData;
          u.t += dt * (focus ? 0.9 : 0);
          if (u.t > 1) { u.t = 0; u.x = (Math.random() - 0.5) * 0.3; }
          h.position.set(0.45 + u.x + Math.sin(u.t * 9) * 0.05, 0.15 + u.t * 1.3, 0.1);
          h.material.opacity += ((focus ? Math.sin(u.t * Math.PI) : 0) - h.material.opacity) * 0.2;
        });
      };

      ctx.renderer.localClippingEnabled = true;

      // 合成節拍（未播放音樂時）
      const fake = (t) => {
        const beat = (t * 112) / 60;
        const kick = Math.exp(-(beat % 1) * 5);
        for (let i = 0; i < BARS; i++) {
          const f = i / BARS;
          const s = (0.5 + 0.5 * Math.sin(t * (2 + f * 7) + i * 0.7)) * (0.5 + 0.5 * Math.sin(t * 1.3 + i * 0.23));
          spec[i] += ((s * 0.45 * (1 - f * 0.5) + kick * Math.max(0, 0.7 - f * 2.5)) - spec[i]) * 0.3;
        }
        return kick;
      };

      return {
        targets: modules.map((m) => ({ hit: m.hit, anchor: m.anchor, radius: m.radius, info: m.info, mod: m, onLock: (c) => m.onLock?.(c), onRelease: (c) => m.onRelease?.(c) })),
        update(t, dt, c) {
          let level;
          if (playing && synth) {
            synth.analyser.getByteFrequencyData(synth.data);
            const n = synth.data.length;
            for (let i = 0; i < BARS; i++) {
              // 對數取樣，低頻佔較多柱
              const idx = Math.min(n - 1, Math.floor(Math.pow(i / BARS, 1.7) * n * 0.8));
              spec[i] += (synth.data[idx] / 255 - spec[i]) * 0.5;
            }
            level = (spec[0] + spec[1] + spec[2] + spec[3]) / 4;
          } else level = fake(t);
          const fm = c.focus ? c.focus.mod : null;
          world.rotation.y += ((c.inside && !fm ? c.ndc.x * 0.06 : 0) - world.rotation.y) * 0.04;
          modules.forEach((m) => {
            const isF = m === fm;
            const goal = fm && !isF ? 1 : 0;
            if (Math.abs(goal - m.dim) > 0.002) {
              m.dim += (goal - m.dim) * 0.12;
              m.basics.forEach((mt) => {
                mt.color.copy(mt.userData.base).multiplyScalar(1 - m.dim * 0.7);
                if (mt.transparent) mt.opacity = mt.userData.op * (1 - m.dim * 0.6);
              });
            }
            m.update(t, dt, isF && c.locked, level, c);
          });
        },
      };
    },
  });
}

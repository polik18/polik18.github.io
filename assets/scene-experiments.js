/* 互動實驗 — 霓虹實驗場
   霓虹網格競技場裡，一條發光的蛇跟著滑鼠游動（滑鼠離開時自己巡遊）；
   點擊地面會撒下能量粒子，蛇會去吃並變長。
   ・遊戲傳送門（Cyber Snake 3D）：鎖定時漩渦加速，蛇衝向傳送門繞圈
   ・三面全像終端機（AI 專欄文章）：蛇靠近時亮起；鎖定時面板前移放大、掃描線掃過
   文章標題與連結直接讀取頁面上的文章卡片，內容更新時不必改這支程式。 */
import { THREE, ADD, mountScene } from "./fx-scene-core.js?v=20261122e";

const C = 0xa3e635, C2 = 0x22d3ee, C3 = 0xf472b6;

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.3, "rgba(255,255,255,0.45)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function panelTexture(tag, title, i) {
  const c = document.createElement("canvas");
  c.width = 640; c.height = 400;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(4, 12, 10, 0.92)";
  g.fillRect(0, 0, 640, 400);
  // 掃描線
  g.fillStyle = "rgba(163, 230, 53, 0.05)";
  for (let y = 0; y < 400; y += 4) g.fillRect(0, y, 640, 1);
  // 標題列
  g.fillStyle = "rgba(163, 230, 53, 0.16)";
  g.fillRect(0, 0, 640, 46);
  ["#f87171", "#fbbf24", "#4ade80"].forEach((col, k) => { g.fillStyle = col; g.beginPath(); g.arc(26 + k * 22, 23, 6, 0, 7); g.fill(); });
  g.fillStyle = "#a3e635";
  g.font = '700 20px "JetBrains Mono", ui-monospace, monospace';
  g.fillText(`~/field-notes/log-0${i + 1}.md`, 104, 30);
  g.fillText(`> ${tag}`, 34, 98);
  // 標題（逐字換行，最多 3 行）
  g.fillStyle = "#ecfccb";
  g.font = '700 38px "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
  const lines = [];
  let line = "";
  for (const ch of title) {
    if (g.measureText(line + ch).width > 570) { lines.push(line); line = ch; } else line += ch;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, k) => g.fillText(k === 2 && lines.length > 3 ? l.slice(0, -1) + "…" : l, 34, 158 + k * 52));
  g.fillStyle = "#22d3ee";
  g.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
  g.fillText("READ ▸", 34, 362);
  g.fillStyle = "rgba(163, 230, 53, 0.55)";
  g.fillRect(140, 352, 18, 12);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function labelTexture(text) {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#a3e635";
  g.font = '800 40px "JetBrains Mono", ui-monospace, monospace';
  g.textAlign = "center";
  g.fillText(text, 128, 46);
  return new THREE.CanvasTexture(c);
}

export function mount(host, projects) {
  const game = projects.find((p) => p.url.endsWith("/CyberSnake/")) || { name: "Cyber Snake 3D", url: "https://polik18.github.io/CyberSnake/" };
  const articles = [...document.querySelectorAll(".article-card")]
    .filter((a) => a.querySelector("[data-stats-path]"))
    .slice(0, 3)
    .map((a) => ({
      tag: (a.querySelector("span")?.textContent || "FIELD NOTE").trim(),
      title: (a.querySelector("h3")?.textContent || "").trim(),
      url: a.querySelector("a[href]")?.href || "#",
      lead: (a.querySelector("p")?.textContent || "").trim(),
    }));

  mountScene(host, {
    color: C,
    fov: 36,
    hint: "MOVE TO STEER · CLICK THE FLOOR TO FEED",
    build(ctx) {
      const { scene, camera, time } = ctx;
      camera.position.set(0, 5.4, 9.2);
      camera.lookAt(0, 0.75, -0.5);
      const world = new THREE.Group();
      scene.add(world);
      const glowTex = glowTexture();
      const headU = { value: new THREE.Vector3(0, 0, 0) };

      // 霓虹網格地板：蛇頭附近亮起並泛出波紋
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 8.4), new THREE.ShaderMaterial({
        uniforms: { uTime: time, uHead: headU, uColor: { value: new THREE.Color(C) } },
        vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uHead; uniform vec3 uColor; varying vec3 vW;
          void main(){
            vec2 g = abs(fract(vW.xz * 1.25) - 0.5);
            float line = 1.0 - smoothstep(0.0, 0.035, min(g.x, g.y));
            float d = length(vW.xz - uHead.xz);
            float near = exp(-d * 0.9);
            float ripple = pow(0.5 + 0.5 * sin(d * 6.0 - uTime * 5.0), 10.0) * exp(-d * 0.45);
            vec2 e = abs(vW.xz) - vec2(7.6, 3.85);
            float border = exp(-abs(max(e.x, e.y)) * 14.0);
            float fade = 1.0 - smoothstep(4.0, 9.0, length(vW.xz * vec2(0.75, 1.5)));
            float a = (line * (0.07 + near * 0.55 + ripple * 0.35) + border * 0.6) * fade;
            vec3 col = mix(uColor, vec3(0.13, 0.83, 0.93), near * 0.4) * a;
            gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
          }`,
        ...ADD,
      }));
      floor.rotation.x = -Math.PI / 2;
      world.add(floor);
      const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

      const modules = [];

      /* ── 遊戲傳送門（Cyber Snake 3D） ── */
      const portal = new THREE.Group();
      portal.position.set(-4.7, 0, -1.3);
      portal.rotation.y = 0.45;
      world.add(portal);
      const pDim = { value: 0 }, pSpeed = { value: 1 };
      const ringMat = new THREE.MeshBasicMaterial({ color: C, ...ADD, opacity: 1 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 12, 72), ringMat);
      ring.position.y = 1.35;
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.015, 6, 72), new THREE.MeshBasicMaterial({ color: C2, ...ADD, opacity: 0.7 }));
      ring2.position.y = 1.35;
      const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.95, 64), new THREE.ShaderMaterial({
        uniforms: { uTime: time, uDim: pDim, uSpeed: pSpeed },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform float uDim; uniform float uSpeed; varying vec2 vUv;
          void main(){
            vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
            float s = sin(a * 5.0 + r * 12.0 - uTime * 3.0 * uSpeed) * 0.5 + 0.5;
            float s2 = sin(a * 3.0 - r * 18.0 + uTime * 2.0 * uSpeed) * 0.5 + 0.5;
            float k = (s * 0.6 + s2 * 0.4) * (1.0 - smoothstep(0.7, 1.0, r)) + exp(-r * 3.0) * 0.8;
            vec3 col = mix(vec3(0.64, 0.9, 0.21), vec3(0.13, 0.83, 0.93), s2) * k * 0.75 * mix(1.0, 0.2, uDim);
            gl_FragColor = vec4(col, max(col.r, max(col.g, col.b)));
          }`,
        ...ADD, side: THREE.DoubleSide,
      }));
      swirl.position.y = 1.35;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 0.18, 6), new THREE.MeshBasicMaterial({ color: 0x0f1a0a }));
      base.position.y = 0.09;
      const baseEdge = new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), new THREE.LineBasicMaterial({ color: C, transparent: true }));
      baseEdge.position.y = 0.09;
      const label = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ map: labelTexture("▶ PLAY"), ...ADD, opacity: 1 }));
      label.position.y = 2.65;
      portal.add(ring, ring2, swirl, base, baseEdge, label);
      const pHit = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.9, 1.0), new THREE.MeshBasicMaterial({ visible: false }));
      pHit.position.y = 1.4;
      portal.add(pHit);
      const pAnchor = new THREE.Object3D();
      pAnchor.position.y = 1.35;
      portal.add(pAnchor);
      modules.push({
        kind: "portal", hit: pHit, anchor: pAnchor, radius: 1.25, dim: 0,
        info: { id: "EXP-01 · WEBGL GAME", name: game.name, url: game.url, data: "WebGL 3D 貪食蛇 · 即時音效 · 鍵盤與觸控操作" },
        update(t, dt, focus, m) {
          pSpeed.value += ((focus ? 4 : 1) - pSpeed.value) * 0.06;
          pDim.value = m.dim;
          ring.rotation.z += dt * 0.4 * pSpeed.value;
          ring2.rotation.z -= dt * 0.25 * pSpeed.value;
          ring2.scale.setScalar(1 + Math.sin(t * 3) * 0.02 * pSpeed.value);
          const op = 1 - m.dim * 0.8;
          ringMat.opacity = op; ring2.material.opacity = 0.7 * op; label.material.opacity = op * (focus ? 0.7 + 0.3 * Math.sin(t * 10) : 1);
          baseEdge.material.opacity = op;
        },
      });

      /* ── 全像終端機面板（AI 專欄） ── */
      const slots = [[-0.6, 1.75, -2.7, 0.1], [2.65, 1.8, -2.35, -0.12], [5.55, 1.7, -1.05, -0.45]];
      articles.forEach((a, i) => {
        const [x, y, z, ry] = slots[i];
        const g = new THREE.Group();
        g.position.set(x, y, z);
        g.rotation.y = ry;
        world.add(g);
        const mat = new THREE.MeshBasicMaterial({ map: panelTexture(a.tag, a.title, i), transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.88, 1.8), mat);
        const edgeMat = new THREE.LineBasicMaterial({ color: C, ...ADD, opacity: 0.5 });
        const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(2.95, 1.87)), edgeMat);
        const scan = new THREE.Mesh(new THREE.PlaneGeometry(2.88, 0.18), new THREE.MeshBasicMaterial({ color: C, ...ADD, opacity: 0 }));
        scan.position.z = 0.01;
        // 地面投影光柱
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, y - 0.9), new THREE.MeshBasicMaterial({ color: C, ...ADD, opacity: 0.05, side: THREE.DoubleSide }));
        beam.position.y = -(y - 0.9) / 2 - 0.9;
        g.add(panel, edge, scan, beam);
        const hit = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.0, 0.3), new THREE.MeshBasicMaterial({ visible: false }));
        g.add(hit);
        const short = a.lead.length > 46 ? a.lead.slice(0, 46) + "…" : a.lead;
        modules.push({
          kind: "panel", hit, anchor: g, radius: 1.55, dim: 0, g, home: new THREE.Vector3(x, y, z), active: 0,
          info: { id: `LOG-0${i + 1} · ${a.tag}`, name: a.title, url: a.url, data: short || "AI 工具實作與方案判讀" },
          update(t, dt, focus, m, head) {
            const d = Math.hypot(head.x - x, head.z - z);
            m.active += ((d < 2.2 ? 1 : 0) - m.active) * 0.08;
            g.position.y = y + Math.sin(t * 1.1 + i * 2) * 0.06;
            g.position.z += ((focus ? z + 0.7 : z) - g.position.z) * 0.1;
            const s = focus ? 1.1 : 1;
            g.scale.lerp(new THREE.Vector3(s, s, s), 0.12);
            const op = 1 - m.dim * 0.75;
            mat.opacity = 0.92 * op;
            edgeMat.opacity = (0.35 + m.active * 0.5 + (focus ? 0.4 : 0)) * op * (0.85 + 0.15 * Math.sin(t * 8 + i));
            beam.material.opacity = (0.03 + m.active * 0.05) * op;
            scan.material.opacity = focus ? 0.35 : m.active * 0.15;
            scan.position.y = 0.8 - ((t * (focus ? 1.2 : 0.5) + i * 0.3) % 1) * 1.6;
          },
        });
      });

      /* ── 霓虹蛇 ── */
      const MAX = 80;
      let len = 34;
      const segs = Array.from({ length: MAX }, (_, i) => new THREE.Vector3(-i * 0.16, 0, 0.6));
      const body = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX);
      const col = new THREE.Color();
      for (let i = 0; i < MAX; i++) { col.setHSL(0.24 - (i / MAX) * 0.3, 0.9, 0.58 - (i / MAX) * 0.12); body.setColorAt(i, col); }
      world.add(body);
      const gGeo = new THREE.BufferGeometry();
      const gPos = new Float32Array(MAX * 3);
      gGeo.setAttribute("position", new THREE.BufferAttribute(gPos, 3));
      const glow = new THREE.Points(gGeo, new THREE.PointsMaterial({ color: C, map: glowTex, size: 1.3, ...ADD, opacity: 0.5, sizeAttenuation: true }));
      world.add(glow);
      const eyes = new THREE.Group();
      [-0.09, 0.09].forEach((zz) => {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), new THREE.MeshBasicMaterial({ color: 0x0a0f05 }));
        e.position.set(0.1, 0.12, zz);
        eyes.add(e);
      });
      world.add(eyes);

      // 能量粒子
      const foods = [];
      const foodGeo = new THREE.OctahedronGeometry(0.12, 0);
      const spawnFood = (p) => {
        for (let k = 0; k < 5; k++) {
          if (foods.length > 24) break;
          const m = new THREE.Mesh(foodGeo, new THREE.MeshBasicMaterial({ color: k % 2 ? C3 : C2, ...ADD, opacity: 1 }));
          m.position.set(
            Math.max(-7, Math.min(7, p.x + (Math.random() - 0.5) * 1.6)), 0.25,
            Math.max(-3.4, Math.min(3.4, p.z + (Math.random() - 0.5) * 1.2)));
          m.userData = { born: time.value, eaten: -1 };
          world.add(m);
          foods.push(m);
        }
      };

      let heading = 0;
      const tgt = new THREE.Vector3(), hitP = new THREE.Vector3(), ray = new THREE.Raycaster();
      const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), sv = new THREE.Vector3(), tmp = new THREE.Vector3();
      const toGround = (ndc, out) => {
        ray.setFromCamera(ndc, camera);
        if (!ray.ray.intersectPlane(groundPlane, out)) return null;
        world.worldToLocal(out);
        return out;
      };

      return {
        targets: modules.map((m) => ({ hit: m.hit, anchor: m.anchor, radius: m.radius, info: m.info, mod: m })),
        click(c) {
          if (toGround(c.ndc, hitP)) spawnFood(hitP);
        },
        update(t, dt, c) {
          const fm = c.focus ? c.focus.mod : null;
          world.rotation.y += ((c.inside && !fm ? c.ndc.x * 0.05 : 0) - world.rotation.y) * 0.03;
          const head = segs[0];

          // 決定目標：鎖定傳送門 → 繞門；有食物 → 最近的食物；滑鼠在場內 → 滑鼠；否則巡遊
          let mode = "wander";
          const live = foods.filter((f) => f.userData.eaten < 0);
          if (fm && fm.kind === "portal" && c.locked) {
            portal.getWorldPosition(tmp); world.worldToLocal(tmp);
            const a = t * 2.2;
            tgt.set(tmp.x + Math.cos(a) * 1.5, 0, tmp.z + 0.9 + Math.sin(a) * 0.9);
            mode = "portal";
          } else if (live.length) {
            let best = live[0], bd = 1e9;
            live.forEach((f) => { const d = f.position.distanceToSquared(head); if (d < bd) { bd = d; best = f; } });
            tgt.copy(best.position).setY(0);
            mode = "food";
          } else if (c.inside && toGround(c.ndc, hitP)) {
            tgt.copy(hitP);
            tgt.x = Math.max(-7, Math.min(7, tgt.x)); tgt.z = Math.max(-3.5, Math.min(3.5, tgt.z));
            mode = "mouse";
          } else {
            tgt.set(Math.sin(t * 0.35) * 5.2, 0, Math.sin(t * 0.7) * 2.2);
          }
          const dx = tgt.x - head.x, dz = tgt.z - head.z;
          const dist = Math.hypot(dx, dz);
          let diff = Math.atan2(dz, dx) - heading;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          const turn = mode === "portal" ? 5 : 3.6;
          heading += Math.max(-turn * dt, Math.min(turn * dt, diff));
          const speed = mode === "portal" ? 4.2 : mode === "food" ? 3.6 : Math.min(3.2, 0.9 + dist * 1.4);
          const wig = Math.sin(t * 9) * 0.6;
          head.x += Math.cos(heading + wig * 0.12) * speed * dt;
          head.z += Math.sin(heading + wig * 0.12) * speed * dt;
          head.x = Math.max(-7.4, Math.min(7.4, head.x)); head.z = Math.max(-3.7, Math.min(3.7, head.z));
          for (let i = 1; i < MAX; i++) {
            const a = segs[i - 1], b = segs[i];
            tmp.subVectors(b, a);
            const l = tmp.length() || 1;
            b.copy(a).addScaledVector(tmp, 0.16 / l);
          }
          for (let i = 0; i < MAX; i++) {
            const r = i < len ? (i === 0 ? 0.2 : 0.17 * (1 - (i / len) * 0.65)) : 0.0001;
            const s = segs[i];
            m4.compose(sv.set(s.x, r, s.z), q0, tmp.set(r, r, r));
            body.setMatrixAt(i, m4);
            gPos[i * 3] = s.x; gPos[i * 3 + 1] = i < len ? r : -50; gPos[i * 3 + 2] = s.z;
          }
          body.count = MAX;
          body.instanceMatrix.needsUpdate = true;
          gGeo.attributes.position.needsUpdate = true;
          eyes.position.set(head.x, 0.08, head.z);
          eyes.rotation.y = -heading;
          headU.value.copy(head);

          // 吃食物
          foods.forEach((f) => {
            const u = f.userData;
            if (u.eaten < 0) {
              f.rotation.y += dt * 3; f.rotation.x += dt * 2;
              f.position.y = 0.25 + Math.sin(t * 4 + f.id) * 0.06;
              if (Math.hypot(f.position.x - head.x, f.position.z - head.z) < 0.35) { u.eaten = t; len = Math.min(MAX, len + 2); }
            } else {
              const k = (t - u.eaten) / 0.35;
              f.scale.setScalar(1 + k * 3);
              f.material.opacity = Math.max(0, 1 - k);
            }
          });
          for (let i = foods.length - 1; i >= 0; i--) {
            const u = foods[i].userData;
            if (u.eaten >= 0 && t - u.eaten > 0.4) { world.remove(foods[i]); foods[i].material.dispose(); foods.splice(i, 1); }
          }
          if (len > 34 && !live.length) len -= dt * 0.8; // 慢慢縮回原長

          modules.forEach((m) => {
            const isF = m === fm;
            m.dim += ((fm && !isF ? 1 : 0) - m.dim) * 0.12;
            m.update(t, dt, isF && c.locked, m, head);
          });
        },
      };
    },
  });
}

/* 教學現場 — 會自己整理的智慧教室
   等角視角的低多邊形微縮教室，暖光與柔和陰影；7 個專案化為教室裡的 7 個物件：
   ・學生座位（Seat Master）：學生會兩兩換位；鎖定時整班快速洗牌後重新入座
   ・黑板課表（Polik Scheduler）：課程方塊陸續填入；鎖定時快速排課，衝突格閃紅後自動修正
   ・抽籤轉盤＋計時環（智慧課堂助手）：鎖定時轉盤飛轉後減速停下、計時環倒數
   ・投票箱＋長條圖（Polik Vote）：選票飛入投票箱、長條長高
   ・牆上作品（Class3D Gallery）：鎖定時畫框依序離牆翻轉展示，聚光燈亮起
   ・積木桌（Scratch AI Bridge）：漂浮積木拼成程式，小機器人跳起來
   ・老師的筆電＋浮空視窗（WebPad++）：程式碼逐行打出 */
import { THREE, ADD, mountScene } from "./fx-scene-core.js?v=20261123b";

const C = 0x22d3ee;
const PAL = [0xf9a8d4, 0xfcd34d, 0x86efac, 0x93c5fd, 0xfdba74, 0xc4b5fd, 0x5eead4, 0xfca5a5];

function artTexture(seed) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  g.fillStyle = ["#fef3c7", "#e0f2fe", "#fce7f3"][seed % 3];
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 7; i++) {
    g.fillStyle = "#" + PAL[(rnd() * PAL.length) | 0].toString(16).padStart(6, "0");
    g.globalAlpha = 0.85;
    if (rnd() < 0.5) { g.beginPath(); g.arc(rnd() * 128, rnd() * 128, 10 + rnd() * 30, 0, 7); g.fill(); }
    else g.fillRect(rnd() * 110, rnd() * 110, 16 + rnd() * 40, 16 + rnd() * 40);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function mount(host, projects) {
  const proj = (path) => projects.find((p) => p.url.endsWith("/" + path)) || { name: path, url: path };

  mountScene(host, {
    color: C,
    fov: 24,
    hint: "HOVER AN OBJECT IN THE CLASSROOM",
    build(ctx) {
      const { scene, camera, renderer } = ctx;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      camera.position.set(11.6, 10.4, 15.2);
      camera.lookAt(-0.2, 0.35, 0.1);

      const world = new THREE.Group();
      scene.add(world);
      scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x3b2f2a, 1.0));
      const sun = new THREE.DirectionalLight(0xfff1dc, 2.2);
      sun.position.set(5, 10, 7);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7, bottom: -7, near: 1, far: 30 });
      sun.shadow.bias = -0.0008;
      sun.shadow.radius = 4;
      world.add(sun);

      // ── 建模小工具：目前模組的材質會被收集起來，鎖定別的物件時一起調暗 ──
      let cur = null;
      const mat = (color, o = {}) => {
        const m = new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.02, ...o });
        if (cur) cur.mats.push(m);
        return m;
      };
      const mesh = (geo, color, o) => {
        const m = new THREE.Mesh(geo, mat(color, o));
        m.castShadow = m.receiveShadow = true;
        return m;
      };
      const box = (w, h, d, color, x = 0, y = 0, z = 0, o) => {
        const m = mesh(new THREE.BoxGeometry(w, h, d), color, o);
        m.position.set(x, y, z);
        return m;
      };
      const modules = [];
      const mod = (x, z, hit, radius, info) => {
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        world.add(g);
        const h = new THREE.Mesh(new THREE.BoxGeometry(...hit), new THREE.MeshBasicMaterial({ visible: false }));
        h.position.y = hit[1] / 2;
        g.add(h);
        const anchor = new THREE.Object3D();
        anchor.position.y = hit[1] * 0.45;
        g.add(anchor);
        cur = { g, hit: h, anchor, radius, info, mats: [], dim: 0, base: null, update: () => {}, lockAt: 0 };
        modules.push(cur);
        return cur;
      };

      // ── 教室本體 ──
      cur = null;
      const floor = box(12.4, 0.24, 8.6, 0xd6b48a, 0, -0.12, 0);
      const planks = new THREE.Group();
      for (let i = -6; i <= 6; i += 0.8) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.002, 8.6), new THREE.MeshBasicMaterial({ color: 0xb08d63 }));
        l.position.set(i, 0.002, 0);
        planks.add(l);
      }
      world.add(floor, planks);
      world.add(box(12.4, 3.4, 0.22, 0xeef2f7, 0, 1.58, -4.4));
      world.add(box(0.22, 3.4, 8.6, 0xe4ebf3, -6.3, 1.58, 0));
      world.add(box(12.4, 0.16, 0.26, 0x94a3b8, 0, 0.08, -4.27));
      // 窗戶光帶（左牆）
      [-2.6, 0.2, 3.0].forEach((z) => world.add(box(0.05, 1.1, 1.5, 0xbae6fd, -6.17, 2.25, z, { emissive: 0x7dd3fc, emissiveIntensity: 0.35 })));

      /* 1. 學生座位 */
      {
        const M = mod(-0.6, 1.0, [5.6, 1.4, 3.9], 2.4, { id: "OBJ-01 · SEATING", name: proj("SeatPlanner/").name, url: proj("SeatPlanner/").url, data: "座位配置 · 名單與性別規則 · 特殊座位 · 抽籤展示" });
        const seats = [];
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
          const x = -1.95 + c * 1.3, z = -1.15 + r * 1.15;
          M.g.add(box(0.9, 0.06, 0.55, 0xf1e4d0, x, 0.62, z));
          M.g.add(box(0.06, 0.6, 0.06, 0x64748b, x - 0.38, 0.3, z - 0.2), box(0.06, 0.6, 0.06, 0x64748b, x + 0.38, 0.3, z - 0.2));
          M.g.add(box(0.06, 0.6, 0.06, 0x64748b, x - 0.38, 0.3, z + 0.2), box(0.06, 0.6, 0.06, 0x64748b, x + 0.38, 0.3, z + 0.2));
          M.g.add(box(0.45, 0.05, 0.4, 0x7dd3fc, x, 0.38, z + 0.5));
          seats.push(new THREE.Vector3(x, 0.4, z + 0.5));
        }
        const kids = seats.map((p, i) => {
          const k = new THREE.Group();
          const body = mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.4, 14), PAL[i % PAL.length]);
          body.position.y = 0.2;
          const head = mesh(new THREE.SphereGeometry(0.14, 16, 16), 0xffe0bd);
          head.position.y = 0.53;
          const hair = mesh(new THREE.SphereGeometry(0.145, 16, 16, 0, Math.PI * 2, 0, Math.PI / 2.2), [0x3f2a1d, 0x111827, 0x7c4a1e][i % 3]);
          hair.position.y = 0.55;
          k.add(body, head, hair);
          k.position.copy(p);
          M.g.add(k);
          return { k, seat: i, from: p.clone(), to: p.clone(), t: 1 };
        });
        let nextSwap = 0, shuffleUntil = 0;
        const swap = (a, b, dur) => {
          const A = kids[a], B = kids[b];
          A.from.copy(A.k.position); B.from.copy(B.k.position);
          [A.seat, B.seat] = [B.seat, A.seat];
          A.to.copy(seats[A.seat]); B.to.copy(seats[B.seat]);
          A.t = B.t = 0; A.dur = B.dur = dur;
        };
        M.onLock = (c) => { shuffleUntil = c.time.value + 1.6; };
        M.update = (t, dt) => {
          const fast = t < shuffleUntil;
          if (t > nextSwap) {
            const free = kids.map((_, i) => i).filter((i) => kids[i].t >= 1);
            if (free.length >= 2) {
              const a = free.splice((Math.random() * free.length) | 0, 1)[0];
              const b = free[(Math.random() * free.length) | 0];
              swap(a, b, fast ? 0.45 : 0.9);
            }
            nextSwap = t + (fast ? 0.07 : 1.8);
          }
          kids.forEach((k) => {
            if (k.t >= 1) { k.k.position.y = k.to.y + Math.abs(Math.sin(t * 2 + k.seat)) * 0.015; return; }
            k.t = Math.min(1, k.t + dt / k.dur);
            const e = k.t < 0.5 ? 2 * k.t * k.t : 1 - Math.pow(-2 * k.t + 2, 2) / 2;
            k.k.position.lerpVectors(k.from, k.to, e);
            k.k.position.y += Math.sin(k.t * Math.PI) * 0.55;
          });
        };
      }

      /* 2. 黑板課表 */
      {
        const M = mod(-0.4, -4.15, [4.8, 3.0, 0.6], 2.3, { id: "OBJ-02 · SCHEDULING", name: proj("school-scheduler/").name, url: proj("school-scheduler/").url, data: "智慧排課 · Excel 匯入 · 資料驗證 · 衝突診斷" });
        M.g.add(box(4.5, 2.1, 0.08, 0x8b5e34, 0, 1.95, 0.02));
        M.g.add(box(4.25, 1.88, 0.06, 0x1f4d3a, 0, 1.95, 0.07, { roughness: 0.95 }));
        M.g.add(box(4.4, 0.06, 0.18, 0x8b5e34, 0, 0.9, 0.12));
        const cells = [];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) cells.push(new THREE.Vector3(-1.64 + c * 0.82, 2.6 - r * 0.42, 0.12));
        const red = new THREE.Color(0xef4444);
        const blocks = cells.map((p, i) => {
          const color = new THREE.Color(PAL[(i * 3) % PAL.length]);
          const b = box(0.7, 0.32, 0.05, color, p.x, p.y, p.z, { emissive: 0x000000 });
          b.userData = { color, home: p, k: 0, show: 0 };
          b.scale.setScalar(0.001);
          M.g.add(b);
          return b;
        });
        let filled = 0, nextFill = 0, conflictAt = -9, fast = false;
        M.onLock = (c) => { filled = 0; fast = true; conflictAt = c.time.value + 0.5; blocks.forEach((b) => (b.userData.show = 0)); };
        M.onRelease = () => { fast = false; };
        M.update = (t) => {
          if (t > nextFill) {
            if (filled < blocks.length) { blocks[filled].userData.show = 1; blocks[filled].userData.born = t; filled++; }
            else if (!fast) { blocks.forEach((b) => (b.userData.show = 0)); filled = 0; nextFill = t + 1.4; return; }
            nextFill = t + (fast ? 0.07 : 0.65);
          }
          blocks.forEach((b, i) => {
            const u = b.userData;
            u.k += (u.show - u.k) * 0.15;
            b.scale.setScalar(Math.max(0.001, u.k));
            // 衝突演出：第 8 格先撞到第 3 格的位置並閃紅，再滑回自己的格子
            const conflict = fast && i === 7 && t - conflictAt < 1.3 && t > conflictAt;
            const goal = conflict && t - conflictAt < 0.9 ? blocks[2].userData.home : u.home;
            b.position.lerp(goal, 0.18);
            b.position.z = u.home.z + (conflict ? 0.06 : 0);
            b.material.color.copy(conflict && t - conflictAt < 0.9 ? red : u.color).multiplyScalar(1 - M.dim * 0.45);
            b.material.emissive.setHex(conflict ? 0x7f1d1d : 0x000000);
          });
        };
        M.skipDim = blocks.map((b) => b.material);
      }

      /* 3. 抽籤轉盤＋計時環 */
      {
        const M = mod(4.7, -2.2, [1.9, 2.8, 1.2], 1.15, { id: "OBJ-03 · CLASSROOM", name: proj("class/").name, url: proj("class/").url, data: "抽籤 · 分組 · 計時器 · 課堂互動" });
        M.g.add(box(0.08, 1.4, 0.08, 0x475569, 0, 0.7, 0));
        M.g.add(box(0.7, 0.06, 0.5, 0x475569, 0, 0.03, 0));
        const wheel = new THREE.Group();
        wheel.position.set(0, 1.85, 0.1);
        for (let i = 0; i < 8; i++) {
          const w = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 10, 1, false, (i / 8) * Math.PI * 2, Math.PI / 4), PAL[i]);
          w.rotation.x = Math.PI / 2;
          wheel.add(w);
        }
        const hub = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16), 0xffffff);
        hub.rotation.x = Math.PI / 2;
        wheel.add(hub);
        M.g.add(wheel);
        const ptr = mesh(new THREE.ConeGeometry(0.09, 0.22, 3), 0xef4444);
        ptr.rotation.z = Math.PI;
        ptr.position.set(0, 2.55, 0.15);
        M.g.add(ptr);
        // 計時環：24 格依序熄滅
        const ticks = [];
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          const tk = box(0.06, 0.14, 0.04, 0x22d3ee, 0.82 + Math.cos(a) * 0.32, 0.95 + Math.sin(a) * 0.32, 0.25, { emissive: 0x22d3ee, emissiveIntensity: 0.6 });
          tk.rotation.z = a + Math.PI / 2;
          M.g.add(tk);
          ticks.push(tk);
        }
        M.skipDim = ticks.map((k) => k.material);
        let vel = 0.4, lockAt = -9;
        M.onLock = (c) => { vel = 16; lockAt = c.time.value; };
        M.update = (t, dt, focus) => {
          vel += ((focus ? 0 : 0.4) - vel) * (focus ? 0.018 : 0.03);
          wheel.rotation.z -= vel * dt;
          const left = focus ? Math.max(0, 1 - (t - lockAt) / 4) : 0.5 + 0.5 * Math.sin(t * 0.4);
          ticks.forEach((tk, i) => {
            const on = i / 24 < left;
            tk.material.emissiveIntensity = on ? 0.9 * (1 - M.dim * 0.8) : 0.02;
            tk.material.color.setHex(on ? 0x22d3ee : 0x334155);
          });
        };
      }

      /* 4. 投票箱＋長條圖 */
      {
        const M = mod(4.5, 2.3, [2.4, 2.4, 1.8], 1.25, { id: "OBJ-04 · VOTE", name: proj("vote-platform/").name, url: proj("vote-platform/").url, data: "班級與校務共識投票 · 即時統計" });
        M.g.add(box(1.2, 0.7, 0.9, 0xcbd5e1, -0.4, 0.35, 0));
        M.g.add(box(0.8, 0.6, 0.6, 0xf8fafc, -0.4, 1.0, 0));
        M.g.add(box(0.82, 0.04, 0.62, 0x2563eb, -0.4, 1.31, 0));
        M.g.add(box(0.4, 0.02, 0.06, 0x0f172a, -0.4, 1.335, 0));
        const bars = [0x60a5fa, 0xf472b6, 0x34d399].map((c, i) => {
          const b = box(0.22, 1, 0.22, c, 0.45 + i * 0.3, 0.5, 0.1);
          b.userData = { h: 0.2, goal: [0.9, 0.55, 1.25][i] };
          M.g.add(b);
          return b;
        });
        const ballots = Array.from({ length: 6 }, (_, i) => {
          const b = box(0.28, 0.02, 0.2, 0xffffff, -0.4, 3, 0);
          b.userData = { t: 1 + i, x: (Math.random() - 0.5) * 1.2 };
          M.g.add(b);
          return b;
        });
        M.update = (t, dt, focus) => {
          ballots.forEach((b, i) => {
            const u = b.userData;
            u.t += dt * (focus ? 1.6 : 0.45);
            const k = u.t % 1, cycle = Math.floor(u.t / 1) % (focus ? 1 : 3);
            const vis = cycle === 0;
            b.visible = vis;
            b.position.set(-0.4 + u.x * (1 - k), 2.6 - k * 1.25, Math.sin(i) * 0.1 * (1 - k));
            b.rotation.set(k * 1.2, 0, (1 - k) * 0.8);
          });
          bars.forEach((b, i) => {
            const goal = focus ? b.userData.goal : 0.25 + 0.1 * Math.sin(t + i);
            b.userData.h += (goal - b.userData.h) * 0.06;
            b.scale.y = b.userData.h;
            b.position.y = b.userData.h / 2;
          });
        };
      }

      /* 5. 牆上作品（左牆） */
      {
        const M = mod(-6.05, -0.8, [0.6, 2.4, 4.6], 1.6, { id: "OBJ-05 · GALLERY", name: proj("class3d-gallery/").name, url: proj("class3d-gallery/").url, data: "學生作品 3D 展覽 · 線上策展" });
        const frames = [-1.5, 0, 1.5].map((z, i) => {
          const f = new THREE.Group();
          f.position.set(0.12, 1.95, z);
          f.add(box(0.08, 0.95, 1.15, 0x7c5a3a));
          const art = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.8), mat(0xffffff, { map: artTexture(i + 3), roughness: 0.9 }));
          art.rotation.y = Math.PI / 2;
          art.position.x = 0.05;
          art.receiveShadow = true;
          f.add(art);
          M.g.add(f);
          return f;
        });
        const spots = frames.map((f) => {
          const s = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff7d6, ...ADD, opacity: 0, side: THREE.DoubleSide }));
          s.position.set(0.7, 2.6, f.position.z);
          s.rotation.z = Math.PI / 2 + 0.6;
          M.g.add(s);
          return s;
        });
        let lockAt = -9;
        M.onLock = (c) => { lockAt = c.time.value; };
        M.update = (t, dt, focus) => {
          frames.forEach((f, i) => {
            const k = focus ? Math.min(1, Math.max(0, (t - lockAt - i * 0.25) / 0.9)) : 0;
            const e = 1 - Math.pow(1 - k, 3);
            f.position.x += ((focus ? 0.55 : 0.12) - f.position.x) * 0.1;
            f.rotation.y = focus ? e * Math.PI * 2 : Math.sin(t * 0.8 + i) * 0.03;
            spots[i].material.opacity += ((focus ? 0.16 : 0) - spots[i].material.opacity) * 0.1;
          });
        };
      }

      /* 6. 積木桌（Scratch AI Bridge） */
      {
        const M = mod(-4.3, 2.6, [2.2, 2.6, 2.0], 1.25, { id: "OBJ-06 · CREATIVE CODE", name: proj("scratch-editor-ai-bridge/").name, url: proj("scratch-editor-ai-bridge/").url, data: "AI 協作製作 Scratch 遊戲與動畫 · 匯出 .sb3" });
        M.g.add(mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 28), 0xf1e4d0).translateY(0.7));
        M.g.add(box(0.1, 0.7, 0.1, 0x64748b, 0, 0.35, 0));
        const colors = [0xffbf00, 0x4c97ff, 0x9966ff, 0xff8c1a, 0x59c059];
        const blocks = colors.map((c, i) => {
          const b = new THREE.Group();
          b.add(box(0.62, 0.17, 0.26, c));
          b.add(box(0.14, 0.05, 0.12, c, -0.15, 0.1, 0));
          b.userData = {
            loose: new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.35 + Math.random() * 0.9, (Math.random() - 0.5) * 1.0),
            stack: new THREE.Vector3(-0.15, 2.05 - i * 0.18, 0),
            rot: Math.random() * 6, k: 0,
          };
          b.position.copy(b.userData.loose);
          M.g.add(b);
          return b;
        });
        // 小機器人
        const bot = new THREE.Group();
        bot.add(box(0.3, 0.26, 0.24, 0x67e8f9, 0, 0.13, 0));
        bot.add(box(0.06, 0.04, 0.02, 0x0f172a, -0.07, 0.17, 0.125), box(0.06, 0.04, 0.02, 0x0f172a, 0.07, 0.17, 0.125));
        bot.add(box(0.02, 0.12, 0.02, 0x94a3b8, 0, 0.32, 0));
        bot.add(mesh(new THREE.SphereGeometry(0.04, 10, 10), 0xf472b6).translateY(0.4));
        bot.position.set(0.45, 0.74, 0.25);
        M.g.add(bot);
        let lockAt = -9;
        M.onLock = (c) => { lockAt = c.time.value; };
        M.update = (t, dt, focus) => {
          blocks.forEach((b, i) => {
            const u = b.userData;
            const go = focus && t - lockAt > i * 0.12;
            u.k += ((go ? 1 : 0) - u.k) * 0.12;
            b.position.lerpVectors(u.loose, u.stack, u.k);
            b.position.y += Math.sin(t * 1.4 + i) * 0.06 * (1 - u.k);
            b.rotation.set(Math.sin(t + u.rot) * 0.5 * (1 - u.k), (t * 0.5 + u.rot) * (1 - u.k), 0);
          });
          const jump = focus && t - lockAt > 0.9 ? Math.abs(Math.sin((t - lockAt) * 6)) * 0.3 : 0;
          bot.position.y = 0.74 + jump;
          bot.rotation.y = focus ? (t - lockAt) * 4 : Math.sin(t * 0.7) * 0.5;
        };
      }

      /* 7. 老師的筆電＋浮空程式視窗（WebPad++） */
      {
        const M = mod(2.3, -2.4, [2.6, 3.2, 1.6], 1.35, { id: "OBJ-07 · WORKBENCH", name: proj("Webcoding/").name, url: proj("Webcoding/").url, data: "程式編輯 · OCR · QR · SEO · 文件工作台" });
        M.g.add(box(2.0, 0.08, 0.95, 0x8b5e34, 0, 0.82, 0));
        M.g.add(box(1.9, 0.75, 0.08, 0x6b4527, 0, 0.4, 0.4));
        M.g.add(box(0.08, 0.78, 0.85, 0x6b4527, -0.93, 0.4, 0), box(0.08, 0.78, 0.85, 0x6b4527, 0.93, 0.4, 0));
        M.g.add(box(0.7, 0.03, 0.45, 0x94a3b8, 0.2, 0.88, 0.05));
        const scr = box(0.7, 0.45, 0.03, 0x0f172a, 0.2, 1.1, -0.18, { emissive: 0x0e7490, emissiveIntensity: 0.6 });
        scr.rotation.x = -0.25;
        M.g.add(scr);
        // 浮空視窗
        const win = new THREE.Group();
        win.position.set(0.1, 2.25, -0.1);
        const panelMat = new THREE.MeshBasicMaterial({ color: 0x0b1324, transparent: true, opacity: 0.88 });
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.05), panelMat);
        win.add(panel);
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.14), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
        bar.position.set(0, 0.455, 0.002);
        win.add(bar);
        const frame = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.7, 1.05)), new THREE.LineBasicMaterial({ color: 0x67e8f9 }));
        win.add(frame);
        const lineCols = [0xf472b6, 0x93c5fd, 0xfcd34d, 0x86efac, 0x93c5fd, 0xc4b5fd, 0xfca5a5, 0x86efac];
        const lines = lineCols.map((c, i) => {
          const w = 0.5 + ((i * 37) % 7) / 10;
          const l = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.055), new THREE.MeshBasicMaterial({ color: c }));
          l.userData = { w, indent: (i % 3) * 0.12 };
          l.position.set(-0.72 + l.userData.indent, 0.3 - i * 0.1, 0.003);
          win.add(l);
          return l;
        });
        const caret = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.08), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        caret.position.z = 0.004;
        win.add(caret);
        M.g.add(win);
        M.winMats = [panelMat, bar.material, frame.material, caret.material, ...lines.map((l) => l.material)];
        let prog = 0;
        M.onLock = () => { prog = 0; };
        M.update = (t, dt, focus) => {
          win.lookAt(camera.position);
          win.position.y = 2.25 + Math.sin(t * 1.2) * 0.05;
          prog += dt * (focus ? 3.2 : 0.7);
          if (prog > lines.length + 2) prog = 0;
          let cx = -0.72, cy = 0.3;
          lines.forEach((l, i) => {
            const k = Math.max(0, Math.min(1, prog - i));
            const w = Math.max(0.001, l.userData.w * k);
            l.scale.x = w;
            l.position.x = -0.72 + l.userData.indent + w / 2;
            if (k > 0 && k < 1) { cx = -0.72 + l.userData.indent + w + 0.03; cy = l.position.y; }
          });
          caret.position.set(cx, cy, 0.004);
          caret.visible = Math.sin(t * 10) > 0;
          const op = 1 - M.dim * 0.75;
          panelMat.opacity = 0.88 * op;
          M.winMats.slice(1).forEach((m) => { m.transparent = true; m.opacity = op; });
        };
      }

      // 地面鎖定光圈
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: C, ...ADD, opacity: 0, side: THREE.DoubleSide }));
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.02;
      world.add(halo);

      modules.forEach((m) => {
        m.base = m.mats.map((x) => x.color.clone());
        m.skip = new Set(m.skipDim || []);
      });
      const gray = new THREE.Color(0x64748b);

      return {
        targets: modules.map((m) => ({ hit: m.hit, anchor: m.anchor, radius: m.radius, info: m.info, mod: m, onLock: (c) => m.onLock?.(c), onRelease: (c) => m.onRelease?.(c) })),
        update(t, dt, c) {
          const fm = c.focus ? c.focus.mod : null;
          const tx = c.inside && !fm ? c.ndc.x * 0.08 : 0;
          world.rotation.y += (tx + Math.sin(t * 0.12) * 0.03 - world.rotation.y) * 0.04;
          modules.forEach((m) => {
            const isF = m === fm;
            const goal = fm && !isF ? 1 : 0;
            if (Math.abs(goal - m.dim) > 0.002) {
              m.dim += (goal - m.dim) * 0.12;
              m.mats.forEach((x, i) => {
                if (m.skip.has(x)) return;
                x.color.copy(m.base[i]).lerp(gray, m.dim * 0.55).multiplyScalar(1 - m.dim * 0.45);
              });
            }
            m.update(t, dt, isF && c.locked);
          });
          if (fm) {
            fm.g.getWorldPosition(halo.position);
            halo.position.y = 0.02;
            const s = fm.radius * 1.05;
            halo.scale.set(s, s, s);
          }
          halo.material.opacity += ((fm && c.locked ? 0.55 + 0.25 * Math.sin(t * 4) : 0) - halo.material.opacity) * 0.15;
        },
      };
    },
  });
}

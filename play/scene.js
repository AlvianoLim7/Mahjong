// The 3D table. It only draws what view() from engine.js says this player may see.
import * as T from './three.js?v=myamaxar';
import { face } from '../js/tiles.js?v=myamaxar';
import { ALL_TILES } from '../js/scoring.js?v=myamaxar';

const W = 1, H = 1.36, D = .8, COLS = 8, ROWS = 6, CW = 192, CH = 256, MAX = 220;
const IVORY = '#fffaf0', JADE = '#1d7a74';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// All tile faces in one picture. Letters are drawn separately, because fonts don't load inside SVG pictures.
async function atlas() {
  await Promise.all([document.fonts.load('40px TileInk', '東中發萬一梅春'), document.fonts.load('800 20px SofiaX', '123')]).catch(() => {});
  const c = canvas(COLS * CW, ROWS * CH), g = c.getContext('2d');
  g.fillStyle = IVORY; g.fillRect(0, 0, c.width, c.height);
  await Promise.all(ALL_TILES.map(async (t, n) => {
    const doc = new DOMParser().parseFromString(face(t, false).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="320"'), 'image/svg+xml');
    const words = [...doc.querySelectorAll('text')].map(e => { e.remove(); return e; });
    const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(doc));
    await img.decode();
    const x = (n % COLS) * CW, y = Math.floor(n / COLS) * CH, k = CW * .9 / 60;
    const paint = (dx, dy, soft) => {
      g.save(); g.translate(x + CW * .05 + dx, y + CH * .05 + dy); g.globalAlpha = soft ? .35 : 1;
      g.drawImage(img, 0, 0, 60 * k, 80 * k);
      for (const e of words) {
        const zh = e.getAttribute('class') === 'ink', at = a => +e.getAttribute(a);
        g.font = `${zh ? '' : '800 '}${at('font-size') * k}px ${zh ? 'TileInk, serif' : 'SofiaX, sans-serif'}`;
        g.textAlign = e.getAttribute('text-anchor') === 'middle' ? 'center' : 'left'; g.fillStyle = e.getAttribute('fill');
        g.fillText(e.textContent, at('x') * k, at('y') * k);
      }
      g.restore();
    };
    paint(1.5, 2, true); paint(0, 0, false); // a soft offset copy looks carved
  }));
  return c;
}
function speckle(base, spread, streaks) {
  const c = canvas(256, 256), g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const d = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - .5) * spread; for (let k = 0; k < 3; k++) d.data[i + k] += n; }
  g.putImageData(d, 0, 0);
  if (streaks) for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${Math.random() < .5 ? '20,8,2' : '190,120,70'},${.05 + Math.random() * .13})`; g.lineWidth = 1 + Math.random() * 3; const y = Math.random() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 6, 170, y - 6, 256, y); g.stroke(); }
  return c;
}
const texture = (c, repeat) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat, repeat); } return t; };

const Y = new T.Vector3(0, 1, 0), X = new T.Vector3(1, 0, 0);
const seatQ = [0, 1, 2, 3].map(k => new T.Quaternion().setFromAxisAngle(Y, k * Math.PI / 2));
const UP = new T.Quaternion().setFromAxisAngle(X, -Math.PI / 2), DOWN = new T.Quaternion().setFromAxisAngle(X, Math.PI / 2), STAND = new T.Quaternion();
const place = (k, x, y, z, pose, s) => ({ p: new T.Vector3(x, y, z).applyQuaternion(seatQ[k]), q: seatQ[k].clone().multiply(pose), s });

// Where every tile lies. k: 0 = me, 1 = right, 2 = across, 3 = left.
function layout(v, whole = false) {
  const out = [], rel = p => (p - v.seat + 4) % 4, over = v.phase === 'over';
  const add = (key, t, pose, extra) => out.push({ key, t, ...pose, ...extra });
  const total = v.rules.flowers ? 144 : 136, perSide = total / 4, S = .72;
  const sum = v.dice ? v.dice.reduce((a, b) => a + b) : 0, start = (perSide * (4 - rel(v.dealer) + (sum ? (sum - 1) % 4 : 0)) + sum * 2) % total; // the dice decide where the wall opens
  for (let i = whole ? 0 : total - v.wall; i < total; i++) {
    const j = (i + start) % total, k = 3 - Math.floor(j / perSide), n = j % perSide, st = Math.floor(n / 2);
    add('w' + i, null, place(k, (st - (perSide / 2 - 1) / 2) * W * S * 1.01, D * S * (n % 2 ? .5 : 1.5), 10.65, DOWN, S));
  }
  const seen = [0, 0, 0, 0], SD = 1.4;
  v.discards.forEach((d, i) => {
    const k = rel(d.p), n = seen[k]++, row = Math.min(2, Math.floor(n / 6)), col = n - row * 6, last = i === v.discards.length - 1;
    add(`d${d.p}-${n}`, d.t, place(k, (col - 2.5) * W * SD * 1.03, D * SD / 2, 5.32 + row * H * SD * 1.03, UP, SD), { tint: last ? [1.12, .86, .3] : null, from: k, isNew: last, last });
  });
  v.players.forEach((p, i) => {
    const k = rel(i), me = k === 0, s = me ? 1.1 : .86, z = me ? 11.95 : 12.1;
    const width = p.melds.reduce((n, m) => n + (m.type === 'kong' ? 4.25 : 3.25), 0);
    if (!me) {
      const n = p.count, tiles = over ? p.hand : Array(n).fill(null), x0 = -(n + (width ? width + .4 : 0)) / 2;
      tiles.forEach((t, j) => add(`h${i}-${j}`, t, over ? place(k, (x0 + j + .5) * s, D * s / 2, z - .1, UP, s) : place(k, (x0 + j + .5) * s * 1.01, H * s / 2, z, STAND, s)));
      let x = x0 + n + .4;
      p.melds.forEach((m, a) => { x = meld(m, i, a, x, k, z - .1, s); });
    } else { let x = 11.4 / s - width; p.melds.forEach((m, a) => { x = meld(m, i, a, x, 0, z, s); }); }
    const fs = me ? .95 : .72;
    p.flowers.forEach((t, j) => add(`f${i}-${j}`, t, place(k, me ? -11.2 + (j + .5) * fs * 1.04 : 7.3 + (j + .5) * fs * 1.04, D * fs / 2, 12, UP, fs), { from: k }));
  });
  function meld(m, i, a, x, k, zz, s) {
    const n = m.type === 'kong' ? 4 : 3;
    for (let j = 0; j < n; j++) {
      const hide = m.hidden && (!m.tiles.length || j === 0 || j === 3);
      add(`m${i}-${a}-${j}`, hide ? null : m.tiles[j], place(k, (x + j + .5) * s, D * s / 2, zz, hide ? DOWN : UP, s), { from: k });
    }
    return x + n + .25;
  }
  return out;
}

export async function createScene(host) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  // Two looks. 'Smooth' has cheaper light and redraws shadows only when tiles come to rest. Sharpness never changes in the middle of a move.
  let detail = false, sharp = 1.5, shadows = true; renderer.setPixelRatio(sharp); renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1; host.append(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 1, 200);
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
  scene.add(new T.HemisphereLight('#fff4e0', '#1d3a31', .55));
  const lamp = new T.DirectionalLight('#ffeed2', 2.3); lamp.position.set(-9, 24, 7); lamp.castShadow = true; const phone = matchMedia('(pointer: coarse)').matches; lamp.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(lamp.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 50 }); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .03; lamp.shadow.radius = 5; scene.add(lamp);

  const felt = new T.Mesh(new T.PlaneGeometry(27, 27), new T.MeshLambertMaterial({ map: texture(speckle('#0f5c49', 20), 7) }));
  felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true; scene.add(felt);
  const rounded = (P, h, r) => { const s = new P(); s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r); s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h); s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h); return s; };
  const frame = rounded(T.Shape, 14.3, 1.8); frame.holes.push(rounded(T.Path, 13, .9));
  const wood = texture(speckle('#5b2f18', 14, true), .12);
  const rim = new T.Mesh(new T.ExtrudeGeometry(frame, { depth: .7, bevelEnabled: true, bevelSize: .22, bevelThickness: .22, bevelSegments: 4, curveSegments: 10 }), new T.MeshStandardMaterial({ map: wood, roughness: .36 }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = -.35; rim.castShadow = rim.receiveShadow = true; scene.add(rim);

  // Centre console with scores, round and tiles left.
  const phoneQ = matchMedia('(pointer: coarse)').matches ? 512 : 768, cc = canvas(phoneQ, phoneQ), cg = cc.getContext('2d'), ct = texture(cc); ct.anisotropy = 4;
  const base = new T.Mesh(new T.RoundedBoxGeometry(8.3, .5, 8.3, 4, .2), new T.MeshStandardMaterial({ color: '#1a2024', roughness: .3, metalness: .4 }));
  base.position.y = .1; base.castShadow = base.receiveShadow = true; scene.add(base);
  const top = new T.Mesh(new T.PlaneGeometry(7.8, 7.8), new T.MeshStandardMaterial({ map: ct, emissiveMap: ct, emissive: '#ffffff', emissiveIntensity: .55, roughness: .4 }));
  top.rotation.x = -Math.PI / 2; top.position.y = .362; top.receiveShadow = true; scene.add(top);

  const map = texture(await atlas()); map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const geo = new T.RoundedBoxGeometry(W, H, D, 2, .1);
  const cell = new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2), tint = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  geo.setAttribute('aCell', cell); geo.setAttribute('aTint', tint);
  const jade = { value: new T.Color(JADE) }; // the colour of the backs, changed every round
  const mat = new T.MeshStandardMaterial({ roughness: .3 }), plain = new T.MeshLambertMaterial();
  plain.onBeforeCompile = mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uMap: { value: map }, uIvory: { value: new T.Color(IVORY) }, uJade: jade });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell; attribute vec3 aTint; varying vec2 vCell; varying vec3 vTint; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = aCell; vTint = aTint; vLocal = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMap; uniform vec3 uIvory; uniform vec3 uJade; varying vec2 vCell; varying vec3 vTint; varying vec3 vLocal;')
      .replace('#include <color_fragment>', `
        vec2 at = clamp(vLocal.xy / vec2(${W.toFixed(2)}, ${H.toFixed(2)}) + .5, .02, .98);
        vec3 print = texture2D(uMap, vec2((vCell.x + at.x) / ${COLS}.0, 1.0 - (vCell.y + 1.0 - at.y) / ${ROWS}.0)).rgb;
        vec3 body = vLocal.z < -.1 ? uJade : uIvory;
        diffuseColor.rgb = (vCell.x >= 0.0 && vLocal.z > ${(D / 2 - .02).toFixed(3)} ? print : body) * vTint;`);
  };
  const mesh = new T.InstancedMesh(geo, plain, MAX); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);

  // A gold arrow over the latest discard.
  const arrow = new T.Mesh(new T.ConeGeometry(.42, .85, 20), new T.MeshStandardMaterial({ color: '#ffb81f', emissive: '#c97a00', emissiveIntensity: .7, roughness: .35, metalness: .3 })); arrow.rotation.x = Math.PI; arrow.castShadow = true; arrow.visible = false; scene.add(arrow);

  // The same objects with cheaper light, for the smooth look
  const cheap = [[rim, new T.MeshLambertMaterial({ map: wood })], [base, new T.MeshLambertMaterial({ color: '#1a2024' })], [top, new T.MeshBasicMaterial({ map: ct })]].map(([o, m]) => ({ o, rich: o.material, plain: m }));
  let tiles = new Map(), frameId = 0, zoom = false, view = null, size = [0, 0, 0], cam = null;
  const m4 = new T.Matrix4(), sc = new T.Vector3(), pv = new T.Vector3(), qv = new T.Quaternion(), lessMotion = matchMedia('(prefers-reduced-motion: reduce)'); let calm = false; const slow = { get matches() { return calm || lessMotion.matches; } };
  const ease = x => 1 - (1 - x) ** 3;

  // Dice, rolled on the glass in the middle.
  const pips = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]], 6: [[.28, .22], [.72, .22], [.28, .5], [.72, .5], [.28, .78], [.72, .78]] };
  const side = n => { const c = canvas(128, 128), g = c.getContext('2d'); g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 128, 128); g.fillStyle = n === 1 || n === 4 ? '#c5231d' : '#1b2430'; for (const [x, y] of pips[n]) { g.beginPath(); g.arc(x * 128, y * 128, n === 1 ? 23 : 13, 0, 7); g.fill(); } return new T.MeshStandardMaterial({ map: texture(c), roughness: .25 }); };
  const order = [3, 4, 1, 6, 2, 5], turnUp = { 3: [0, 0, 1], 4: [0, 0, -1], 1: [0, 0, 0], 6: [2, 0, 0], 2: [-1, 0, 0], 5: [1, 0, 0] }; // which way to turn so a number faces up
  let dice = null, diceAge = 0;
  function makeDice() { const g = new T.RoundedBoxGeometry(1.25, 1.25, 1.25, 2, .17), m = order.map(side); dice = [0, 1, 2].map(() => { const d = new T.Mesh(g, m); d.castShadow = true; d.visible = false; scene.add(d); return d; }); }
  function rollDice(nums) {
    if (!dice) makeDice(); diceAge = 0;
    dice.forEach((d, i) => { const up = turnUp[nums[i]], a = i * 2.1 + .5; d.visible = true; d.scale.setScalar(1); d.to = new T.Vector3(Math.cos(a) * 1.7, .99, Math.sin(a) * 1.5); d.from = new T.Vector3(7 + i, 6.5, 8 - i * 1.5);
      const spin = new T.Quaternion().setFromAxisAngle(Y, .4 + i * 1.3); d.end = spin.multiply(new T.Quaternion().setFromEuler(new T.Euler(up[0] * Math.PI / 2, 0, up[2] * Math.PI / 2))); d.axis = new T.Vector3(.7, .2 + i * .2, -1).normalize(); });
  }
  const ROLL = 1150, hop = k => { let y = 0, a = 0; for (const [len, h] of [[.36, 0], [.27, 2.1], [.2, .9], [.17, .3]]) { if (k < a + len) { const x = (k - a) / len; y = h ? 4 * h * x * (1 - x) : (1 - x * x) * 5.5; return y; } a += len; } return 0; };

  // Animation runs on its own clock. A slow frame pauses it for a moment instead of making it jump.
  let lastFrame = 0, frames = 0, spent = 0, heavy = 0, cues = [], openAge = 0;
  const smooth = x => (x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
  function draw(now) {
    frameId = 0; const gap = lastFrame ? now - lastFrame : 16, dt = Math.min(gap, 50); let busy = false, moved = false, i = 0;
    for (const o of tiles.values()) {
      let k = 1; if (o.moving) { o.age += dt; k = Math.min(1, Math.max(0, o.age / o.ms)); if (k < 1) busy = moved = true; else { o.moving = false; shadows = true; } }
      const e = o.lift ? smooth(k) : ease(k), n = o.t && !(o.hide && k < 1) ? ALL_TILES.indexOf(o.t) : -1;
      if (o.gone && !o.moving) { tiles.delete(o.key); continue; }
      if (k >= 1) { pv.copy(o.b.p); qv.copy(o.b.q); sc.setScalar(o.b.s); } else { pv.lerpVectors(o.a.p, o.b.p, e); if (o.lift && k > 0) pv.y += Math.sin(Math.PI * e) * o.lift; qv.slerpQuaternions(o.a.q, o.b.q, e); sc.setScalar(o.a.s + (o.b.s - o.a.s) * e); }
      mesh.setMatrixAt(i, m4.compose(pv, qv, sc)); cell.setXY(i, n < 0 ? -1 : n % COLS, n < 0 ? 0 : Math.floor(n / COLS)); tint.setXYZ(i, ...(o.tint || [1, 1, 1])); i++;
    }
    if (cues.length) { busy = true; openAge += dt; while (cues.length && openAge >= cues[0][0]) { shadows = true; cue?.(cues.shift()[1]); } }
    mesh.count = i; mesh.instanceMatrix.needsUpdate = cell.needsUpdate = tint.needsUpdate = true;
    if (dice?.[0].visible) {
      diceAge += dt; busy = moved = true;
      dice.forEach((d, j) => { const k = Math.min(1, Math.max(0, (diceAge - j * 60) / ROLL)), e = 1 - (1 - k) ** 2; d.position.lerpVectors(d.from, d.to, e); d.position.y = d.to.y + hop(k); qv.setFromAxisAngle(d.axis, (1 - e) * 17); d.quaternion.copy(qv).multiply(d.end); const out = Math.max(0, (diceAge - 3000) / 350); d.scale.setScalar(Math.max(.001, 1 - out)); if (out >= 1) d.visible = false; });
    }
    if (cam?.t0 != null) { cam.t0 += dt; const k = Math.min(1, cam.t0 / 420), e = smooth(k); camera.position.lerpVectors(cam.a, cam.b, e); pv.lerpVectors(cam.la, cam.lb, e); camera.lookAt(pv); if (k < 1) busy = true; else cam.t0 = null; }
    renderer.shadowMap.needsUpdate = shadows || (detail && moved); shadows = false; renderer.render(scene, camera);
    if (busy) { if (lastFrame && gap < 250) { frames++; spent += gap; } lastFrame = now; wake(); }
    else { lastFrame = 0; if (frames > 40) { judge(spent / frames); frames = spent = 0; } }
  }
  // Checks the speed only while nothing moves. 30 frames a second is normal for a tablet in low power mode, so it needs to be clearly worse than that.
  function judge(ms) {
    if (ms < 42) { heavy = 0; return; } if (++heavy < 2) return; heavy = 0;
    if (detail) setDetail(false); else if (sharp > 1) { sharp = 1; renderer.setPixelRatio(1); renderer.setSize(size[0], size[1]); wake(); }
  }
  function setDetail(on) {
    detail = on; mesh.material = on ? mat : plain; for (const c of cheap) c.o.material = on ? c.rich : c.plain; const s = Math.min(devicePixelRatio || 1, on ? 2 : 1.5);
    if (s !== sharp) { sharp = s; renderer.setPixelRatio(s); if (size[0]) renderer.setSize(size[0], size[1]); } shadows = true; wake();
  }
  const wake = () => { frameId ||= requestAnimationFrame(draw); };

  // Move the camera back until everything that matters fits.
  function fit(animate) {
    const [w, h, topPad] = size; if (!w || !h) return;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const tall = w / h < 1.15, pitch = (tall ? 63 : 50) * Math.PI / 180, r = zoom ? 9.9 : tall ? 11.6 : 14.2, far = zoom ? 9.9 : 13.2, near = zoom ? 9.9 : 13;
    const pts = [[-r, near], [r, near], [-r * (tall ? 1 : .97), -far], [r * (tall ? 1 : .97), -far], [zoom ? 0 : -12.8, zoom ? 0 : 5], [zoom ? 0 : 12.8, zoom ? 0 : 5]].map(([x, z]) => new T.Vector3(x, z < 0 ? .9 : 0, z));
    const hi = 1 - 2 * topPad / h, lo = -.985, test = new T.PerspectiveCamera(28, w / h, 1, 200), look = new T.Vector3();
    let near0 = 15, far0 = 140;
    for (let i = 0; i < 26; i++) {
      const dist = (near0 + far0) / 2; let ys;
      for (let j = 0; j < 7; j++) {
        test.position.set(0, Math.sin(pitch) * dist, look.z + Math.cos(pitch) * dist); test.lookAt(look); test.updateMatrixWorld(); test.updateProjectionMatrix();
        ys = pts.map(p => p.clone().project(test)); const mid = (Math.max(...ys.map(p => p.y)) + Math.min(...ys.map(p => p.y))) / 2;
        look.z -= (mid - (hi + lo) / 2) * dist * Math.tan(14 * Math.PI / 180) / Math.sin(pitch) * .95;
      }
      const ok = ys.every(p => Math.abs(p.x) <= .995) && Math.max(...ys.map(p => p.y)) - Math.min(...ys.map(p => p.y)) <= hi - lo;
      if (ok) far0 = dist; else near0 = dist;
    }
    const b = test.position.clone(), lb = look.clone();
    if (animate && cam && !slow.matches) cam = { a: camera.position.clone(), b, la: cam.lb, lb, t0: 0 };
    else { cam = { b, lb }; camera.position.copy(b); camera.lookAt(lb); }
    wake();
  }

  function consoleFace(v) {
    const g = cg, S = 768, q = phoneQ / S; g.setTransform(q, 0, 0, q, 0, 0);
    g.fillStyle = '#11181b'; g.fillRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < 4; k++) {
      const i = (v.seat + k) % 4, on = v.phase === 'discard' && v.turn === i;
      g.setTransform(q, 0, 0, q, S / 2 * q, S / 2 * q); g.rotate(-k * Math.PI / 2);
      g.beginPath(); g.moveTo(-S / 2 + 26, S / 2 - 12); g.lineTo(S / 2 - 26, S / 2 - 12); g.lineTo(S / 2 - 178, S / 2 - 164); g.lineTo(-S / 2 + 178, S / 2 - 164); g.closePath();
      g.fillStyle = on ? '#e8a713' : '#22302f'; g.fill();
      g.fillStyle = on ? '#241700' : i === v.dealer ? '#ffcb3d' : '#bcd8cf'; g.font = '86px TileInk, serif'; g.fillText('東南西北'[(i - v.dealer + 4) % 4], -118, S / 2 - 84);
      g.fillStyle = on ? '#241700' : '#fff'; g.font = '800 92px SofiaX, sans-serif'; g.fillText(v.players[i].score.toLocaleString('en', { maximumFractionDigits: 1 }).replace('-', '−'), 44, S / 2 - 82, 230);
    }
    g.setTransform(q, 0, 0, q, S / 2 * q, S / 2 * q);
    g.fillStyle = '#7fe3bf'; g.font = '112px TileInk, serif'; g.fillText('東南西北'[v.round], 0, -62);
    g.fillStyle = '#fff'; g.font = '800 128px SofiaX, sans-serif'; g.fillText(v.wall, 0, 52); g.font = '700 44px SofiaX, sans-serif'; g.fillStyle = '#9fbab2'; g.fillText('tiles left', 0, 128);
    ct.needsUpdate = true;
  }

  let faceKey = '';
  /** Shows a new position. Returns how long the opening (dice and deal) takes, or 0. */
  function update(v) {
    const fresh = !view || view.handNo !== v.handNo || view.demo !== v.demo, opening = fresh && !v.demo && v.phase === 'arrange' && v.dice && view && !slow.matches && !document.hidden; view = v;
    const next = new Map(), prev = tiles, still = slow.matches || document.hidden;
    const hand = k => (k === 0 ? place(0, 0, 3, 14.5, UP, 1.2) : place(k, 0, H * .43, 12.1, STAND, .86));
    const put = (key, b, a, more = {}) => next.set(key, { key, t: b.t, tint: b.tint, last: b.last, a: a || b, b, moving: !!a, age: 0, ms: 340, ...more });
    if (opening) {
      // Every tile starts in the wall, then goes out in fours.
      const full = layout(v, true).filter(b => b.key[0] === 'w'), rest = layout(v), T0 = 1700; let w = 0;
      for (const b of rest) if (b.key[0] === 'w') put(b.key, b);
      const seats = [0, 1, 2, 3].map(j => (v.dealer + j) % 4), hands = seats.map(p => (p === v.seat ? Array.from({ length: v.players[p].count }, (_, j) => ({ key: `z${j}`, t: null, ...place(0, (j - 6.5) * 1.1, 2.4, 15.5, STAND, 1.1), gone: true })) : rest.filter(b => b.key.startsWith(`h${p}-`))));
      for (let round = 0; round < 4; round++) seats.forEach((p, j) => { for (const b of hands[j].slice(round * 4, round < 3 ? round * 4 + 4 : 99)) { const from = full[Math.min(w++, full.length - 1)]; put(b.key, b, from, { age: -(T0 + round * 340 + j * 85), ms: 330, lift: 1.6, gone: b.gone }); } });
      for (const b of rest) if (b.key[0] === 'f' || b.key[0] === 'm') put(b.key, b, full[Math.min(w++, full.length - 1)], { age: -(T0 + 1500), ms: 380, lift: 1.4, hide: true });
      shadows = true; tiles = next; rollDice(v.dice); arrow.visible = false; paint(v); lastFrame = 0; wake(); openAge = 0;
      cues = [[120, 'dice'], [1300, 'sum'], ...[0, 1, 2, 3].flatMap(k => [0, 1, 2, 3].map(j => [T0 + k * 340 + j * 85 + 240, seats[j] === v.seat ? 'mine' : 'hand4'])), [T0 + 1900, 'done']];
      return T0 + 1900;
    }
    if (v.phase !== 'arrange' && cues.length) { cues = []; cue?.('done'); }
    if (dice && v.phase !== 'arrange') dice.forEach(d => { d.visible = false; });
    for (const b of layout(v)) {
      const old = prev.get(b.key);
      if (old && !fresh) {
        if (old.b.p.distanceTo(b.p) > .01 || old.b.q.angleTo(b.q) > .01) put(b.key, b, still ? null : old.b);
        else next.set(b.key, Object.assign(old, { t: b.t, tint: b.tint, last: b.last })); // same place: let it finish what it is doing
      } else if (!fresh && !still && b.from != null && (b.key[0] !== 'd' || b.isNew)) put(b.key, b, hand(b.from), { lift: 1.3, ms: 400 });
      else put(b.key, b);
    }
    if (!fresh) for (const o of prev.values()) if (o.gone && o.moving) next.set(o.key, o);
    shadows ||= ![...next.values()].some(o => o.moving); tiles = next; const top = [...next.values()].find(o => o.last); arrow.visible = !!top && !v.demo; if (top) arrow.position.set(top.b.p.x, 2.35, top.b.p.z);
    paint(v); wake(); return 0;
  }
  function paint(v) { const k = [v.seat, v.phase === 'discard' && v.turn, v.dealer, v.round, v.wall, ...v.players.map(p => p.score)].join(); if (k !== faceKey) { faceKey = k; consoleFace(v); } }
  let cue = null;
  renderer.domElement.addEventListener('webglcontextlost', e => e.preventDefault()); renderer.domElement.addEventListener('webglcontextrestored', () => { shadows = true; wake(); });
  return {
    update, canvas: renderer.domElement, onCue(f) { cue = f; }, setBack(hex) { jade.value.set(hex); wake(); }, setDetail, setCalm(on) { calm = on; }, look: () => ({ detail, sharp }),
    resize(w, h, topPad = 0) { if (w === size[0] && h === size[1] && topPad === size[2]) return; size = [w, h, topPad]; renderer.setSize(w, h); fit(false); draw(performance.now()); },
    toggleZoom() { zoom = !zoom; fit(true); return zoom; }, resetZoom() { if (zoom) { zoom = false; fit(false); } },
    ready() { document.fonts.ready.then(() => { if (view) { faceKey = ''; paint(view); wake(); } }); },
  };
}

/** A pretend game, shown behind the start screen. */
export function demoView() {
  const s = 'R 1s E 9p 4m 2p 7s 5m N 3s 8p 6m 1m G 4p 2s W 8m 6p 5s'.split(' ');
  return { demo: true, seat: 0, handNo: 0, phase: 'discard', turn: 0, dealer: 0, round: 0, wall: 62, rules: { flowers: true }, discards: s.map((t, i) => ({ t, p: i % 4 })),
    players: [0, 1, 2, 3].map(i => ({ score: [24, -8, 16, -32][i], count: i === 2 ? 10 : 13, flowers: [['F1'], ['Q3'], [], ['F2', 'Q4']][i], melds: i === 2 ? [{ type: 'pung', tiles: ['B', 'B', 'B'] }] : i === 0 ? [{ type: 'chow', tiles: ['3p', '4p', '5p'] }] : [] })) };
}

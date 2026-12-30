// The 3D table. It only draws what view() from engine.js says this player may see.
import * as T from './three.js';
import { face } from '../js/tiles.js';
import { ALL_TILES } from '../js/scoring.js';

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
function layout(v) {
  const out = [], rel = p => (p - v.seat + 4) % 4, over = v.phase === 'over';
  const add = (key, t, pose, extra) => out.push({ key, t, ...pose, ...extra });
  const total = v.rules.flowers ? 144 : 136, perSide = total / 4, S = .72;
  for (let i = total - v.wall; i < total; i++) {
    const j = (i + perSide * (4 - rel(v.dealer))) % total, k = 3 - Math.floor(j / perSide), n = j % perSide, st = Math.floor(n / 2);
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
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1; host.append(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(28, 1, 1, 200);
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
  scene.add(new T.HemisphereLight('#fff4e0', '#1d3a31', .55));
  const lamp = new T.DirectionalLight('#ffeed2', 2.3); lamp.position.set(-9, 24, 7); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048);
  Object.assign(lamp.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 5, far: 50 }); lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .03; lamp.shadow.radius = 5; scene.add(lamp);

  const felt = new T.Mesh(new T.PlaneGeometry(27, 27), new T.MeshStandardMaterial({ map: texture(speckle('#0f5c49', 20), 7), roughness: 1, envMapIntensity: .2 }));
  felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true; scene.add(felt);
  const rounded = (P, h, r) => { const s = new P(); s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r); s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h); s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h); return s; };
  const frame = rounded(T.Shape, 14.3, 1.8); frame.holes.push(rounded(T.Path, 13, .9));
  const wood = texture(speckle('#5b2f18', 14, true), .12);
  const rim = new T.Mesh(new T.ExtrudeGeometry(frame, { depth: .7, bevelEnabled: true, bevelSize: .22, bevelThickness: .22, bevelSegments: 4, curveSegments: 10 }), new T.MeshPhysicalMaterial({ map: wood, roughness: .42, clearcoat: .6, clearcoatRoughness: .25 }));
  rim.rotation.x = -Math.PI / 2; rim.position.y = -.35; rim.castShadow = rim.receiveShadow = true; scene.add(rim);

  // Centre console with scores, round and tiles left.
  const cc = canvas(768, 768), cg = cc.getContext('2d'), ct = texture(cc); ct.anisotropy = 8;
  const base = new T.Mesh(new T.RoundedBoxGeometry(8.3, .5, 8.3, 4, .2), new T.MeshPhysicalMaterial({ color: '#1a2024', roughness: .35, metalness: .4, clearcoat: .5 }));
  base.position.y = .1; base.castShadow = base.receiveShadow = true; scene.add(base);
  const top = new T.Mesh(new T.PlaneGeometry(7.8, 7.8), new T.MeshStandardMaterial({ map: ct, emissiveMap: ct, emissive: '#ffffff', emissiveIntensity: .55, roughness: .4 }));
  top.rotation.x = -Math.PI / 2; top.position.y = .362; top.receiveShadow = true; scene.add(top);

  const map = texture(await atlas()); map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const geo = new T.RoundedBoxGeometry(W, H, D, 4, .11);
  const cell = new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2), tint = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  geo.setAttribute('aCell', cell); geo.setAttribute('aTint', tint);
  const mat = new T.MeshPhysicalMaterial({ roughness: .3, clearcoat: .35, clearcoatRoughness: .2 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uMap: { value: map }, uIvory: { value: new T.Color(IVORY) }, uJade: { value: new T.Color(JADE) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell; attribute vec3 aTint; varying vec2 vCell; varying vec3 vTint; varying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = aCell; vTint = aTint; vLocal = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMap; uniform vec3 uIvory; uniform vec3 uJade; varying vec2 vCell; varying vec3 vTint; varying vec3 vLocal;')
      .replace('#include <color_fragment>', `
        vec2 at = clamp(vLocal.xy / vec2(${W.toFixed(2)}, ${H.toFixed(2)}) + .5, .02, .98);
        vec3 print = texture2D(uMap, vec2((vCell.x + at.x) / ${COLS}.0, 1.0 - (vCell.y + 1.0 - at.y) / ${ROWS}.0)).rgb;
        vec3 body = vLocal.z < -.1 ? uJade : uIvory;
        diffuseColor.rgb = (vCell.x >= 0.0 && vLocal.z > ${(D / 2 - .02).toFixed(3)} ? print : body) * vTint;`);
  };
  const mesh = new T.InstancedMesh(geo, mat, MAX); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);

  // A gold arrow over the latest discard.
  const arrow = new T.Mesh(new T.ConeGeometry(.42, .85, 20), new T.MeshStandardMaterial({ color: '#ffb81f', emissive: '#c97a00', emissiveIntensity: .7, roughness: .35, metalness: .3 })); arrow.rotation.x = Math.PI; arrow.castShadow = true; arrow.visible = false; scene.add(arrow);

  let tiles = new Map(), frameId = 0, zoom = false, view = null, size = [0, 0, 0], cam = null;
  const m4 = new T.Matrix4(), sc = new T.Vector3(), pv = new T.Vector3(), qv = new T.Quaternion(), slow = matchMedia('(prefers-reduced-motion: reduce)');
  const ease = x => 1 - (1 - x) ** 3;

  function draw(now) {
    frameId = 0; let busy = false, i = 0;
    for (const o of tiles.values()) {
      const k = o.t0 ? Math.min(1, Math.max(0, (now - o.t0) / o.ms)) : 1, e = ease(k);
      if (k < 1) busy = true; else o.t0 = 0;
      pv.lerpVectors(o.a.p, o.b.p, e); if (o.lift && k < 1) pv.y += Math.sin(Math.PI * e) * o.lift;
      qv.slerpQuaternions(o.a.q, o.b.q, e); sc.setScalar(o.a.s + (o.b.s - o.a.s) * e);
      mesh.setMatrixAt(i, m4.compose(pv, qv, sc));
      const n = o.t ? ALL_TILES.indexOf(o.t) : -1; cell.setXY(i, n < 0 ? -1 : n % COLS, n < 0 ? 0 : Math.floor(n / COLS)); tint.setXYZ(i, ...(o.tint || [1, 1, 1])); i++;
    }
    mesh.count = i; mesh.instanceMatrix.needsUpdate = cell.needsUpdate = tint.needsUpdate = true;
    if (cam?.t0) { const k = Math.min(1, (now - cam.t0) / 420), e = ease(k); camera.position.lerpVectors(cam.a, cam.b, e); pv.lerpVectors(cam.la, cam.lb, e); camera.lookAt(pv); if (k < 1) busy = true; else cam.t0 = 0; }
    renderer.render(scene, camera);
    if (busy) wake();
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
    if (animate && cam && !slow.matches) cam = { a: camera.position.clone(), b, la: cam.lb, lb, t0: performance.now() };
    else { cam = { b, lb }; camera.position.copy(b); camera.lookAt(lb); }
    wake();
  }

  function consoleFace(v) {
    const g = cg, S = 768; g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#11181b'; g.fillRect(0, 0, S, S); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let k = 0; k < 4; k++) {
      const i = (v.seat + k) % 4, on = v.phase === 'discard' && v.turn === i;
      g.setTransform(1, 0, 0, 1, S / 2, S / 2); g.rotate(-k * Math.PI / 2);
      g.beginPath(); g.moveTo(-S / 2 + 26, S / 2 - 12); g.lineTo(S / 2 - 26, S / 2 - 12); g.lineTo(S / 2 - 178, S / 2 - 164); g.lineTo(-S / 2 + 178, S / 2 - 164); g.closePath();
      g.fillStyle = on ? '#e8a713' : '#22302f'; g.fill();
      g.fillStyle = on ? '#241700' : i === v.dealer ? '#ffcb3d' : '#bcd8cf'; g.font = '86px TileInk, serif'; g.fillText('東南西北'[(i - v.dealer + 4) % 4], -118, S / 2 - 84);
      g.fillStyle = on ? '#241700' : '#fff'; g.font = '800 92px SofiaX, sans-serif'; g.fillText(v.players[i].score.toLocaleString('en', { maximumFractionDigits: 1 }).replace('-', '−'), 44, S / 2 - 82, 230);
    }
    g.setTransform(1, 0, 0, 1, S / 2, S / 2);
    g.fillStyle = '#7fe3bf'; g.font = '112px TileInk, serif'; g.fillText('東南西北'[v.round], 0, -62);
    g.fillStyle = '#fff'; g.font = '800 128px SofiaX, sans-serif'; g.fillText(v.wall, 0, 52); g.font = '700 44px SofiaX, sans-serif'; g.fillStyle = '#9fbab2'; g.fillText('tiles left', 0, 128);
    ct.needsUpdate = true;
  }

  function update(v) {
    const fresh = !view || view.handNo !== v.handNo || view.demo !== v.demo; view = v;
    const next = new Map(), now = performance.now(), prev = tiles, still = slow.matches || document.hidden;
    const hand = k => (k === 0 ? place(0, 0, 3, 14.5, UP, 1.2) : place(k, 0, H * .43, 12.1, STAND, .86));
    for (const b of layout(v)) {
      const old = prev.get(b.key), to = { p: b.p, q: b.q, s: b.s }; let a = null, lift = 0;
      if (old && !fresh) { if (old.b.p.distanceTo(b.p) > .01 || old.b.q.angleTo(b.q) > .01) a = old.t0 ? { ...old.b } : old.b; }
      else if (!fresh && b.from != null && (b.key[0] !== 'd' || b.isNew)) { a = hand(b.from); lift = 1.1; }
      next.set(b.key, { t: b.t, tint: b.tint, last: b.last, a: a && !still ? a : to, b: to, t0: a && !still ? now : 0, ms: 300, lift });
    }
    tiles = next; const top = [...next.values()].find(o => o.last); arrow.visible = !!top && !v.demo; if (top) arrow.position.set(top.b.p.x, 2.35, top.b.p.z);
    consoleFace(v); wake();
  }
  renderer.domElement.addEventListener('webglcontextlost', e => e.preventDefault()); renderer.domElement.addEventListener('webglcontextrestored', wake);
  return {
    update, canvas: renderer.domElement,
    resize(w, h, topPad = 0) { if (w === size[0] && h === size[1] && topPad === size[2]) return; size = [w, h, topPad]; renderer.setSize(w, h); fit(false); draw(performance.now()); },
    toggleZoom() { zoom = !zoom; fit(true); return zoom; }, resetZoom() { if (zoom) { zoom = false; fit(false); } },
    ready() { document.fonts.ready.then(() => { if (view) { consoleFace(view); wake(); } }); },
  };
}

/** A pretend game, shown behind the start screen. */
export function demoView() {
  const s = 'R 1s E 9p 4m 2p 7s 5m N 3s 8p 6m 1m G 4p 2s W 8m 6p 5s'.split(' ');
  return { demo: true, seat: 0, handNo: 0, phase: 'discard', turn: 0, dealer: 0, round: 0, wall: 62, rules: { flowers: true }, discards: s.map((t, i) => ({ t, p: i % 4 })),
    players: [0, 1, 2, 3].map(i => ({ score: [24, -8, 16, -32][i], count: i === 2 ? 10 : 13, flowers: [['F1'], ['Q3'], [], ['F2', 'Q4']][i], melds: i === 2 ? [{ type: 'pung', tiles: ['B', 'B', 'B'] }] : i === 0 ? [{ type: 'chow', tiles: ['3p', '4p', '5p'] }] : [] })) };
}

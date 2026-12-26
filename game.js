// Spielablauf: Bedürfnisse, Verhalten, Eingabe, Oberfläche, Speichern.
'use strict';
{
const $ = id => document.getElementById(id), rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];
const ico = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const NEEDS = { hunger: 600, durst: 500, energie: 900, spass: 560, sauber: 1100, liebe: 760 }; // Sekunden von voll bis leer
const GROW = 40 * 60, KEY = 'katzensimulator-1';
const STAGES = [[0, 'Katzenbaby'], [.25, 'Kätzchen'], [.6, 'Jungkatze'], [1, 'Erwachsene Katze']];
const FOODS = { milch: ['Babymilch', 40, 0], nass: ['Nassfutter', 45, 0], trocken: ['Trockenfutter', 35, 0], fisch: ['Fisch', 65, 5] };
const DECOR = { pflanze: ['Zimmerpflanze', 15], lichter: ['Lichterkette', 30], baum: ['Kratzbaum', 45], aquarium: ['Aquarium', 70] };
const PRESETS = {
  'Rote Tigerkatze': { pattern: 'tiger', base: '#e8954a', mark: '#b4541c', white: '#fff3e0', eyes: '#7cb342', fur: 1, ears: 'spitz', tail: 'lang' },
  'Glückskatze': { pattern: 'glueck', base: '#e0863a', mark: '#33282c', white: '#fffaf2', eyes: '#e0a526', fur: 1, ears: 'spitz', tail: 'lang' },
  'Siamkatze': { pattern: 'siam', base: '#f1e2c8', mark: '#4b342b', white: '#fffaf2', eyes: '#3f9fe8', fur: 0, ears: 'spitz', tail: 'lang' },
  'Smoking': { pattern: 'smoking', base: '#2f2b36', mark: '#2f2b36', white: '#ffffff', eyes: '#8bc34a', fur: 1, ears: 'spitz', tail: 'lang' },
  'Russisch Blau': { pattern: 'uni', base: '#7e8ca0', mark: '#5a6577', white: '#ffffff', eyes: '#58c27d', fur: 1, ears: 'spitz', tail: 'lang' },
  'Schneeflocke': { pattern: 'uni', base: '#f7f3ee', mark: '#d9d2c8', white: '#ffffff', eyes: '#4aa3e0', fur: 2, ears: 'rund', tail: 'buschig' },
  'Wildkatze': { pattern: 'flecken', base: '#d8a765', mark: '#5b3a22', white: '#fff1d8', eyes: '#c9b023', fur: 1, ears: 'luchs', tail: 'lang' },
};
const NAMES = ['Mimi', 'Krümel', 'Luna', 'Socke', 'Pünktchen', 'Mochi', 'Findus', 'Nala', 'Keks', 'Flocke', 'Simba', 'Muffin'];
const COLORS = ['#f7f3ee', '#f1e2c8', '#e8954a', '#b4541c', '#5b3a22', '#7e8ca0', '#33282c', '#f3a3b8', '#7fc8c0', '#a58be0'];
const PAINTS = ['#ffffff', '#1f1a24', '#e4486f', '#ff7a2f', '#ffd23f', '#3da766', '#3f9fe0', '#6a4fb3', '#f7a8c0', '#8a5325'];
const WALLS = ['#1f7a80', '#c9496b', '#4b4596', '#d98a2b', '#5b8f4e', '#7fb7d6'];
const design = p => ({ ...PRESETS[p || pick(Object.keys(PRESETS))], seed: Math.random() * 50 | 0, build: .4, acc: ['halsband'], accColor: '#d92f62' });
const newCat = (p, name) => ({ id: 'k' + Date.now().toString(36) + (Math.random() * 999 | 0), name: name || pick(NAMES.filter(n => !S?.cats.some(c => c.name === n))) || 'Mieze', g: 0, needs: { hunger: 62, durst: 70, energie: 85, spass: 60, sauber: 90, liebe: 65 }, d: design(p), paint: '' });
const fresh = () => ({ v: 1, at: 0, paws: 20, decor: [], own: [], wall: WALLS[0], flat: false, snd: true, speed: 1, litter: 0, food: { t: 'nass', n: 0 }, water: 1, sel: 0, mem: [], cats: [] });
let S = null; try { S = JSON.parse(localStorage.getItem(KEY)); } catch { } const first = !S?.cats?.length;
S = { ...fresh(), ...(first ? {} : S) }; if (first) S.cats = [newCat('Rote Tigerkatze', 'Krümel')]; const at0 = first ? 0 : S.at;

/* ---------- Szene ---------- */
if (!window.THREE) { $('loadt').textContent = 'Die 3D-Bibliothek konnte nicht geladen werden. Bitte Verbindung prüfen und neu laden.'; throw Error('three fehlt'); }
let ren; try { ren = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true }); } catch (e) { $('loadt').textContent = 'Dieses Gerät zeigt leider kein 3D (WebGL) an.'; throw e; }
ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap; ren.toneMapping = THREE.NoToneMapping;
let pxr = Math.min(devicePixelRatio || 1, 2); ren.setPixelRatio(pxr);
style.flat = S.flat; const scene = new THREE.Scene(), room = buildRoom(scene, S.wall);
const persp = new THREE.PerspectiveCamera(34, 1, .1, 60), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -20, 60); let cam = S.flat ? ortho : persp;
const view = { az: .32, el: .22, zoom: 1, tx: 0, ty: .5, tz: 0, dist: 5 };
let W = 1, H = 1; const ro = new ResizeObserver(() => { const r = $('stage').getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); ren.setSize(W, H, false); }); ro.observe($('stage'));

/* ---------- Katzen in der Szene ---------- */
let cats = [], mode = '', toy = '', editing = false, tab = 'fell', adult = false, toastT = 0;
const cur = () => cats[S.sel] || cats[0], stageOf = g => STAGES.filter(s => g >= s[0]).pop()[1], weeks = g => 4 + Math.round(g * 48);
function loadPaint(c) { if (!c.data.paint) return; const im = new Image(); im.onload = () => { const k = document.createElement('canvas'); k.width = k.height = TX; const x = k.getContext('2d'); x.drawImage(im, 0, 0, TX, TX); c.m.paint.set(x.getImageData(0, 0, TX, TX).data); c.m.compose(); }; im.src = c.data.paint; }
function savePaint(c) { const k = document.createElement('canvas'); k.width = k.height = TX; k.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(c.m.paint), TX, TX), 0, 0); c.data.paint = c.m.paint.some((v, i) => i % 4 === 3 && v) ? k.toDataURL('image/png') : ''; dirty(); }
function addCat(data, i) {
  const m = new Cat3(data.d, 11); m.g = data.g; const c = { data, m, x: -.5 + (i % 3) * 1.15, z: .5 - (i % 2) * .75, yaw: -.35, st: 'idle', tm: rnd(1, 3), pose: 'sit', sp: 0, wish: 0, wishT: rnd(2, 6) };
  m.goal = POSES.sit; Object.assign(m.pose, POSES.sit); m.skin.userData.cat = c; scene.add(m.root); cats.push(c); loadPaint(c); return c;
}
function rebuildCats() { cats.forEach(c => c.m.dispose()); cats = []; S.cats.forEach(addCat); S.sel = clamp(S.sel, 0, cats.length - 1); }

/* ---------- Ton ---------- */
let AC, purr; const audio = () => { if (!S.snd) return null; try { AC ||= new (window.AudioContext || webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; } catch { return null; } };
function meow(c, mood = 0) { const a = AC && audio(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), b = lerp(880, 520, c.data.g) * rnd(.93, 1.08), L = rnd(.38, .6); o.type = 'sawtooth'; o.frequency.setValueAtTime(b * .8, t); o.frequency.linearRampToValueAtTime(b * (1.25 + mood * .15), t + L * .3); o.frequency.linearRampToValueAtTime(b * .72, t + L); f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(2300, t + L * .35); f.frequency.linearRampToValueAtTime(700, t + L); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .06); g.gain.linearRampToValueAtTime(0, t + L); o.connect(f).connect(g).connect(a.destination); o.start(t); o.stop(t + L); }
function blip(f1, f2, L = .12, v = .1, type = 'sine') { const a = audio(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + L); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + L); o.connect(g).connect(a.destination); o.start(t); o.stop(t + L); }
function setPurr(v) { if (!AC || !S.snd) v = 0; if (!purr) { if (!v) return; const o = AC.createOscillator(), l = AC.createOscillator(), lg = AC.createGain(), g = AC.createGain(), am = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = 52; l.frequency.value = 23; lg.gain.value = .5; am.gain.value = .5; l.connect(lg).connect(am.gain); f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; o.connect(am).connect(f).connect(g).connect(AC.destination); o.start(); l.start(); purr = g; } purr.gain.setTargetAtTime(v, AC.currentTime, .15); }

/* ---------- Verhalten ---------- */
const pos = (c, y = .8) => V(c.x, c.m.S.s * y + c.m.root.position.y, c.z), at = c => V(c.m.pose.nx * c.m.S.s * Math.cos(c.yaw) + c.x, c.m.pose.ny * c.m.S.s * lerp(.9, 1, c.m.g) + c.m.root.position.y, c.z - c.m.pose.nx * c.m.S.s * Math.sin(c.yaw));
const setSt = (c, st, pose, tm = 3) => { c.st = st; c.pose = pose; c.tm = tm; };
function go(c, x, z, yaw, then) { c.st = 'walk'; c.pose = 'stand'; c.to = { x, z, yaw, then }; c.m.root.position.y = 0; }
const side = (c, sp, reach) => { const other = cats.some(o => o !== c && (o.goalSpot === sp)); c.goalSpot = sp; const s = other ? 1 : -1; return [sp.x + s * reach * c.m.S.s, sp.z, s > 0 ? Math.PI : 0]; };
function order(c, k) {
  c.awake = 0; c.goalSpot = null; if (k === 'eat' || k === 'drink') c.fade = false; const R = POSES.eat.nx * lerp(.86, 1, c.m.g) + .06;
  if (k === 'eat') go(c, ...side(c, SPOT.food, R), () => setSt(c, 'eat', 'eat', 4.5));
  if (k === 'drink') go(c, ...side(c, SPOT.water, R), () => setSt(c, 'drink', 'eat', 4));
  if (k === 'sleep') { const n = cats.filter(o => o !== c && o.st === 'sleep').length; go(c, SPOT.bed.x + n * .95, SPOT.bed.z + (n ? .75 : .05), .1, () => { setSt(c, 'sleep', 'sleep', 1e9); c.y = n ? 0 : .27; }); }
  if (k === 'litter') go(c, SPOT.litter.x, SPOT.litter.z, .1, () => { setSt(c, 'box', 'box', 3.5); c.y = .12; });
}
function wander(c) {
  const n = c.data.needs; c.goalSpot = null;
  if (hp(c) < 50) { if (n.hunger < 40 && S.food.n > 0) return order(c, 'eat'); if (n.durst < 40 && S.water > 0) return order(c, 'drink'); c.y = 0; return setSt(c, 'sleep', 'sleep', 1e9); }
  if (n.energie < 10) return order(c, 'sleep'); if (n.hunger < 55 && S.food.n > 0) return order(c, 'eat'); if (n.durst < 55 && S.water > 0) return order(c, 'drink'); if (c.full > 1) return order(c, 'litter');
  const r = Math.random();
  if (r < .4) go(c, rnd(-1.7, 1.7), rnd(-.5, 1.1), rnd(-.8, .3) + (Math.random() < .5 ? 0 : Math.PI), () => setSt(c, 'idle', pick(['sit', 'stand', 'sit']), rnd(3, 7)));
  else setSt(c, 'idle', r < .62 ? 'groom' : r < .82 ? 'lie' : 'sit', rnd(4, 8));
}
const hp = c => c.data.hp ?? 100;
const gain = (c, k, v) => { const n = c.data.needs; n[k] = clamp(n[k] + v, 0, 100); };
const wake = c => { if (c.st === 'sleep') { setSt(c, 'idle', 'sit', 3); c.y = 0; meow(c); } };
function behave(c, dt) {
  const n = c.data.needs, m = c.m, s = m.S.s; let walking = 0; m.still = !!c.data.dead;
  if (c.data.dead) { c.st = 'dead'; c.pose = 'sleep'; c.x = SPOT.bed.x; c.z = SPOT.bed.z + .05; c.yaw = .1; c.y = .27; c.air = 0; m.happy = 0; }
  else if (editing && c === cur()) { c.pose = tab === 'malen' ? 'stand' : 'sit'; c.y = 0; }
  else if (mode === 'play' && c === cur()) walking = hunt(c, dt);
  else if (c.st === 'walk') {
    const t = c.to, dx = t.x - c.x, dz = t.z - c.z, d = Math.hypot(dx, dz), v = (.55 + .75 * s) * (d > 1.6 ? 1.35 : 1);
    if (d < .05) { let a = Math.atan2(Math.sin(t.yaw - c.yaw), Math.cos(t.yaw - c.yaw)); if (style.flat && Math.abs(a) > .1) a = Math.sign(a) * 3; c.yaw += clamp(a, -dt * 5, dt * 5); if (Math.abs(a) < .12) { c.x = t.x; c.z = t.z; c.yaw = t.yaw; c.st = 'idle'; t.then(); } }
    else { turn(c, Math.atan2(-dz, dx), dt); const st = Math.min(v * dt, d); c.x += dx / d * st; c.z += dz / d * st; m.phase += v * dt / (.17 * s) * .62; walking = 1; }
  } else {
    c.tm -= dt;
    if (c.st === 'eat') { const F = FOODS[S.food.t]; if (S.food.n > 0) { const q = Math.min(S.food.n, dt / 4.5); S.food.n -= q; gain(c, 'hunger', q * F[1] * (S.food.t === 'milch' ? lerp(1.4, .5, c.data.g) : 1)); if (S.food.t === 'fisch') gain(c, 'liebe', q * 12); if (S.food.t === 'milch') gain(c, 'durst', q * 12); if (S.food.t === 'trocken') gain(c, 'durst', -q * 8); c.full = (c.full || 0) + q; m.pose.hp = -.75 + Math.sin(m.time * 13) * .07; if (Math.random() < dt * 5) blip(rnd(160, 260), 90, .05, .05, 'triangle'); } if (n.hunger > 99 || S.food.n <= 0) c.tm = 0; if (c.tm <= 0) { m.happy = 1; room.puff('herz', at(c), 3); } }
    if (c.st === 'drink') { if (S.water > 0) { const q = Math.min(S.water, dt / 4); S.water -= q; gain(c, 'durst', q * 50); m.pose.hp = -.75 + Math.sin(m.time * 17) * .05; if (Math.random() < dt * 5) blip(rnd(700, 900), 1300, .05, .03); } if (n.durst > 99 || S.water <= 0) c.tm = 0; }
    if (c.st === 'sleep') { gain(c, 'energie', dt * 1.9); if (Math.random() < dt * .8) room.puff('z', at(c).add(V(0, .15, .1)), 1, .15); if (hp(c) < 50) { if ((n.hunger < 40 && S.food.n > 0) || (n.durst < 40 && S.water > 0)) wander(c); } else if (n.energie >= 100) { wake(c); m.happy = 1; } }
    if (c.st === 'box' && c.tm <= 0) { S.litter = clamp(S.litter + 26, 0, 100); c.full = 0; if (S.litter > 60) gain(c, 'sauber', -8); }
    if (c.tm <= 0) { if (c.st !== 'idle') c.goalSpot = null; c.y = 0; setSt(c, 'idle', 'sit', 1); Math.random() < .5 || hp(c) < 50 ? wander(c) : c.tm = rnd(1.5, 4); }
  }
  // Abstand halten
  if (c.st === 'idle' || c.st === 'walk') for (const o of cats) if (o !== c) { const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz) || .01, w = .55 * (s + o.m.S.s); if (d < w && o.st !== 'walk') { c.x += dx / d * dt * .5; c.z += dz / d * dt * .5; } }
  c.x = clamp(c.x, -3.9, 3.6); c.z = clamp(c.z, -1.9, 1.7);
  m.walk += (walking - m.walk) * (1 - Math.exp(-dt * 10));
  m.goal = POSES[walking ? 'stand' : c.pose]; m.g = editing && adult && c === cur() ? 1 : c.data.g;
  let yaw = c.yaw; if (style.flat && !editing) { const w = c.st === 'sleep' ? 0 : Math.cos(c.yaw) < 0 ? Math.PI : 0; c.vy = (c.vy ?? w) + (w - (c.vy ?? w)) * (1 - Math.exp(-dt * 12)); yaw = c.vy; } else c.vy = undefined;
  c.vis = yaw; const r = m.root; r.position.set(c.x, lerp(r.position.y, c.y || 0, 1 - Math.exp(-dt * 9)) + (c.air || 0), c.z); r.rotation.y = yaw;
  // Blick
  if (c.pose === 'eat' || c.pose === 'sleep' || c.pose === 'groom') m.look.yaw = m.look.pitch = 0;
  else { const h = at(c), q = mode === 'play' && c === cur() ? toyP : c.gaze ? c.gaze : V(cam.position.x, cam.position.y, cam.position.z), a = Math.atan2(-(q.z - h.z), q.x - h.x) - yaw; let y = Math.atan2(Math.sin(a), Math.cos(a)); if (editing) y = tab === 'malen' ? 0 : clamp(y, -.9, .9); if (walking && mode !== 'play') y *= style.flat ? .6 : .25; m.look.yaw = clamp(y, -1.25, 1.25); m.look.pitch = clamp(Math.atan2(q.y - h.y, Math.hypot(q.x - h.x, q.z - h.z)) * .7, -.7, .35) * (editing ? .3 : 1); }
  m.roll = m.happy > .4 ? Math.sin(m.time * 3) * .14 : 0;
  m.update(dt, c.st === 'air' ? 16 : 6);
}
function turn(c, want, dt, k = 7) { const a = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)); c.yaw += clamp(a, -dt * k, dt * k); }

/* ---------- Spielen ---------- */
const toyP = V(.8, .15, .4); let toyV = V(), catches = 0;
function hunt(c, dt) {
  const m = c.m, s = m.S.s, dx = toyP.x - c.x, dz = toyP.z - c.z, d = Math.hypot(dx, dz), reach = .95 * s; m.wiggle += ((c.st === 'aim' ? 1 : 0) - m.wiggle) * .2;
  if (c.st === 'air') { c.tm -= dt; const p = clamp(1 - c.tm / .42); c.x = lerp(c.j[0], c.j[2], p); c.z = lerp(c.j[1], c.j[3], p); c.air = Math.sin(p * Math.PI) * .45 * s; c.pose = 'jump';
    if (c.tm <= 0) { c.air = 0; const hit = Math.hypot(toyP.x - c.x - Math.cos(c.yaw) * .55 * s, toyP.z - c.z + Math.sin(c.yaw) * .55 * s) < .3 + .3 * s; setSt(c, 'rest', hit ? 'crouch' : 'stand', hit ? .9 : .35);
      if (hit) { catches++; S.paws++; gain(c, 'spass', 9); gain(c, 'liebe', 2); gain(c, 'energie', -1.6); gain(c, 'durst', -1); m.happy = .7; room.puff('stern', toyP.clone().setY(.3), 5, .17); blip(620, 1240, .16, .12); playPop(); if (toy === 'ball') toyV.set(rnd(-3, 3), 0, rnd(-1.6, 1.6)); dirty(); } } return 0; }
  if (c.st === 'rest') { c.tm -= dt; if (c.tm <= 0) c.st = 'chase'; return 0; }
  if (c.st === 'aim') { turn(c, Math.atan2(-dz, dx), dt); c.tm -= dt; c.pose = 'crouch'; if (d > reach * 2.2) c.st = 'chase'; else if (c.tm <= 0) { const u = Math.max(0, d - .55 * s) / (d || 1); c.j = [c.x, c.z, c.x + dx * u, c.z + dz * u]; setSt(c, 'air', 'jump', .42); } return 0; }
  c.st = 'chase'; if (c.data.needs.energie < 6) { toast(c.data.name + ' ist zu müde zum Spielen.'); setMode(''); order(c, 'sleep'); return 0; }
  turn(c, Math.atan2(-dz, dx), dt, 9); if (d < reach * 1.5) { setSt(c, 'aim', 'crouch', rnd(.3, .65)); return 0; }
  const v = (1 + 1.5 * s) * dt; c.x += Math.cos(c.yaw) * v; c.z -= Math.sin(c.yaw) * v; m.phase += v / (.17 * s) * .5; return 1;
}
function toyTick(dt, t) {
  for (const k in room.toys) room.toys[k].visible = mode === 'play' && toy === k; if (mode !== 'play') return; const o = room.toys[toy];
  if (toy === 'ball') { toyP.addScaledVector(toyV, dt); toyV.multiplyScalar(Math.exp(-dt * 1.1)); if (Math.abs(toyP.x) > 3.3) { toyV.x *= -1; toyP.x = clamp(toyP.x, -3.3, 3.3); } if (toyP.z > 1.5 || toyP.z < -1.6) { toyV.z *= -1; toyP.z = clamp(toyP.z, -1.6, 1.5); } toyP.y = .13; o.rotation.z -= toyV.x * dt / .13; o.rotation.x += toyV.z * dt / .13; }
  o.position.copy(toyP); if (toy === 'feder') { o.position.y = .22 + Math.sin(t * 5) * .05; o.rotation.z = Math.sin(t * 4) * .2; } if (toy === 'laser') o.position.y = .035;
}
function aimToy(e) { ray(e); const p = V(); if (style.flat) { if (!rc.ray.intersectPlane(new THREE.Plane(V(0, 0, 1), -.3), p)) return; p.z = .3; } else if (!rc.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -.1), p)) return;
  p.x = clamp(p.x, -3.3, 3.3); p.z = clamp(p.z, -1.6, 1.4); if (toy === 'ball') { if (e.type === 'pointerdown') { toyV.set((p.x - toyP.x) * 1.5, 0, (p.z - toyP.z) * 1.5); blip(300, 160, .12, .08); } } else toyP.set(p.x, .12, p.z); }

/* ---------- Eingabe ---------- */
const rc = new THREE.Raycaster(), mouse = new THREE.Vector2(), ptr = new Map(); let drag = null, pinch = 0;
const ray = e => { const r = $('view').getBoundingClientRect(); mouse.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); rc.setFromCamera(mouse, cam); };
const hitCat = e => { ray(e); return rc.intersectObjects(editing ? [cur().m.skin] : cats.map(c => c.m.skin), false)[0]; };
const undo = []; const brush = { color: '#e4486f', r: .08, both: true, erase: false }; let last = null;
function stroke(h) { const m = cur().m, p = m.restAt(h.uv), r = brush.r; if (last && last.distanceTo(p) < .35) { const n = Math.ceil(last.distanceTo(p) / (r * .5)); for (let i = 1; i < n; i++) m.dab(last.clone().lerp(p, i / n), r, brush.erase ? null : brush.color, brush.both); } m.dab(p, r, brush.erase ? null : brush.color, brush.both); last = p; }
function rub(c, h, dist) {
  c.rub = .5; if (mode === 'brush') { gain(c, 'sauber', dist * .055); if (Math.random() < dist * .02) { room.puff('blase', h.point, 1, .13); blip(rnd(500, 900), rnd(900, 1500), .06, .025); } }
  else { gain(c, 'liebe', dist * .04); if (Math.random() < dist * .012) room.puff('herz', at(c).add(V(0, .1, 0)), 1); } c.m.happy = Math.min(1, c.m.happy + dist * .006); c.gaze = null;
}
const cv = $('view');
cv.addEventListener('pointerdown', e => {
  audio(); try { cv.setPointerCapture(e.pointerId); } catch { } ptr.set(e.pointerId, e); if (ptr.size === 2) { pinch = 0; drag = { k: 'pinch' }; return; } if (ptr.size > 2) return;
  if (mode === 'play') { aimToy(e); drag = { k: 'toy' }; return; }
  const h = hitCat(e); drag = { k: h ? 'cat' : 'cam', x: e.clientX, y: e.clientY, moved: 0, c: h?.object.userData.cat };
  if (editing) { if (tab === 'malen' && h) { undo.push(cur().m.paint.slice()); if (undo.length > 12) undo.shift(); last = null; drag.k = 'paint'; stroke(h); } else drag.k = 'spin'; }
});
cv.addEventListener('pointermove', e => {
  if (mode === 'play' && (e.pointerType === 'mouse' || drag)) { aimToy(e); return; } const o = ptr.get(e.pointerId);
  if (!o) { if (e.pointerType === 'mouse' && !editing) { const h = hitCat(e); cv.style.cursor = h ? 'grab' : 'default'; } else if (editing) cv.style.cursor = tab === 'malen' && hitCat(e) ? 'crosshair' : 'ew-resize'; return; }
  ptr.set(e.pointerId, e); const dx = e.clientX - o.clientX, dy = e.clientY - o.clientY; if (!drag) return;
  if (drag.k === 'pinch') { const [a, b] = [...ptr.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) view.zoom = clamp(view.zoom * pinch / d, .5, 1.6); pinch = d; return; }
  drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.k === 'paint') { const h = hitCat(e); h ? stroke(h) : last = null; } else if (drag.k === 'spin') { cur().yaw += dx * .011; view.el = clamp(view.el + dy * .004, .02, .9); }
  else if (drag.k === 'cam') { view.az = clamp(view.az - dx * .005, -1, 1); view.el = clamp(view.el + dy * .004, .06, .95); } else if (drag.k === 'cat') { const h = hitCat(e); if (h) rub(h.object.userData.cat, h, Math.min(60, Math.abs(dx) + Math.abs(dy))); }
});
const up = e => { ptr.delete(e.pointerId); if (!drag) return; const d = drag; if (ptr.size) return; drag = null; if (d.k === 'paint') return savePaint(cur()); if (e.type !== 'pointerup' || editing || d.moved > 9) return dirty();
  if (d.k === 'cat') { const i = cats.indexOf(d.c); if (i !== S.sel) select(i); else if (d.c.st === 'sleep') wake(d.c); else { gain(d.c, 'liebe', 2); d.c.m.happy = 1; room.puff('herz', at(d.c), 2); } meow(d.c, 1); }
  else if (d.k === 'cam') { ray(e); for (const [o, f] of [[room.food, () => act('food')], [room.water, () => act('water')], [room.bed, () => act('sleep')], [room.litter, () => act('box')]]) if (rc.intersectObject(o, true).length) return f(); } };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); view.zoom = clamp(view.zoom * Math.exp(e.deltaY * .001), .5, 1.6); }, { passive: false });
addEventListener('keydown', e => { if (e.key === 'Escape') { if (editing) closePanel(); else setMode(''); } });

/* ---------- Oberfläche ---------- */
const ACTS = [['food', 'Futter', 'hunger'], ['water', 'Wasser', 'durst'], ['sleep', 'Schlafen', 'energie'], ['play', 'Spielen', 'spass'], ['brush', 'Bürsten', 'sauber'], ['pet', 'Streicheln', 'liebe'], ['box', 'Klo säubern', 'litter'], ['paint', 'Gestalten', '']];
$('acts').innerHTML = ACTS.map(([k, n, q]) => `<button id="a-${k}">${ico(k)}<span>${n}</span><span class="bar ${q ? '' : 'none'}"><i></i></span></button>`).join('');
for (const [k] of ACTS) $('a-' + k).onclick = () => { audio(); act(k); };
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; toastT = 3.8; }
function pop(html) { $('pop').innerHTML = html || ''; $('pop').hidden = !html; }
function setMode(m) { if (mode === 'play' && m !== 'play') { const c = cur(); c.air = 0; c.m.wiggle = 0; setSt(c, 'idle', 'sit', 2); } mode = m; if (!m) pop(''); for (const k of ['food', 'play', 'brush', 'pet']) $('a-' + k).setAttribute('aria-pressed', m === k); }
function playPop() { pop(`${[['feder', 'Federangel'], ['ball', 'Ball'], ['laser', 'Laserpunkt']].map(([k, n]) => `<button data-toy="${k}" aria-pressed="${toy === k}">${n}</button>`).join('')}<p>${catches ? catches + ' gefangen' : toy === 'ball' ? 'Tippe, wohin er rollt' : 'Bewege das Spielzeug'}</p><button data-end>Fertig</button>`); }
$('pop').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.toy) { toy = b.dataset.toy; toyV.set(0, 0, 0); playPop(); } else if (b.dataset.food) serve(b.dataset.food); else setMode(''); };
function serve(t) { const [n, , cost] = FOODS[t], c = cur(); if (S.paws < cost) return toast(`Fisch kostet ${cost} Pfötchen. Du bekommst sie beim Spielen.`); if (S.food.n > 2.5 && S.food.t === t) toast('Der Napf ist noch voll.'); else { S.paws -= cost; S.food = { t, n: (S.food.t === t ? S.food.n : 0) + 1.5 }; blip(240, 130, .2, .1, 'triangle'); } setMode(''); if (c.data.needs.hunger > 94) toast(`${c.data.name} ist satt. Das Futter bleibt im Napf.`); else order(c, 'eat'); dirty(); }
function act(k) {
  const c = cur(), n = c.data.needs, was = mode; if (editing || c.data.dead) return; setMode('');
  if (k === 'food') { if (was === 'food') return; setMode('food'); pop(Object.entries(FOODS).map(([t, [name, , cost]]) => `<button data-food="${t}">${name}${cost ? ` <small>${cost} Pfötchen</small>` : t === 'milch' && c.data.g < .25 ? ' <small>für Babys</small>' : ''}</button>`).join('')); }
  if (k === 'water') { S.water = 4; blip(500, 900, .25, .07); if (n.durst > 94) toast(`${c.data.name} hat gerade keinen Durst. Der Napf ist voll.`); else order(c, 'drink'); }
  if (k === 'sleep') { if (c.st === 'sleep') wake(c); else if (n.energie > 92) toast(`${c.data.name} ist hellwach und will nicht ins Bett.`); else { order(c, 'sleep'); toast(`${c.data.name} geht ins Körbchen.`); } }
  if (k === 'play' && was !== 'play') { if (hp(c) < 50) return toast(`${c.data.name} ist zu schwach zum Spielen. Gib Futter und Wasser!`); if (n.energie < 12) return toast(`${c.data.name} ist zu müde. Erst schlafen legen!`); wake(c); c.y = 0; toy ||= 'feder'; catches = 0; mode = 'play'; setMode('play'); playPop(); toyP.set(clamp(c.x + 1.2, -3, 3), .12, .5); c.st = 'chase'; }
  if (k === 'brush' && was !== 'brush') { setMode('brush'); gain(c, 'sauber', 6); room.puff('blase', pos(c), 4, .14); pop('<p>Fahre mit der Bürste über das Fell</p><button data-end>Fertig</button>'); }
  if (k === 'pet') { if (was !== 'pet') { setMode('pet'); pop('<p>Fahre über die Katze, um sie zu streicheln</p><button data-end>Fertig</button>'); } gain(c, 'liebe', 6); c.m.happy = 1; c.rub = 1.2; room.puff('herz', at(c), 4); }
  if (k === 'box') { if (S.litter < 10) toast('Das Katzenklo ist sauber.'); else { S.litter = 0; S.paws += 3; room.puff('stern', SPOT.litter.clone().setY(.3), 6); blip(400, 1000, .25, .08); toast('Katzenklo sauber. Du bekommst 3 Pfötchen.'); cats.forEach(o => gain(o, 'sauber', 5)); } }
  if (k === 'paint') openEditor(); dirty();
}
const face = d => { const L = d.pattern === 'siam' ? d.mark : d.base; return `<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M5 3l8 5h8l8-5 1 15c0 8-6 13-13 13S4 26 4 18z" fill="${d.base}" stroke="#2a1a33" stroke-width="1.5"/><path d="M5 3l8 5-8 6zM29 3l-8 5 8 6z" fill="${L}"/><path d="M14 8h6l-3 6z" fill="${d.mark}"/><ellipse cx="17" cy="24" rx="6" ry="4.5" fill="${d.white}"/><circle cx="11" cy="17" r="2.6" fill="${d.eyes}"/><circle cx="23" cy="17" r="2.6" fill="${d.eyes}"/><circle cx="11" cy="17" r="1.2"/><circle cx="23" cy="17" r="1.2"/><path d="M15.5 21.5h3L17 23.5z" fill="#d9607a"/></svg>`; };
function drawCats() { $('cats').innerHTML = cats.map((c, i) => `<button data-i="${i}" aria-pressed="${i === S.sel}">${face(c.data.d)}</button>`).join('') + (cats.length < 4 ? `<button data-new aria-label="Neues Kätzchen">${ico('plus')}</button>` : ''); $('cats').querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-label', cats[b.dataset.i].data.name)); }
$('cats').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('new' in b.dataset) { const d = newCat(); S.cats.push(d); const c = addCat(d, cats.length); c.x = 0; c.z = .9; select(cats.length - 1); openEditor(true); } else select(+b.dataset.i); };
function select(i) { setMode(''); S.sel = i; drawCats(); hud(); dirty(); }
function hud() {
  const c = cur(), d = c.data; $('cname').textContent = d.name; const weak = hp(c) < 50; $('card').classList.toggle('weak', weak); $('cage').textContent = weak ? 'Sehr schwach! Hilf schnell' : `${stageOf(d.g)}, ${weeks(d.g)} Wochen`; $('grow').style.width = d.g * 100 + '%'; $('paws').textContent = Math.floor(S.paws);
  for (const [k, , q] of ACTS) if (q) { const v = q === 'litter' ? 100 - S.litter : d.needs[q], b = $('a-' + k); b.querySelector('i').style.width = v + '%'; b.classList.toggle('low', v < 35); }
  $('a-sleep').children[1].textContent = c.st === 'sleep' ? 'Wecken' : 'Schlafen';
  $('cats').querySelectorAll('[data-i]').forEach(b => b.classList.toggle('sos', Math.min(...Object.values(cats[b.dataset.i].data.needs)) < 25 || hp(cats[b.dataset.i]) < 50));
}
$('dim').onclick = () => { S.flat = style.flat = !style.flat; cam = S.flat ? ortho : persp; applyStyle(scene); $('dim').setAttribute('aria-pressed', S.flat); dirty(); };
$('snd').onclick = () => { S.snd = !S.snd; sndIcon(); if (S.snd) { audio(); meow(cur()); } else setPurr(0); dirty(); };
const sndIcon = () => { $('sndi').setAttribute('href', S.snd ? '#i-on' : '#i-off'); $('snd').setAttribute('aria-pressed', S.snd); };

/* ---------- Gestalten ---------- */
const swatches = (id, list, val) => `<div class="row" data-sw="${id}">${list.map(c => `<button class="sw" style="background:${c}" data-c="${c}" aria-label="Farbe ${c}" aria-pressed="${c === val}"></button>`).join('')}<label class="sw" aria-label="Eigene Farbe"><input type="color" id="col-${id}" value="${val}"></label></div>`;
const opts = (id, o, val) => `<div class="row" data-opt="${id}">${Object.entries(o).map(([k, n]) => `<button class="opt" data-v="${k}" aria-pressed="${[].concat(val).map(String).includes(k)}">${n}</button>`).join('')}</div>`;
const sec = (t, h) => `<section><h3>${t}</h3>${h}</section>`; let isNew = false, panelKind = 'cat', killArmed = false;
const showUI = v => { for (const k of ['cats', 'dock', 'card']) $(k).hidden = !v; if (!v) $('say').hidden = true; };
function openEditor(neu) { setMode(''); const c = cur(); editing = true; isNew = !!neu; adult = false; killArmed = false; panelKind = 'cat'; tab = 'fell'; undo.length = 0; c.y = c.air = 0; c.st = 'idle'; c.tm = 1; c.goalSpot = null; c.yaw = -.75; view.zoom = 1; view.el = .16; showUI(false); $('panel').hidden = false; drawPanel(); }
function closePanel() { if (panelKind === 'cat' && editing) { const c = cur(); c.data.name = c.data.name.trim() || 'Mieze'; if (isNew) { toast(`Willkommen, ${c.data.name}! Gib deinem Baby Futter und Wasser.`); meow(c); room.puff('herz', at(c), 8); } } editing = false; adult = false; $('panel').hidden = true; showUI(true); drawCats(); hud(); dirty(); }
function drawPanel() {
  const c = cur(), d = c.data.d, B = $('body'), sc = B.scrollTop; let h = '';
  if (panelKind === 'room') {
    $('ptitle').textContent = 'Dein Zimmer'; $('tabs').hidden = true;
    h = `<p>Du hast ${Math.floor(S.paws)} Pfötchen. Du verdienst sie beim Spielen, beim Säubern und wenn deine Katze wächst.</p>` + `<section style="display:grid;gap:7px">${Object.entries(DECOR).map(([k, [n, p]]) => `<div class="item"><span>${n}</span><button class="opt" data-decor="${k}" aria-pressed="${S.decor.includes(k)}" ${!S.own.includes(k) && S.paws < p ? 'disabled' : ''}>${S.own.includes(k) ? S.decor.includes(k) ? 'Steht da' : 'Aufstellen' : p + ' Pfötchen'}</button></div>`).join('')}</section>` + sec('Wandfarbe', swatches('wall', WALLS, S.wall)) + sec('Wie schnell die Zeit läuft', opts('speed', { .5: 'Gemütlich', 1: 'Normal', 4: 'Schnell' }, S.speed)) + `<p>Bei normaler Zeit ist ein gut versorgtes Baby nach etwa 40 Minuten Spielzeit erwachsen. Ohne Futter oder Wasser wird deine Katze schwach, schläft ein und stirbt schließlich. Ist das Spiel zu, geht das viel langsamer: Schau spätestens alle zwei Tage vorbei.</p><section><h3>Zeitraffer ohne Pflege</h3><p style="margin-bottom:8px">Zeigt in etwa 20 Sekunden, was ohne Futter und Wasser passiert. Du kannst die Katze bis zuletzt mit Futter und Wasser retten, danach ist sie für immer weg.</p><button class="opt" data-fade id="fade"></button></section>` + (S.mem.length ? `<section id="mem"><h3>Erinnerungen</h3><div style="display:grid;gap:7px">${S.mem.map(m => `<div class="item"><i style="width:34px">${face(m.d)}</i><span></span></div>`).join('')}</div></section>` : '');
    $('pfoot').innerHTML = '<button class="go" data-done>Fertig</button>';
  } else {
    $('ptitle').textContent = isNew ? 'Gestalte dein Kätzchen' : 'Katze gestalten'; $('tabs').hidden = false;
    $('tabs').innerHTML = Object.entries({ fell: 'Fell', form: 'Körper', schmuck: 'Schmuck', malen: 'Malen' }).map(([k, n]) => `<button role="tab" data-tab="${k}" aria-selected="${k === tab}">${n}</button>`).join('');
    if (tab === 'fell') h = sec('Name', '<input type="text" id="nm" maxlength="16" autocomplete="off" aria-label="Name der Katze">') + sec('Vorlagen', `<div class="row">${Object.keys(PRESETS).map(p => `<button class="opt" data-pre="${p}">${p}</button>`).join('')}<button class="opt" data-pre="?">Zufall</button></div>`) + sec('Muster', opts('pattern', { uni: 'Einfarbig', tiger: 'Getigert', flecken: 'Gefleckt', siam: 'Siam', smoking: 'Smoking', glueck: 'Dreifarbig' }, d.pattern)) + sec('Fellfarbe', swatches('base', COLORS, d.base)) + sec('Musterfarbe', swatches('mark', COLORS, d.mark)) + sec('Bauch und Schnauze', swatches('white', COLORS, d.white));
    if (tab === 'form') h = sec('Augen', swatches('eyes', ['#7cb342', '#58c27d', '#3f9fe8', '#e0a526', '#c26a1f', '#a06be0'], d.eyes)) + sec('Ohren', opts('ears', { spitz: 'Spitz', rund: 'Rund', falt: 'Faltohr', luchs: 'Luchs' }, d.ears)) + sec('Schwanz', opts('tail', { lang: 'Lang', buschig: 'Buschig', kurz: 'Stummel' }, d.tail)) + sec('Felllänge', opts('fur', { 0: 'Kurz', 1: 'Mittel', 2: 'Flauschig' }, d.fur)) + sec('Figur, von schlank bis rund', `<input type="range" id="build" min="0" max="1" step=".05" value="${d.build}" aria-label="Figur">`);
    if (tab === 'schmuck') h = sec('Anziehen', opts('acc', { halsband: 'Halsband', schal: 'Schal', schleife: 'Schleife', brille: 'Brille', hut: 'Partyhut', krone: 'Krone' }, d.acc)) + sec('Farbe', swatches('accColor', ['#d92f62', '#ff7a2f', '#ffd23f', '#3da766', '#3f9fe0', '#6a4fb3', '#ffffff', '#1f1a24'], d.accColor));
    if (tab === 'malen') h = '<p>Male direkt auf die Katze. Ziehe neben ihr, um sie zu drehen.</p>' + sec('Farbe', swatches('paint', PAINTS, brush.color)) + sec('Pinselgröße', `<input type="range" id="br" min=".02" max=".18" step=".01" value="${brush.r}" aria-label="Pinselgröße">`) + `<div class="row"><button class="opt" data-p="erase" aria-pressed="${brush.erase}">Radierer</button><button class="opt" data-p="both" aria-pressed="${brush.both}">Beide Seiten gleich</button><button class="opt" data-p="undo">Rückgängig</button><button class="opt" data-p="clear">Alles weg</button></div>`;
    h += sec('Vorschau', opts('adult', { 0: 'Jetzt', 1: 'Erwachsen' }, adult ? 1 : 0)); if (tab === 'fell' && cats.length > 1) h += `<div class="row"><button class="opt" data-kill>${killArmed ? 'Wirklich abgeben? Nochmal tippen' : 'Katze abgeben'}</button></div>`;
    $('pfoot').innerHTML = `<button class="go" data-done>${isNew ? 'Los geht’s' : 'Fertig'}</button>`;
  }
  const f = document.activeElement?.dataset, sel = f && Object.entries(f).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('');
  B.innerHTML = h; B.scrollTop = sc; B.querySelectorAll('#mem span').forEach((e, i) => e.textContent = `${S.mem[i].name}, ${S.mem[i].w} Wochen`); if ($('fade')) $('fade').textContent = killArmed ? 'Wirklich? Nochmal tippen' : `${c.data.name} sterben lassen`; if ($('nm')) $('nm').value = c.data.name; if (sel) $('panel').querySelector(sel)?.focus({ preventScroll: true });
}
let redo = false; const redesign = () => { redo = true; dirty(); };
function setColor(id, v) { if (id === 'paint') { brush.color = v; brush.erase = false; } else if (id === 'wall') { S.wall = v; room.setWall(v); dirty(); } else { cur().data.d[id] = v; redesign(); } }
$('panel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const q = b.dataset, c = cur(), d = c.data.d;
  if ('done' in q) return closePanel();
  if (q.tab) { tab = q.tab; $('body').scrollTop = 0; if (tab === 'malen') { c.yaw = -.25; } }
  if (q.pre) { const n = design(q.pre === '?' ? null : q.pre); if (q.pre === '?') { n.base = pick(COLORS); n.mark = pick(COLORS); n.pattern = pick(['tiger', 'flecken', 'siam', 'smoking', 'glueck', 'uni']); n.ears = pick(['spitz', 'rund', 'falt', 'luchs']); n.build = Math.random(); } c.data.d = { ...n, acc: d.acc, accColor: d.accColor, build: q.pre === '?' ? n.build : d.build }; redesign(); }
  if (q.c) setColor(b.parentElement.dataset.sw, q.c);
  if (q.v !== undefined) { const id = b.parentElement.dataset.opt; if (id === 'adult') adult = q.v === '1'; else if (id === 'speed') { S.speed = +q.v; dirty(); } else if (id === 'acc') { const ex = { hut: 'krone', krone: 'hut', schal: 'halsband', halsband: 'schal' }[q.v]; d.acc = d.acc.includes(q.v) ? d.acc.filter(a => a !== q.v) : [...d.acc.filter(a => a !== ex), q.v]; redesign(); } else { d[id] = id === 'fur' ? +q.v : q.v; redesign(); } }
  if (q.p === 'erase') brush.erase = !brush.erase; if (q.p === 'both') brush.both = !brush.both;
  if (q.p === 'undo') { const u = undo.pop(); if (u) { c.m.paint.set(u); c.m.compose(); savePaint(c); } }
  if (q.p === 'clear') { undo.push(c.m.paint.slice()); c.m.paint.fill(0); c.m.compose(); savePaint(c); }
  if (q.decor) { const k = q.decor; if (!S.own.includes(k)) { S.paws -= DECOR[k][1]; S.own.push(k); S.decor.push(k); blip(500, 1000, .2, .1); } else S.decor = S.decor.includes(k) ? S.decor.filter(a => a !== k) : [...S.decor, k]; showDecor(); dirty(); }
  if ('fade' in q) { if (!killArmed) { killArmed = true; return drawPanel(); } killArmed = false; closePanel(); S.food.n = 0; S.water = 0; c.fade = true; c.wishT = 0; return dirty(); }
  if ('kill' in q) { if (killArmed) { const i = S.sel; cats[i].m.dispose(); cats.splice(i, 1); S.cats.splice(i, 1); S.sel = 0; isNew = false; editing = false; return closePanel(); } killArmed = true; } else killArmed = false;
  drawPanel();
});
$('panel').addEventListener('input', e => { const t = e.target; if (t.id === 'nm') { cur().data.name = t.value; dirty(); } if (t.id === 'build') { cur().data.d.build = +t.value; redesign(); } if (t.id === 'br') brush.r = +t.value; if (t.type === 'color') { setColor(t.id.slice(4), t.value); t.closest('.row').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', false)); } });
$('room').onclick = () => { if (editing) closePanel(); setMode(''); killArmed = false; panelKind = 'room'; $('panel').hidden = false; showUI(false); drawPanel(); };
const showDecor = () => { for (const k in room.decor) room.decor[k].visible = S.decor.includes(k); };

/* ---------- Speichern: sofort im Browser, zusätzlich im Konto, wenn verfügbar ---------- */
let isDirty = false, lastLocal = 0, lastCloud = 0, cloud = null, busy = false; const dirty = () => { isDirty = true; };
function saveLocal() { if (!isDirty) return; isDirty = false; S.at = Date.now(); pending = true; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } }
let pending = false; const sent = {};
async function saveCloud() {
  if (!cloud || busy || !pending) return; busy = true; pending = false;
  try { const { cats: list, ...rest } = S; for (const c of list) { const j = JSON.stringify(c); if (sent[c.id] !== j) { await cloud.doc(c.id).set({ json: j }); sent[c.id] = j; } } await cloud.doc('main').set({ json: JSON.stringify({ ...rest, ids: list.map(c => c.id) }) }); for (const id in sent) if (!list.some(c => c.id === id)) { await cloud.doc(id).delete(); delete sent[id]; } } catch { pending = true; }
  busy = false;
}
async function connect() {
  try {
    const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
    const base = `data/users/${id}`, snap = await db.collection(base).get(); if (snap.metadata?.fromCache) return;
    const got = {}; for (const d of snap.docs) got[d.id] = JSON.parse(d.data().json);
    const store = { doc: k => db.doc(`${base}/${k}`) };
    if (got.main && got.main.at > at0) { const { ids, ...rest } = got.main, list = ids.map(k => got[k]).filter(Boolean); if (first && touched && list.length < 4) list.push(S.cats[0]); if (list.length) { S = { ...fresh(), ...rest, cats: list }; editing = false; setMode(''); $('panel').hidden = true; showUI(true); boot(); } }
    for (const k in got) if (k !== 'main') sent[k] = JSON.stringify(got[k]); cloud = store; pending = true; 
  } catch { }
}
let touched = false; addEventListener('pointerdown', () => touched = true, true);
addEventListener('visibilitychange', () => { if (document.hidden) { dirty(); saveLocal(); saveCloud(); } else if (S.at) away(); });
addEventListener('pagehide', () => { dirty(); saveLocal(); });
// Spiel geschlossen: ein voller Napf reicht etwa einen Tag, danach schwindet die Kraft über zwei weitere Tage.
function away() {
  const s = Math.max(0, (Date.now() - S.at) / 1000), DAY = 86400; if (s < 60) return; S.at = Date.now();
  for (const d of S.cats) { if (d.dead) continue; const n = d.needs, empty = Math.max(0, s - Math.min(n.hunger, n.durst) / 100 * DAY);
    for (const k in NEEDS) n[k] = k === 'energie' ? Math.min(100, n[k] + s / 90) : Math.max(0, n[k] - s / DAY * 100);
    d.hp = Math.max(0, (d.hp ?? 100) - empty / (2 * DAY) * 100); if (d.hp <= 0) d.dead = true; }
  dirty();
}

/* ---------- Zeit ---------- */
const WISH = { hunger: 'Ich habe Hunger!', durst: 'Ich habe Durst!', energie: 'Ich bin müde …', spass: 'Spielst du mit mir?', sauber: 'Mein Fell ist struppig.', liebe: 'Streichelst du mich?' };
// Ohne Futter oder Wasser schwindet die Kraft, versorgt kommt sie zurück.
function health(c, dt) {
  const d = c.data, n = d.needs, old = hp(c), no = (n.hunger <= 0) + (n.durst <= 0);
  if (no) d.hp = Math.max(0, old - dt / (no > 1 ? 300 : 480) * 100); else if (n.hunger > 12 && n.durst > 12) d.hp = Math.min(100, old + dt / 1.5); else return;
  const was = n.hunger <= 0 ? n.durst <= 0 ? 'Futter und Wasser' : 'Futter' : 'Wasser';
  if (old >= 95 && d.hp < 95) { toast(`${d.name} braucht dringend ${was}!`); meow(c); }
  if (old >= 50 && d.hp < 50) { toast(`${d.name} ist ganz schwach und schläft ein. Gib schnell ${was}!`); meow(c); if (mode === 'play' && c === cur()) setMode(''); if (!['eat', 'drink'].includes(c.st)) wander(c); }
  if (old < 50 && d.hp >= 50) toast(`${d.name} hat wieder Kraft. Gut gemacht!`);
  if (d.hp <= 0) { d.dead = true; dirty(); }
}
function farewell() {
  const i = cats.findIndex(c => c.data.dead); if (i < 0 || !$('bye').hidden || !$('panel').hidden) return;
  if (S.sel !== i) select(i); setMode(''); showUI(false); toastT = 0; $('toast').hidden = true; const d = cats[i].data;
  $('byet').textContent = `${d.name} ist gestorben`; $('byep').textContent = `${d.name} hatte zu lange kein Futter oder Wasser und ist friedlich eingeschlafen. Alter: ${weeks(d.g)} Wochen.`; $('bye').hidden = false; $('byeb').focus();
}
$('byeb').onclick = () => {
  const i = cats.findIndex(c => c.data.dead); $('bye').hidden = true; showUI(true); if (i < 0) return; const c = cats[i], d = c.data;
  room.puff('stern', pos(c, .4), 16, .2); [784, 659, 523].forEach((f, k) => setTimeout(() => blip(f, f, .5, .08), k * 260));
  S.mem = [...S.mem, { name: d.name, w: weeks(d.g), d: d.d }].slice(-20); c.m.dispose(); cats.splice(i, 1); S.cats.splice(i, 1); S.sel = 0; undo.length = 0;
  if (!cats.length) { const n = newCat(); S.cats.push(n); addCat(n, 0); drawCats(); openEditor(true); } else { drawCats(); hud(); } dirty();
};
function live(dt) {
  dt *= S.speed; for (const c of cats) { const d = c.data, n = d.needs; if ((editing && c === cur()) || d.dead) continue; health(c, c.fade ? dt / S.speed * 25 : dt); if (c.fade) { n.hunger = Math.max(0, n.hunger - dt / S.speed * 25); n.durst = Math.max(0, n.durst - dt / S.speed * 25); }
    const slow = c.st === 'sleep' ? .35 : 1; for (const k in NEEDS) if (!(k === 'energie' && c.st === 'sleep')) n[k] = Math.max(0, n[k] - dt / NEEDS[k] * 100 * slow * (k === 'sauber' && S.litter > 60 ? 2 : 1));
    const v = Object.values(n), avg = v.reduce((a, b) => a + b) / 6; if (d.g < 1 && avg > 40 && n.hunger > 12 && n.durst > 12) { const old = stageOf(d.g); d.g = Math.min(1, d.g + dt / GROW * clamp(avg / 70, .5, 1.2) * (c.st === 'sleep' ? 1.4 : 1)); const now = stageOf(d.g); if (now !== old) { S.paws += 20; room.puff('stern', pos(c, 1), 14, .22); c.m.happy = 1; meow(c, 1); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, f, .25, .1, 'triangle'), i * 110)); toast(`${d.name} ist gewachsen: ${now}! Du bekommst 20 Pfötchen.`); } } }
}
function bubble(dt) {
  const c = cur(), n = c.data.needs, el = $('say'); let k = Object.keys(NEEDS).sort((a, b) => n[a] - n[b])[0]; c.wishT -= dt; const show = n[k] < 38 && !editing && $('panel').hidden && !mode && (['idle', 'walk'].includes(c.st) || (c.st === 'sleep' && hp(c) < 50)) && c.wishT < 0;
  if (c.wishT < -5) c.wishT = rnd(5, 10); if (show && el.hidden) { el.textContent = hp(c) < 50 ? 'Mir geht es gar nicht gut …' : WISH[k]; meow(c); } el.hidden = !show; if (!show) return;
  const p = at(c).add(V(0, .42 * c.m.S.s * c.m.S.hs, 0)).project(cam), w = el.offsetWidth; el.style.transform = `translate(${clamp((p.x + 1) / 2 * W - w / 2, 8, W - w - 8)}px,${Math.max(70, (1 - p.y) / 2 * H - 52)}px)`;
}
function camera(dt) {
  const c = cur(), s = c.m.S.s, k = 1 - Math.exp(-dt * 3.5), asp = W / H, E = editing, dockH = E || !$('panel').hidden ? .02 : .16;
  const size = (E ? lerp(1.0, 2.5, s) : mode === 'play' ? 3 : lerp(2.15, 3.1, s)) * view.zoom * Math.max(1, (E ? 1.12 : 1.05) / asp) ** .85; // sichtbare Höhe
  view.size = (view.size ?? size) + (size - (view.size ?? size)) * k; const midx = E ? c.x : mode === 'play' ? lerp(c.x, toyP.x, .35) : c.x * .9, cy = Math.max(E ? .68 * s : .5 * s + .12, 0);
  view.tx += (midx - view.tx) * k; view.ty += (cy - view.size * dockH * .5 - view.ty) * k; view.tz += ((E || mode !== 'play' ? c.z : c.z * .5) - view.tz) * k;
  const flat = style.flat, az = flat ? 0 : E ? 0 : view.az, el = flat ? (E ? .05 : .2) : view.el, d = flat ? 8 : view.size / 2 / Math.tan(17 * Math.PI / 180);
  cam.position.set(view.tx + Math.sin(az) * Math.cos(el) * d, view.ty + Math.sin(el) * d, view.tz + Math.cos(az) * Math.cos(el) * d); if (!flat) cam.position.y = Math.max(cam.position.y, .12); cam.lookAt(view.tx, view.ty, view.tz);
  if (flat) { const h = view.size / 2; ortho.left = -h * asp; ortho.right = h * asp; ortho.top = h; ortho.bottom = -h; } else persp.aspect = asp; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
let prev = 0, clock = 0, dark = 0, slow = 0, q = 11, hudT = 0;
function step(dt) {
  clock += dt; if (redo) { redo = false; const c = cur(); c.m.setDesign(c.data.d); applyStyle(c.m.root); }
  live(dt); farewell(); toyTick(dt, clock); for (const c of cats) { behave(c, dt); c.rub = Math.max(0, (c.rub || 0) - dt); c.m.maxShells = c === cur() ? q : Math.min(q, 6); }
  camera(dt); room.tick(dt, clock); room.setFood(S.food.t, S.food.n); room.setWater(S.water); room.setLitter(S.litter);
  const hr = new Date().getHours(), night = hr < 7 || hr >= 20; dark += ((['sleep', 'dead'].includes(cur().st) && !editing ? .72 : 0) - dark) * (1 - Math.exp(-dt * 1.5)); room.light(dark, night);
  setPurr(cats.some(c => c.rub > 0) ? .22 : cur().st === 'sleep' && hp(cur()) >= 50 ? .05 : 0);
  bubble(dt); if (toastT > 0 && (toastT -= dt) <= 0) $('toast').hidden = true; if ((hudT -= dt) < 0) { hudT = .3; hud(); }
}
function frame(t) {
  requestAnimationFrame(frame); const raw = (t - prev) / 1000, dt = Math.min(.05, raw || .016); prev = t; step(dt); ren.render(scene, cam);
  if (raw > .036 && raw < .5) slow++; else slow = Math.max(0, slow - .5); if (slow > 40) { slow = 0; if (q > 5) q -= 3; else if (pxr > 1) { pxr = Math.max(1, pxr - .5); ren.setPixelRatio(pxr); ren.setSize(W, H, false); } }
  const now = Date.now(); if (now - lastLocal > 5000) { lastLocal = now; dirty(); saveLocal(); } if (now - lastCloud > 30000 && cloud) { lastCloud = now; saveCloud(); }
}
function boot() { if (S.at) away(); style.flat = S.flat; cam = S.flat ? ortho : persp; $('dim').setAttribute('aria-pressed', S.flat); rebuildCats(); applyStyle(scene); room.setWall(S.wall); showDecor(); sndIcon(); drawCats(); hud(); }
boot(); if (first) openEditor(true); $('load').hidden = true; requestAnimationFrame(frame); connect();
window.katzen = { get S() { return S; }, get cats() { return cats; }, step, act, order, view, setMode, draw: () => ren.render(scene, cam) };
}

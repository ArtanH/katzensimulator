// Die Katze: ein Gitter aus "Schläuchen" (Körper, Beine, Schwanz) plus Kopf und Ohren.
// Alles wird pro Bild auf der CPU verformt; Fell entsteht durch Schalen über derselben Form.
'use strict';
const TX = 512, OUT = '#2a1a33';
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

/* ---------- Stil: jedes Objekt hat ein 3D- und ein 2D-Material ---------- */
const style = { flat: false };
const ramp = new THREE.DataTexture(new Uint8Array([175, 175, 175, 255, 225, 225, 225, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
function outlineMat(w) {
  const m = new THREE.MeshBasicMaterial({ color: OUT, side: THREE.BackSide });
  m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position+normal*${w.toFixed(4)};`); };
  m.customProgramCacheKey = () => 'ol' + w; return m;
}
const OLM = { thin: outlineMat(.009), mid: outlineMat(.016) };
function mk(geo, color, o = {}) {
  const p = { color: o.map ? '#ffffff' : color, map: o.map || null, side: o.side || THREE.FrontSide, transparent: !!o.alpha, opacity: o.alpha || 1 };
  const m3 = o.glow ? new THREE.MeshBasicMaterial(p) : new THREE.MeshStandardMaterial({ ...p, roughness: o.rough ?? .8, metalness: o.metal || 0 });
  const m2 = o.glow ? m3 : new THREE.MeshToonMaterial({ ...p, gradientMap: ramp });
  const m = new THREE.Mesh(geo, style.flat ? m2 : m3);
  m.userData = { m3, m2 };
  m.castShadow = !o.noCast && !o.alpha && !o.glow; m.receiveShadow = !o.glow;
  if (o.pos) m.position.set(...o.pos); if (o.rot) m.rotation.set(...o.rot); if (o.scale) m.scale.set(...o.scale);
  if (o.ol !== 0) { const l = new THREE.Mesh(geo, OLM[o.ol || 'mid']); l.visible = style.flat; l.raycast = () => { }; m.userData.ol = l; m.add(l); }
  if (o.to) o.to.add(m);
  return m;
}
function applyStyle(root) {
  root.traverse(o => { const u = o.userData; if (u.m3) { o.material = style.flat ? u.m2 : u.m3; if (u.ol) u.ol.visible = style.flat; } });
}

/* ---------- Rauschen ---------- */
const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let a = x - X, b = y - Y, c = z - Z;
  a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); c = c * c * (3 - 2 * c);
  return lerp(lerp(lerp(hash3(X, Y, Z), hash3(X + 1, Y, Z), a), lerp(hash3(X, Y + 1, Z), hash3(X + 1, Y + 1, Z), a), b),
    lerp(lerp(hash3(X, Y, Z + 1), hash3(X + 1, Y, Z + 1), a), lerp(hash3(X, Y + 1, Z + 1), hash3(X + 1, Y + 1, Z + 1), a), b), c);
}

/* ---------- Teile und ihre Plätze in der Felltextur ---------- */
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const cap = (from, to, n) => range(n, t => lerp(from, to, Math.sin(t * Math.PI / 2)));
const PARTS = [
  { n: 'body', nv: 26, rect: [0, 0, 512, 200], ts: [0, .02, .07, .16, .3, .5, .75, ...range(22, t => 1 + 3 * t)] },
  { n: 'head', nv: 32, rect: [0, 200, 300, 200], ts: range(30, t => t) },
  { n: 'earL', nv: 14, rect: [300, 300, 106, 100], ts: [...range(9, t => 2 * t * .85), 1.82, 1.92, 1.98, 2] },
  { n: 'earR', nv: 14, rect: [406, 300, 106, 100], ts: [...range(9, t => 2 * t * .85), 1.82, 1.92, 1.98, 2] },
  ...['FL', 'FR', 'BL', 'BR'].map((n, i) => ({ n, nv: 14, rect: [128 * i, 400, 128, 112], ts: [...range(16, t => 3.4 * t), ...cap(3.5, 4, 6)] })),
  { n: 'tail', nv: 12, rect: [300, 200, 212, 100], ts: [...range(18, t => 4.6 * t), ...cap(4.68, 5, 5)] },
];
let NV = 0; const IDX = [];
for (const p of PARTS) {
  p.off = NV; p.nu = p.ts.length; const w = p.nv + 1;
  for (let i = 0; i < p.nu - 1; i++) for (let j = 0; j < p.nv; j++) { const a = p.off + i * w + j, b = a + w; IDX.push(a, b, a + 1, b, b + 1, a + 1); }
  NV += p.nu * w;
}
const UV = new Float32Array(NV * 2);
for (const p of PARTS) { const [x, y, w, h] = p.rect; let k = p.off * 2;
  for (let i = 0; i < p.nu; i++) for (let j = 0; j <= p.nv; j++) { UV[k++] = (x + 3 + (w - 6) * i / (p.nu - 1)) / TX; UV[k++] = (y + 3 + (h - 6) * j / p.nv) / TX; } }

const knot = (ks, t) => { for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) { const a = ks[i - 1], b = ks[i], s = clamp((t - a[0]) / (b[0] - a[0])); return lerp(a[1], b[1], s * s * (3 - 2 * s) * .5 + s * .5); } return ks[ks.length - 1][1]; };
const roundEnd = (t, end, len) => t > end - len ? Math.sqrt(Math.max(0, 1 - ((t - end + len) / len) ** 2)) : 1;
const RBODY = [[0, 0], [.02, .055], [.07, .1], [.16, .145], [.3, .185], [.5, .215], [1, .245], [2, .25], [3, .235], [3.5, .18], [4, .13]];
const RFRONT = [[0, .13], [1, .083], [2, .058], [3, .068], [4, .066]], RBACK = [[0, .19], [1, .13], [2, .058], [3, .066], [4, .066]];

function spline(P, t, out) {
  const n = P.length - 1, i = Math.min(n - 1, Math.floor(t)), f = t - i;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], f2 = f * f, f3 = f2 * f;
  const g = k => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f3);
  return out.set(g('x'), g('y'), g('z'));
}
const _c = [], _T = V(), _S = V(), _U = V();
function loft(part, P, rad, pos, nor, sy = 1, sz = 1, side0) {
  const { ts, nu, nv } = part; let k = part.off * 3; const r = [];
  for (let i = 0; i < nu; i++) { spline(P, ts[i], _c[i] || (_c[i] = V())); r[i] = rad(ts[i]); }
  _S.copy(side0 || V(0, 0, 1));
  for (let i = 0; i < nu; i++) {
    const a = _c[Math.max(0, i - 1)], b = _c[Math.min(nu - 1, i + 1)], c = _c[i];
    _T.subVectors(b, a); const ds = Math.max(_T.length(), 1e-4); _T.divideScalar(ds);
    _S.addScaledVector(_T, -_S.dot(_T)); if (_S.lengthSq() < 1e-6) _S.set(0, 0, 1); _S.normalize(); _U.crossVectors(_S, _T);
    const sl = clamp((r[Math.min(nu - 1, i + 1)] - r[Math.max(0, i - 1)]) / ds, -4, 4);
    for (let j = 0; j <= nv; j++) {
      const an = -Math.PI / 2 + j / nv * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an), A = ca * r[i] * sz, B = sa * r[i] * sy;
      const na = ca / sz, nb = sa / sy; let nx = _S.x * na + _U.x * nb - _T.x * sl, ny = _S.y * na + _U.y * nb - _T.y * sl, nz = _S.z * na + _U.z * nb - _T.z * sl;
      const l = Math.hypot(nx, ny, nz) || 1;
      pos[k] = c.x + _S.x * A + _U.x * B; pos[k + 1] = c.y + _S.y * A + _U.y * B; pos[k + 2] = c.z + _S.z * A + _U.z * B;
      nor[k] = nx / l; nor[k + 1] = ny / l; nor[k + 2] = nz / l; k += 3;
    }
  }
}

/* ---------- Kopf ---------- */
function headPoint(d) {
  const ang = (x, y, z) => Math.acos(clamp(d.x * x + d.y * y + d.z * z, -1, 1));
  const p = V(d.x * .225, d.y * .222, d.z * .262);
  p.x += .072 * Math.exp(-((ang(.94, -.34, 0) / .36) ** 2));
  const ch = Math.exp(-((ang(.35, -.38, Math.sign(d.z) * .85) / .5) ** 2)); p.z += Math.sign(d.z) * .02 * ch; p.y -= .012 * ch;
  if (d.y < -.4) p.y += .03 * (-.4 - d.y) / .6;
  return p;
}
const dir = (x, y, z) => V(x, y, z).normalize();
const EYE = s => dir(.8, .13, .5 * s), NOSE = dir(.985, -.13, 0);
const HEAD = (() => {
  const p = PARTS[1], g = new THREE.BufferGeometry(), a = [], ix = [], w = p.nv + 1;
  for (let i = 0; i < p.nu; i++) for (let j = 0; j < w; j++) {
    const th = Math.PI * (1 - i / (p.nu - 1)), an = -Math.PI / 2 + j / p.nv * Math.PI * 2, s = Math.sin(th);
    const v = headPoint(V(Math.cos(th), s * Math.sin(an), s * Math.cos(an))); a.push(v.x, v.y, v.z);
    if (i < p.nu - 1 && j < p.nv) { const q = i * w + j; ix.push(q, q + w, q + 1, q + w, q + w + 1, q + 1); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal; // Naht glätten
  for (let i = 0; i < p.nu; i++) { const q = i * w, e = q + p.nv, v = V(n.getX(q) + n.getX(e), n.getY(q) + n.getY(e), 0).normalize(); n.setXYZ(q, v.x, v.y, v.z); n.setXYZ(e, v.x, v.y, v.z); }
  for (let j = 0; j < w; j++) { n.setXYZ(j, -1, 0, 0); n.setXYZ((p.nu - 1) * w + j, 1, 0, 0); }
  return { p: a, n: n.array };
})();
const FL = new Float32Array(NV).fill(1); // Felllänge je Punkt
{ const pts = [[headPoint(EYE(1)), .085], [headPoint(EYE(-1)), .085], [headPoint(NOSE), .035], [headPoint(dir(.93, -.36, 0)), .05]], p = PARTS[1];
  for (let i = 0; i < p.nu * (p.nv + 1); i++) { const v = V(HEAD.p[i * 3], HEAD.p[i * 3 + 1], HEAD.p[i * 3 + 2]); let f = 1; for (const [q, r] of pts) f = Math.min(f, smooth(r * .8, r * 2.1, q.distanceTo(v))); FL[p.off + i] = f * (v.x > .08 ? .55 : .9); }
  for (const [k, f] of [[2, .3], [3, .3], [4, .6], [5, .6], [6, .7], [7, .7], [8, 1.25]]) { const q = PARTS[k]; for (let i = 0; i < q.nu; i++) for (let j = 0; j <= q.nv; j++) FL[q.off + i * (q.nv + 1) + j] = k > 3 && k < 8 ? f * lerp(1.2, .35, i / q.nu) : f; } }

/* ---------- Posen ---------- */
// h Hüfte, s Schulter, n Kopf, hp Kopfneigung, ar Buckel, mz Rückenkrümmung, f Vorderpfoten, b Hinterpfoten, pw gehobene Pfote, t Schwanz
const POSES = {
  stand: { hx: -.48, hy: .66, hz: 0, sx: .36, sy: .66, sz: 0, nx: .68, ny: 1.0, nz: 0, hp: 0, ar: .02, mz: 0, fx: .37, fz: .11, bx: -.52, bz: .12, pw: 0, tl: .5, tc: .28, tw: 0, sn: 0 },
  sit: { hx: -.3, hy: .27, hz: 0, sx: .1, sy: .66, sz: 0, nx: .27, ny: 1.1, nz: 0, hp: 0, ar: .0, mz: 0, fx: .24, fz: .09, bx: -.02, bz: .19, pw: 0, tl: -.25, tc: .1, tw: .45, sn: 0 },
  groom: { hx: -.3, hy: .27, hz: 0, sx: .1, sy: .62, sz: 0, nx: .32, ny: .93, nz: .02, hp: -.55, ar: 0, mz: 0, fx: .24, fz: .09, bx: -.02, bz: .19, pw: 1, tl: -.25, tc: .1, tw: .45, sn: 0 },
  lie: { hx: -.45, hy: .23, hz: 0, sx: .28, sy: .27, sz: 0, nx: .56, ny: .62, nz: 0, hp: 0, ar: .03, mz: 0, fx: .6, fz: .12, bx: -.2, bz: .22, pw: 0, tl: -.2, tc: .05, tw: .3, sn: 0 },
  sleep: { hx: -.27, hy: .22, hz: 0, sx: .27, sy: .21, sz: .04, nx: .2, ny: .2, nz: .47, hp: -.15, ar: .03, mz: -.17, fx: .12, fz: .3, bx: -.05, bz: .3, pw: 0, tl: -.3, tc: 0, tw: .62, sn: 1 },
  eat: { hx: -.48, hy: .64, hz: 0, sx: .36, sy: .5, sz: 0, nx: .72, ny: .36, nz: 0, hp: -.75, ar: .03, mz: 0, fx: .42, fz: .13, bx: -.5, bz: .12, pw: 0, tl: .1, tc: .2, tw: .06, sn: 0 },
  crouch: { hx: -.45, hy: .52, hz: 0, sx: .34, sy: .33, sz: 0, nx: .7, ny: .47, nz: 0, hp: .1, ar: .02, mz: 0, fx: .5, fz: .13, bx: -.35, bz: .15, pw: 0, tl: .2, tc: .1, tw: 0, sn: 0 },
  jump: { hx: -.5, hy: .6, hz: 0, sx: .38, sy: .7, sz: 0, nx: .74, ny: .95, nz: 0, hp: -.1, ar: .02, mz: 0, fx: .86, fz: .1, bx: -.85, bz: .1, pw: 0, tl: .3, tc: .05, tw: 0, sn: 0 },
  box: { hx: -.4, hy: .42, hz: 0, sx: .3, sy: .62, sz: 0, nx: .55, ny: 1.0, nz: 0, hp: 0, ar: .05, mz: 0, fx: .3, fz: .1, bx: -.25, bz: .17, pw: 0, tl: .9, tc: .1, tw: 0, sn: 0 },
};
const shape = g => ({ s: lerp(.44, 1, g), hs: lerp(1.42, 1, g), lg: lerp(.74, 1, g), bl: lerp(.8, 1, g), tl: lerp(.62, 1, g), fat: lerp(1.0, 1, g), eye: lerp(1.2, 1, g) });

function eyeTex(color, pupil = .4) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#1b1020'; x.fillRect(0, 0, 128, 128);
  const g = x.createRadialGradient(64, 78, 6, 64, 64, 58); const [r, gg, b] = hex(color), l = k => `rgb(${[r, gg, b].map(v => clamp(v * k + (k > 1 ? 40 : 0), 0, 255) | 0)})`;
  g.addColorStop(0, l(1.25)); g.addColorStop(.6, l(1)); g.addColorStop(1, l(.5)); x.fillStyle = g; x.beginPath(); x.arc(64, 64, 57, 0, 7); x.fill();
  x.fillStyle = '#140b18'; x.beginPath(); x.ellipse(64, 64, 57 * pupil, 43, 0, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.ellipse(47, 42, 13, 15, 0, 0, 7); x.fill(); x.globalAlpha = .75; x.beginPath(); x.arc(82, 86, 7, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const eyeGeo = (() => { const g = new THREE.SphereGeometry(.068, 24, 18), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, .5 - p.getZ(i) / .136, .5 + p.getY(i) / .136); return g; })();

/* ---------- Fell-Material ---------- */
function furMat(map, h, U) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: .92 });
  const uh = { value: h };
  m.onBeforeCompile = s => {
    s.uniforms.uH = uh; s.uniforms.uLen = U.len;
    s.vertexShader = 'attribute vec3 rest;attribute float fl;uniform float uH,uLen;varying vec3 vR;varying float vF;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=rest;vF=fl;{float q=uH*uLen*fl;transformed+=normal*q;transformed.y-=q*uH*.35;transformed.x-=q*uH*.4;}');
    s.fragmentShader = `uniform float uH;varying vec3 vR;varying float vF;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}\n` + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
if(uH>0.){if(vF<.06)discard;vec3 q=vR*92.;float r=h3(floor(q));float ln=.4+.6*r;if(uH>ln||length(fract(q)-.5)>.72*(1.-uH/ln)+.12)discard;diffuseColor.rgb*=.94+.12*r;}
diffuseColor.rgb*=mix(1.,.6+.5*uH,clamp(vF*1.5,0.,1.));`);
  };
  m.customProgramCacheKey = () => 'fur'; return m;
}

/* ---------- Muster ---------- */
function patternAt(d, x, y, z, part, u, C) { // -> Mischung [Markierung, Weiß]
  const hx = x - .68, hy = y - 1, az = Math.abs(z), n = noise(x * 5 + 9, y * 5, z * 5 + 3), sd = d.seed || 0;
  let mark = 0, white = 0; const leg = part > 3 && part < 8, ear = part === 2 || part === 3;
  const muzzle = part === 1 ? smooth(.34, .2, Math.hypot((hx - .26) * 1, (hy + .11) * 1.5, z * 1.35)) : 0;
  switch (d.pattern) {
    case 'tiger': {
      if (part === 0) mark = smooth(.15, .55, Math.sin(x * 27 + n * 5 + az * 5)) * smooth(.45, .62, y) * .95 + smooth(.05, .02, az) * smooth(.75, .82, y) * smooth(.5, .3, x);
      else if (part === 1) mark = Math.max(smooth(.35, .75, Math.sin(az * 52 + 1.6)) * smooth(.07, .13, hy) * smooth(-.16, 0, hx), smooth(.3, .7, Math.sin(hy * 46 + hx * 12)) * smooth(.17, .22, az) * smooth(.14, .02, hx));
      else if (leg) mark = smooth(.3, .7, Math.sin(y * 40 + n * 3)) * smooth(.1, .18, y);
      else if (part === 8) mark = Math.max(smooth(.1, .5, Math.sin(u * 38)), smooth(.86, .9, u)); else mark = .35;
      white = Math.max(muzzle * .8, part === 0 ? smooth(.5, .43, y) * .6 : 0); break; }
    case 'flecken': { const q = noise(x * 11 + sd, y * 11, z * 11 + sd) ; mark = smooth(.6, .66, q); if (ear) mark = .5; if (part === 8) mark = Math.max(mark, smooth(.8, .84, u)); white = Math.max(muzzle * .7, part === 0 ? smooth(.48, .42, y) * .6 : 0); break; }
    case 'siam': mark = ear ? 1 : part === 8 ? smooth(0, .3, u) : leg ? smooth(.42, .12, y) : part === 1 ? smooth(.32, .12, Math.hypot(hx - .22, (hy + .02) * 1.1, z * .95)) : 0; break;
    case 'smoking': {
      const wob = (n - .5) * .1;
      white = part === 1 ? Math.max(smooth(.2, .17, Math.hypot((hx - .26) * .8, (hy + .12) * 1.15, z) + wob), smooth(.03, .02, az + (hy + .05) * .16) * smooth(-.05, .02, hx)) : part === 0 ? Math.max(smooth(.5, .47, y + wob - x * .06), smooth(.4, .46, x + wob * .5 - y * .1 + .1 - az * .9)) : leg ? smooth(.19, .16, y + wob) : part === 8 ? smooth(.88, .91, u) : 0; break; }
    case 'glueck': { const q = noise(x * 3.6 + sd, y * 3.6 + 7, z * 3.6 + sd), w = noise(x * 3.1 + 31 + sd, y * 3.1, z * 3.1 + 11); mark = smooth(.52, .55, q); white = Math.max(smooth(.55, .58, w), muzzle, leg ? smooth(.26, .22, y) : 0, part === 0 ? smooth(.5, .46, y) : 0); if (ear) { white = 0; mark = part === 2 ? 1 : 0; } if (part === 8) white = 0; break; }
    default: white = 0;
  }
  const sh = .95 + n * .1; for (let k = 0; k < 3; k++) C[k] = lerp(lerp(d.base[k], d.mark[k], clamp(mark)), d.white[k], clamp(white)) * sh;
}

/* ---------- Katze ---------- */
class Cat3 {
  constructor(design, shells = 10) {
    this.root = new THREE.Group(); this.pose = { ...POSES.stand }; this.goal = POSES.stand;
    this.g = 1; this.head = { yaw: 0, pitch: 0, roll: 0 }; this.look = { yaw: 0, pitch: 0 }; this.open = 1; this.phase = 0; this.walk = 0; this.time = Math.random() * 9; this.blink = 2; this.jumpY = 0; this.happy = 0; this.wiggle = 0;
    const g = this.geo = new THREE.BufferGeometry(), attr = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(NV * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a.array; };
    this.P = attr('position', 3); this.N = attr('normal', 3); this.R = attr('rest', 3);
    g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('fl', new THREE.BufferAttribute(FL, 1)); g.setIndex(IDX);
    g.boundingSphere = new THREE.Sphere(V(0, .5, 0), 3);
    this.tex = new THREE.DataTexture(new Uint8Array(TX * TX * 4).fill(255), TX, TX); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.coat = new Uint8ClampedArray(TX * TX * 4); this.paint = new Uint8ClampedArray(TX * TX * 4);
    this.tp = new Float32Array(TX * TX * 3); this.tpart = new Int8Array(TX * TX).fill(-1); this.tu = new Float32Array(TX * TX);
    this.U = { len: { value: .05 } };
    const m3 = furMat(this.tex, 0, this.U), m2 = new THREE.MeshToonMaterial({ map: this.tex, gradientMap: ramp });
    this.skin = new THREE.Mesh(g, style.flat ? m2 : m3); this.skin.userData = { m3, m2 }; this.skin.castShadow = this.skin.receiveShadow = true;
    const ol = this.skin.userData.ol = new THREE.Mesh(g, OLM.mid); ol.visible = style.flat; ol.raycast = () => { }; this.skin.add(ol);
    this.root.add(this.skin); this.shells = []; for (let i = 1; i <= shells; i++) { const s = new THREE.Mesh(g, furMat(this.tex, i / shells, this.U)); s.raycast = () => { }; s.receiveShadow = true; this.shells.push(s); this.root.add(s); }
    this.root.traverse(o => o.frustumCulled = false);
    this.hg = new THREE.Group(); this.root.add(this.hg); this.eyes = []; this.lids = [];
    for (const s of [1, -1]) {
      const d = EYE(s), p = headPoint(d), e = new THREE.Group(); e.position.copy(p).addScaledVector(d, -.014);
      e.quaternion.setFromUnitVectors(V(1, 0, 0), dir(.86, .06, .42 * s));
      const b = mk(eyeGeo, '#fff', { to: e, rough: .12, scale: [.42, 1, 1], ol: 'thin', map: eyeTex('#66bb55'), noCast: 1 }); e.userData.ball = b; this.hg.add(e); this.eyes.push(e);
      const cv = new THREE.CatmullRomCurve3([-1, -.5, 0, .5, 1].map(t => V(.035 - t * t * .012, -.018 * (1 - t * t) + .004, t * .058)));
      const lid = mk(new THREE.TubeGeometry(cv, 12, .0075, 6), '#2a1a22', { to: this.hg, ol: 0, noCast: 1 }); lid.position.copy(e.position); lid.quaternion.copy(e.quaternion); this.lids.push(lid);
    }
    const np = headPoint(NOSE);
    this.nose = mk(new THREE.SphereGeometry(.03, 16, 12), '#e88a96', { to: this.hg, pos: [np.x + .002, np.y + .006, 0], scale: [.62, .72, 1.05], rough: .35, ol: 0, noCast: 1 });
    const mo = [[.985, -.21, 0], [.97, -.3, 0], [.94, -.37, .06], [.91, -.36, .14], [.89, -.31, .19]].map(q => headPoint(dir(...q)).multiplyScalar(1.012));
    for (const s of [1, -1]) mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mo.map(v => V(v.x, v.y, v.z * s))), 16, .0052, 5), '#3a2230', { to: this.hg, ol: 0, noCast: 1 });
    this.whisk = []; for (const s of [1, -1]) for (let i = 0; i < 3; i++) {
      const a = V(.235, -.085 - i * .012, .085 * s), b = V(.2, -.05 - i * .035, .27 * s), c = V(.1, -.05 - i * .065, .43 * s);
      this.whisk.push(mk(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, b, c]), 10, .0022, 4), '#fff', { to: this.hg, ol: 0, noCast: 1 }));
    }
    this.inner = [new THREE.Group(), new THREE.Group()].map(q => { this.hg.add(q); return q; });
    this.collar = new THREE.Group(); this.root.add(this.collar); this.hat = new THREE.Group(); this.hg.add(this.hat);
    this.setDesign(design);
  }
  setDesign(d) {
    this.d = d; this.bake = { pattern: d.pattern, seed: d.seed, base: hex(d.base), mark: hex(d.mark), white: hex(d.white) };
    this.U.len.value = [.028, .05, .085][d.fur];
    const save = [this.pose, this.g, this.root.scale.x], hd = this.head; this.pose = { ...POSES.stand }; this.g = 1; this.head = { yaw: 0, pitch: 0, roll: 0 }; const w = this.walk, tt = this.time; this.walk = 0; this.time = 0;
    this.solve(true); this.R.set(this.P); this.geo.attributes.rest.needsUpdate = true;
    [this.pose, this.g] = save; this.head = hd; this.walk = w; this.time = tt;
    this.mapTexels(); this.recoat();
    for (const e of this.eyes) { const b = e.userData.ball, t = eyeTex(d.eyes); for (const m of [b.userData.m3, b.userData.m2]) { m.map?.dispose(); m.map = t; } }
    const dk = (hex(d.base)[0] + hex(d.base)[1]) / 2 < 90; for (const n of [this.nose]) for (const m of [n.userData.m3, n.userData.m2]) m.color.set(dk && d.pattern !== 'smoking' ? '#7d4f5c' : '#e88a96');
    this.ears(); this.dress(); this.solve();
  }
  mapTexels() {
    PARTS.forEach((p, pi) => { const [X, Y, W, H] = p.rect, w = p.nv + 1, R = this.R;
      for (let y = 0; y < H; y++) { const fv = clamp((y + .5 - 3) / (H - 6)) * p.nv, j = Math.min(p.nv - 1, fv | 0), b = fv - j;
        for (let x = 0; x < W; x++) { const u = clamp((x + .5 - 3) / (W - 6)), fu = u * (p.nu - 1), i = Math.min(p.nu - 2, fu | 0), a = fu - i, q = (p.off + i * w + j) * 3, k = (Y + y) * TX + X + x;
          this.tpart[k] = pi; this.tu[k] = u;
          for (let c = 0; c < 3; c++) this.tp[k * 3 + c] = lerp(lerp(R[q + c], R[q + w * 3 + c], a), lerp(R[q + 3 + c], R[q + w * 3 + 3 + c], a), b); } } });
  }
  recoat() { const C = [0, 0, 0], T = this.tp, o = this.coat;
    for (let k = 0; k < TX * TX; k++) if (this.tpart[k] >= 0) { patternAt(this.bake, T[k * 3], T[k * 3 + 1], T[k * 3 + 2], this.tpart[k], this.tu[k], C); o[k * 4] = C[0]; o[k * 4 + 1] = C[1]; o[k * 4 + 2] = C[2]; }
    this.compose(); }
  put(k) { const i = k * 4, a = this.paint[i + 3] / 255, t = this.tex.image.data; for (let c = 0; c < 3; c++) t[i + c] = this.coat[i + c] * (1 - a) + this.paint[i + c] * a; }
  compose() { for (let k = 0; k < TX * TX; k++) this.put(k); this.tex.needsUpdate = true; }
  restAt(uv) { const k = (clamp(uv.y * TX | 0, 0, 511) * TX + clamp(uv.x * TX | 0, 0, 511)) * 3; return V(this.tp[k], this.tp[k + 1], this.tp[k + 2]); }
  dab(p, r, color, both) { // Pinsel wirkt nach Abstand am Körper, daher keine Nähte
    const c = color && hex(color), T = this.tp, A = this.paint, soft = Math.min(.012, r * .4);
    for (let k = 0, i = 0; k < TX * TX; k++, i += 3) {
      const dx = T[i] - p.x, dy = T[i + 1] - p.y; if (dx > r || dx < -r || dy > r || dy < -r || this.tpart[k] < 0) continue;
      let dz = T[i + 2] - p.z; if (both) dz = Math.min(Math.abs(dz), Math.abs(T[i + 2] + p.z));
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d > r) continue;
      const w = clamp((r - d) / soft), q = k * 4;
      if (c) { const a = A[q + 3] / 255, na = a + (1 - a) * w; for (let e = 0; e < 3; e++) A[q + e] = na ? (A[q + e] * a * (1 - w) + c[e] * w) / (a * (1 - w) + w) : 0; A[q + 3] = na * 255; } else A[q + 3] *= 1 - w;
      this.put(k);
    }
    this.tex.needsUpdate = true;
  }
  earSpine(s, k = 1) {
    const e = this.d.ears, b = V(-.02, .15, .15 * s), tip = { spitz: [-.015, .235, .055], rund: [-.01, .175, .04], falt: [.13, .1, .05], luchs: [-.02, .3, .07] }[e], mid = { spitz: [0, .12, .025], rund: [0, .1, .02], falt: [.015, .115, .03], luchs: [0, .15, .03] }[e];
    return [b, V(b.x + mid[0] * k, b.y + mid[1] * k, b.z + mid[2] * s * k), V(b.x + tip[0] * k, b.y + tip[1] * k, b.z + tip[2] * s * k)];
  }
  earR(t) { const e = this.d.ears; return e === 'rund' ? .108 * Math.sqrt(Math.max(0, 1 - (t / 2) ** 3)) : .108 * Math.max(0, 1 - (t / 2) ** 1.25) + (t < 1.98 ? .006 : 0); }
  ears() {
    this.inner.forEach((g, i) => { g.clear(); const s = i ? -1 : 1, part = PARTS[2], geo = new THREE.BufferGeometry(), n = part.nu * (part.nv + 1), p = new Float32Array(NV * 3), q = new Float32Array(NV * 3);
      const S = this.earSpine(s, .84).map(v => v.add(V(.021, .012, 0))); loft(part, S, t => this.earR(t) * .7, p, q, .3, 1);
      geo.setAttribute('position', new THREE.BufferAttribute(p.slice(part.off * 3, (part.off + n) * 3), 3)); geo.setAttribute('normal', new THREE.BufferAttribute(q.slice(part.off * 3, (part.off + n) * 3), 3));
      geo.setIndex(IDX.filter(v => v >= part.off && v < part.off + n).map(v => v - part.off)); mk(geo, '#f0a3a6', { to: g, ol: 0, noCast: 1 }); });
  }
  dress() {
    const d = this.d, c = d.accColor, A = d.acc || []; this.collar.clear(); this.hat.clear();
    if (A.includes('halsband')) { mk(new THREE.TorusGeometry(.2, .02, 10, 36), c, { to: this.collar, rough: .4, scale: [.94, 1.06, 1.4] }); mk(new THREE.SphereGeometry(.036, 16, 12), '#f7c948', { to: this.collar, pos: [0, -.235, .03], metal: .5, rough: .3 }); }
    if (A.includes('schal')) { mk(new THREE.TorusGeometry(.215, .055, 12, 36), c, { to: this.collar, scale: [.94, 1.04, 1.2] }); mk(new THREE.CapsuleGeometry(.045, .2, 6, 12), c, { to: this.collar, pos: [.1, -.29, .07], rot: [.1, 0, .25], scale: [1, 1, .5] }); }
    if (A.includes('schleife')) { const g = new THREE.Group(); g.position.set(.06, .235, .1); g.rotation.set(.35, 0, 0); this.hat.add(g); for (const s of [1, -1]) mk(new THREE.SphereGeometry(.06, 16, 12), c, { to: g, pos: [.01, 0, .06 * s], scale: [.45, .85, 1.05], rot: [.35 * s, 0, 0] }); mk(new THREE.SphereGeometry(.027, 12, 10), c, { to: g, pos: [.025, 0, 0] }); }
    if (A.includes('hut')) { mk(new THREE.ConeGeometry(.1, .25, 28), c, { to: this.hat, pos: [-.01, .335, 0], rot: [0, 0, .06] }); mk(new THREE.SphereGeometry(.035, 14, 10), '#ffffff', { to: this.hat, pos: [-.018, .465, 0] }); }
    if (A.includes('krone')) { mk(new THREE.CylinderGeometry(.105, .092, .05, 28, 1, true), '#f7c948', { to: this.hat, pos: [-.01, .25, 0], metal: .55, rough: .3, side: THREE.DoubleSide, ol: 0 }); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.283; mk(new THREE.ConeGeometry(.032, .075, 4), '#f7c948', { to: this.hat, pos: [-.01 + Math.cos(a) * .1, .305, Math.sin(a) * .1], metal: .55, rough: .3 }); mk(new THREE.SphereGeometry(.013, 8, 8), c, { to: this.hat, pos: [-.01 + Math.cos(a) * .106, .252, Math.sin(a) * .106], ol: 0 }); } }
    if (A.includes('brille')) { for (const s of [1, -1]) { const e = this.eyes[s > 0 ? 0 : 1], t = mk(new THREE.TorusGeometry(.086, .011, 8, 32), c, { to: this.hat, ol: 0 }); t.position.copy(e.position).add(V(.052, 0, .012 * s)); t.rotation.set(0, Math.PI / 2 - .3 * s, 0); } mk(new THREE.CylinderGeometry(.009, .009, .075, 8), c, { to: this.hat, pos: [.262, .04, 0], rot: [Math.PI / 2, 0, 0], ol: 0 }); }
  }
  solve(rest) {
    const p = this.pose, S = shape(this.g), d = this.d, P = this.P, N = this.N, fat = lerp(.86, 1.28, d.build), br = 1 + Math.sin(this.time * (p.sn > .5 ? 1.8 : 2.6)) * (rest || this.still ? 0 : .012 + p.sn * .02);
    const wk = this.walk, ph = this.phase, bob = Math.abs(Math.sin(ph)) * .025 * wk;
    const wig = Math.sin(this.time * 22) * .035 * this.wiggle;
    const h = V(p.hx * S.bl, p.hy * S.lg + bob, p.hz + wig), s = V(p.sx * S.bl, p.sy * S.lg + bob, p.sz);
    const nk = lerp(1, 1.12, 1 - this.g), n = V(s.x + (p.nx - p.sx) * lerp(1, .95, 1 - this.g), s.y + (p.ny - p.sy) * nk, s.z + (p.nz - p.sz) * nk); n.y = Math.max(n.y, .205 * S.hs, (this.dip || 0) * .235 / S.s);
    const E = this.head, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(E.roll, E.yaw - p.sn * 1.75, p.hp + E.pitch, 'YZX'));
    this.hg.position.copy(n); this.hg.quaternion.copy(q); this.hg.scale.setScalar(S.hs);
    // Körper
    const bd = V().subVectors(s, h).normalize(), end = V(-.05, -.075, 0).multiplyScalar(S.hs).applyQuaternion(q).add(n);
    const B = [h.clone().addScaledVector(bd, -.2), h, V((h.x + s.x) / 2, (h.y + s.y) / 2 + p.ar, (h.z + s.z) / 2 + p.mz), s, end];
    const rb = t => knot(RBODY, t) * lerp(fat, 1, smooth(2.6, 3.8, t)) * (1 + (br - 1) * smooth(.5, 2, t)) * (t > 3 ? lerp(1, S.hs, (t - 3) * .7) : 1);
    loft(PARTS[0], B, rb, P, N, 1.04, .84);
    // Halsband sitzt an der Körperlinie
    { const t = 3.5, c = spline(B, t, V()), e = spline(B, t + .1, V()).sub(c).normalize(); this.collar.position.copy(c); this.collar.quaternion.setFromRotationMatrix((() => { const zz = e, xx = V(0, 0, -1).addScaledVector(zz, zz.z).normalize(), yy = V().crossVectors(zz, xx); return new THREE.Matrix4().makeBasis(xx, yy, zz); })()); this.collar.scale.setScalar(rb(t) / .172 + this.U.len.value * 1.5); }
    // Beine
    for (let i = 0; i < 4; i++) {
      const front = i < 2, sd = i % 2 ? -1 : 1, base = front ? s : h, L = front ? .27 : .31, a = ph + (i === 0 || i === 3 ? 0 : Math.PI);
      const H = V(base.x + (front ? .02 : -.02), base.y - (front ? .07 : .02), base.z + sd * (front ? .1 : .115) * lerp(fat, 1, .4));
      const F = V((front ? p.fx : p.bx) * S.bl + Math.cos(a) * .17 * wk, .055 + Math.max(0, -Math.sin(a)) * .1 * wk, sd * (front ? p.fz : p.bz)); let pitch = 0;
      if (p.sn > .01) F.z = lerp(F.z, (front ? p.fz : p.bz) + sd * .06, p.sn);
      if (i === 0 && p.pw > .01) { const lick = Math.sin(this.time * 6) * .02; F.lerp(V(n.x + .17 * S.hs, n.y - .2 * S.hs + lick, .06), p.pw); pitch = p.pw; }
      if (this.kick && i === 0) F.y += this.kick;
      const A = V(F.x + (front ? -.015 : -.07) , F.y + (front ? .1 : .14), F.z);
      const D = V().subVectors(A, H), len = Math.min(D.length(), L * 2 * S.lg * .999), l = L * S.lg, dn = D.clone().normalize();
      if (D.length() > len) A.copy(H).addScaledVector(dn, len);
      const bend = V(front ? -1 : 1, .1, 0); bend.addScaledVector(dn, -bend.dot(dn)).normalize();
      const K = H.clone().addScaledVector(dn, len / 2).addScaledVector(bend, Math.sqrt(Math.max(0, l * l - len * len / 4)));
      K.y = Math.max(K.y, .08); if (front && p.sn > .3) A.y = Math.min(A.y, .12);
      const toe = V(F.x + .095, Math.max(.05, F.y - .005 + pitch * .05), F.z), R = front ? RFRONT : RBACK, chub = lerp(1, 1.16, 1 - this.g) * lerp(.95, 1.1, d.build);
      loft(PARTS[4 + i], [H, K, A, F, toe], t => knot(R, t) * chub * roundEnd(t, 4, .6), P, N, 1, 1);
    }
    // Schwanz
    { const T = [B[0].clone().addScaledVector(bd, .05).add(V(0, .06, 0))], L = { lang: 1, kurz: .3, buschig: .95 }[d.tail] * S.tl * .2; let c = T[0];
      for (let i = 0; i < 5; i++) { const el = p.tl + p.tc * i + Math.sin(this.time * 1.7 + i * .7) * .07 * (1 - p.sn) + this.happy * .25, w = p.tw * i + Math.sin(this.time * 2.1 - i * .8) * .16 * (1 - p.sn);
        c = c.clone().add(V(-Math.cos(el) * Math.cos(w) * L, Math.sin(el) * L, Math.sin(w) * Math.cos(el) * L)); c.y = Math.max(c.y, .07); T.push(c); }
      const bu = d.tail === 'buschig', k = bu ? [[0, .06], [1, .085], [3, .125], [4.4, .09], [5, .05]] : [[0, .068], [1, .058], [5, .05]];
      loft(PARTS[8], T, t => knot(k, t) * roundEnd(t, 5, bu ? .9 : .5 / Math.max(.4, L * 5)), P, N); }
    // Kopf und Ohren in Körperkoordinaten
    const m = new THREE.Matrix4().compose(n, q, V(S.hs, S.hs, S.hs)).elements, hp = PARTS[1];
    const tr = (sp, sn, k, x, i) => { const a = sp[i], b = sp[i + 1], c = sp[i + 2], e = sn[i], f = sn[i + 1], g = sn[i + 2], iv = 1 / S.hs;
      P[k] = m[0] * a + m[4] * b + m[8] * c + m[12]; P[k + 1] = m[1] * a + m[5] * b + m[9] * c + m[13]; P[k + 2] = m[2] * a + m[6] * b + m[10] * c + m[14];
      N[k] = (m[0] * e + m[4] * f + m[8] * g) * iv; N[k + 1] = (m[1] * e + m[5] * f + m[9] * g) * iv; N[k + 2] = (m[2] * e + m[6] * f + m[10] * g) * iv; };
    for (let i = 0, c = hp.nu * (hp.nv + 1); i < c; i++) tr(HEAD.p, HEAD.n, (hp.off + i) * 3, 0, i * 3);
    for (const [pi, sd] of [[2, 1], [3, -1]]) { const e = PARTS[pi]; loft(e, this.earSpine(sd), t => this.earR(t), P, N, .38, 1); for (let i = 0, c = e.nu * (e.nv + 1); i < c; i++) { const k = (e.off + i) * 3; tr(P, N, k, 0, k); } }
    const o = rest ? 1 : this.open; this.eyes.forEach((e, i) => { e.scale.set(1, Math.max(.02, o) * S.eye, S.eye); e.visible = o > .12; this.lids[i].visible = o <= .12; this.lids[i].scale.setScalar(S.eye); });
    this.root.scale.setScalar(S.s); this.S = S;
    this.geo.attributes.position.needsUpdate = this.geo.attributes.normal.needsUpdate = true;
  }
  update(dt, poseSpeed = 6) {
    this.time += dt; this.dip = (this.dip || 0) + ((this.goal === POSES.eat ? 1 : 0) - (this.dip || 0)) * (1 - Math.exp(-dt * 6)); const k = 1 - Math.exp(-dt * poseSpeed), G = this.goal; for (const q in G) this.pose[q] += (G[q] - this.pose[q]) * k;
    const kh = 1 - Math.exp(-dt * 5); this.head.yaw += (this.look.yaw - this.head.yaw) * kh; this.head.pitch += (this.look.pitch - this.head.pitch) * kh; this.head.roll += ((this.roll || 0) - this.head.roll) * kh;
    this.blink -= dt; if (this.blink < -.16) this.blink = 1.5 + Math.random() * 4;
    const want = this.goal.sn ? 0 : this.blink < 0 ? 0 : this.happy > .5 ? .1 : 1; this.open += (want - this.open) * (1 - Math.exp(-dt * 22));
    this.happy = Math.max(0, this.happy - dt * .5); this.solve();
    const n = style.flat ? 0 : this.maxShells ?? this.shells.length; this.shells.forEach((s, i) => s.visible = n > 0 && (i + 1) % Math.max(1, Math.round(this.shells.length / n)) === 0);
  }
  dispose() { this.root.removeFromParent(); this.geo.dispose(); this.tex.dispose(); this.shells.forEach(s => s.material.dispose()); }
}

// Made by docs/plans/assets/live/make-live-art.mjs from room.js beside it: change it there.
// Peak's room, painted (C5, day-12). The look is day-11's; everything is now drawn in one WebGL context and only the part that moves goes to the screen.
//   const room = Room(pics, day, curves);   pics: pictures by name (see day-12/README.md); null = no WebGL, keep the still painting
//   stage.append(...room.els);              two canvases, laid over the stage in per cent
//   room.draw({ t, minute, rise, set, wet, streaks, sun, sec, sleeping, nap });   t = second of the gust's round (0 = at rest). Leave sleeping and nap out and the hour decides.
//     clear: nothing more. Rain: wet 1. Drizzle: wet 1, streaks 0. Cloudy: sun 0. Each may take any value between, to pass from one weather to another. Drizzle and cloudy stand still between gusts: one picture every ten seconds is enough.
//     air: what airAt() (air.js) says of the moment: the curtain's small life, slow clouds, a passing cloud. Without it, or while t > 0, the curtain is as day-13 has it.
//   room.fit(onError)                       once, after the append: both canvases are painted at the size shown, on the same pixels of the screen, and follow every resize; anything that goes wrong then or later goes to onError(error), once
//   room.snapshot()                         the whole picture as a canvas, to fade one pose into the other
//   room.dispose()                          gives everything back: safe twice and after a lost context; afterwards draw, fit do nothing and snapshot gives null. Remove room.els yourself.
// Made by make.py from engine.js, day-11/light.js and layers-08/shot.js: change it there.
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const sunk = (m, ss) => ease(ss - 95, ss - 45, m) * (1 - ease(ss - 14, ss - 2, m)); // the painted sunlight; also the strength of the cloth's shadow
const paintsky = (m, ss) => ease(ss - 95, ss - 45, m) * (1 - ease(ss + 14, ss + 42, m)); // the painter's sunset clouds
const disc = (m, ss) => ease(ss - 62, ss - 44, m) * (1 - ease(ss - 20, ss - 9, m));
const lit = (w, i, m, sr) => { const n = m < 600 ? m + 1440 : m, off = w[5] < 2000 ? w[5] : 1440 + sr - 25 + 9 * (i % 2), c = v => Math.min(1, Math.max(0, v)); return c((n - w[4]) / 1.5) * (1 - c((n - off) / 1.5)); };
// Peak sleeps from 22:30 until 40 minutes before sunrise. The caller changes the pose only when nobody sees it: when the page opens or is hidden, never in front of someone.
const nap = m => m >= 765 && m < 855; // 12:45 to 14:15: nap-flat.png in place of asleep-flat.png
const asleep = (m, sr) => m >= 1350 || m < sr - 40 || nap(m);
const FRAG = `precision highp float; varying vec2 p; uniform sampler2D sun, flt, mk, mw, li, cld, rw, mn; uniform vec4 moon, mdir, leaf[9]; uniform vec3 mlit; uniform float fog, skl, sw, lean, much, beads, top[9]; uniform float two, st, dull, pas; uniform float wet, day, tm, rga; uniform vec3 rs; uniform vec4 drop[9]; float lum(vec3 v){ return dot(v, vec3(.3, .55, .15)); } uniform vec3 c1, c2; uniform float cover; uniform vec3 sa, sb, sc, ga, gb, cat, tn; uniform float ia, ib, mixt, k, ps, dim; uniform vec4 box[15]; uniform float on[15];
float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 L(float i, vec3 g){
 if (i == 1.) { float y = clamp(p.y, .006, .994); return texture2D(li, vec2(p.x, (y + 3.) / 4.)).rgb * 2.2 * g * (1. - .42 * exp(-pow((p2.x - .185) / .10, 2.) - pow((p2.y - .925) / .075, 2.))); }
 vec2 q = vec2(p.x, clamp(p.y, .006, .994)); return i < 0. ? g : texture2D(li, vec2(q.x, (q.y + i) / 4.)).rgb * 2.2 * g; }
float line(vec2 q, float w, float len, float v, float s){ q.x += q.y * lean; float c = floor(q.x / w), r = h(vec2(c, s)), y = q.y / len - tm * v * (.85 + .3 * r) - r * 37., f = fract(y), on = smoothstep(0., .06, h(vec2(c, floor(y) + s)) - mix(.94, .55, much)); float x = abs(fract(q.x / w) - .2 - .6 * h(vec2(s, c))) * w; return on * smoothstep(.95, .15, x) * smoothstep(0., .5, f) * smoothstep(.62, .5, f); }
void main(){ vec2 pl = p; if (p.x < .13 && p.y > .36) { vec2 z = p * vec2(1672., 941.), o = z; for (int i = 0; i < 9; i++) { vec4 l = leaf[i]; vec2 e = o - l.xy; float w = l.w * (1. - smoothstep(.62 * l.z, 1.15 * l.z, length(e))); vec2 v = e + vec2(0., .8 * l.z); z += vec2(v.y, -v.x) * w; } pl = z / vec2(1672., 941.); } vec4 S4 = texture2D(sun, pl), F4 = texture2D(flt, pl); vec3 S = S4.rgb, F = F4.rgb; vec4 a = texture2D(mk, p), b = texture2D(mw, p); vec2 q = p * vec2(1672., 941.); float cloth = two > .5 ? F4.a : S4.a; a *= 1. - cloth; float n = h(floor(q));
 vec3 lr = mix(mix(L(ia, ga), L(ib, gb), mixt), L(2., rga * mix(vec3(.86, .94, 1.28), vec3(1.), clamp(rga, 0., 1.))), max(wet, .5 * dull) * day); vec3 room = F * mix(lr, cat * mix(vec3(1.), vec3(.86, .90, .96), wet), b.b);
 float g0 = dot(room, vec3(.3, .5, .2)); room = mix(room, g0 * vec3(1., .985, 1.03) * mix(vec3(.80, .97, 1.36), vec3(1.), clamp(rga, 0., 1.)), .65 * cloth * max(wet, .5 * dull) * day); // the cloth is grey in the rain, as in the painter's rain plate
 float y = clamp(q.y / 447., 0., 1.); vec3 sky = y < .55 ? mix(sa, sb, y / .55) : mix(sb, sc, (y - .55) / .45); sky += (n - .5) * .012;
 float md = 0.; if (moon.w > 0.) { vec2 e = (q - moon.xy) / moon.z; float d = length(e); sky += vec3(.20, .20, .19) * moon.w * mlit.x * exp(-.55 * max(0., d - .8));
  if (d < 1.1) { float along = dot(e, mdir.xy), across = dot(e, vec2(-mdir.y, mdir.x)), edge = (1. - 2. * mlit.x) * sqrt(max(0., 1. - across * across)), on = smoothstep(-.05, .09, along - edge); vec3 mt = texture2D(mn, .5 + .4375 * vec2(dot(e, vec2(-mdir.w, mdir.z)), -dot(e, mdir.zw))).rgb;
   float ca = q.y < 450. ? texture2D(cld, vec2((q.x - 208.) / 340., q.y / 450.)).a : 0.; md = moon.w * (1. - smoothstep(1. - 1.6 / moon.z, 1., d)); sky = mix(sky, mix(sky + (sky * .12 + .010) * (1. - smoothstep(0., .25, ca)), pow(mt, vec3(1.35)) * vec3(1.05, 1., .93), on), md); } }
 vec4 cl = texture2D(cld, vec2((q.x - 208.) / 340., q.y / 450.)); if (q.x > 208. && q.x < 548. && q.y < 450.) { float sr = clamp((cl.b - cl.r - .06) / .94, 0., 1.); cl.a *= 1. - clamp(1.35 * fog, 0., 1.); sky = mix(sky, mix(c2, c1, cl.r), cl.a * (1. - sr) * cover); sky += vec3(.62, .68, .80) * sr * cl.a * (1. - md); } sky = mix(sky, F * dim * vec3(1., .97, 1.05), ps);
 room *= 1. - .17 * pas;
 if (mlit.y > 0.) { float far = max(step(735., q.x), step(752., q.y)) * (1. - cloth); vec2 z = pl - far * vec2(mdir.x * 0., mlit.z) / vec2(1672., 941.); float r = lum(texture2D(sun, z).rgb) / (lum(texture2D(flt, z).rgb) + .02); room *= 1. + mlit.y * smoothstep(.62, 1.7, r) * vec3(1.10, 1.22, 1.16) * (1. - b.b); }
 if (skl > 0. && q.x > 735.) { float far = max(0., q.x - 830.), up = (q.y - 420. - .44 * far) / (105. + .30 * far), x = (q.x - 852. - sw * (1. + .25 * up)) / 60.; room *= 1. + skl * smoothstep(-1., 1., x) * exp(-up * up) * exp(-far / 430.) * (q.y > 716. ? .7 : 1.) * vec3(1.06, 1., 1.02); } room = mix(room, sky * .8, a.b * .42 * (1. - ps)); // the dull pane follows the sky
 vec3 t = mix(F, vec3(.439, .502, .620), .8 * b.r) * tn;
 for (int i = 0; i < 15; i++) { vec4 w = box[i]; vec2 e = clamp(min(q - w.xy, w.zw - q) + .5, 0., 1.); float o = on[i] * e.x * e.y; t = mix(t, vec3(.925, .722, .455) * (.92 - .1 * mod(float(i), 3.)), o); }

#ifdef RAIN
 vec3 rain = vec3(0.); if (wet > 0. || dull > 0.) { rain = texture2D(rw, vec2((q.x - 205.) / 344., q.y / 520.)).rgb * rs; for (int i = 0; i < 15; i++) { vec4 w = box[i]; vec2 e = clamp(min(q - w.xy, w.zw - q) / 2.2 + .5, 0., 1.); rain += vec3(.50, .36, .19) * on[i] * e.x * e.y * (1. - .45 * day); } // lit windows, softer in the wet air
 float fall = line(q, 7., 34., 21., 1.) * .8 + line(q + 3., 11., 52., 17., 5.); if (much > .6) fall += line(q + 7., 9., 74., 26., 11.) * (much - .6) * 1.6; rain *= mix(1.10, .84, much); rain += vec3(.16, .17, .19) * fall * mix(.4, .72, day) * mix(.75, 1.15, much) * st * mix(1., wet, dull); }

#endif
 t = mix(t, sc * .9, .35 * b.g);
#ifdef RAIN
 sky = mix(sky, rain * 1.1, dull); t = mix(t, mix(t, rain, .4), dull); sky = mix(sky, rain, wet); t = mix(t, rain, wet); room = mix(room, rain * .86, a.b * .8 * max(wet, dull));
 if (fog > 0.) { vec3 fc = mix(sb, sc, .45); fc = mix(vec3(lum(fc)), fc, .35) * 1.05; float low = clamp(q.y / 447., 0., 1.), v = .5 + .5 * sin(q.x * .013 + q.y * .021 + tm * .05); sky = mix(sky, fc, min(1., fog * mix(.72, 1.15, low))); t = mix(t, fc, min(.97, fog * mix(1., 1.16, v) * (q.x < 272. ? .82 : 1.))); room = mix(room, fc * .9, a.b * .6 * fog); }
#endif
 vec3 c = room * max(0., 1. - a.r - a.g) + sky * a.r + t * a.g;
#ifdef RAIN
 float pane = max(a.r + a.g, a.b);
 if (beads > 0. && pane > 0.) { float clean = 0.; vec4 bd = vec4(0.); float lt = mix(.40, 1., day);
  for (int i = 0; i < 9; i++) { vec4 d = drop[i]; clean = max(clean, d.w * smoothstep(d.z * 1.5, d.z * .8, abs(q.x - d.x)) * smoothstep(top[i] - 4., top[i] + 6., q.y) * step(q.y, d.y)); }
  for (int k = 0; k < 2; k++) { float w = k == 0 ? 9. : 21., s = k == 0 ? 3. : 9.; vec2 c = floor(q / w); float r = h(c + s), at = h(c + s + 11.), g = smoothstep(at, at + .12, beads * (k == 0 ? .62 : .40)); float R = w * (.13 + .17 * r) * g; vec2 e = (q - (c + .3 + .4 * vec2(h(c + s + 3.), h(c + s + 7.))) * w) / vec2(R + .001, R * 1.18 + .001); float l = dot(e, e); if (g > 0. && l < 1.) bd = vec4(e, smoothstep(1., .55, l), 1.); }
  bd.z *= 1. - clean; c = mix(c, c * (.92 + .20 * bd.y) + .13 * lt * smoothstep(.55, .0, length(bd.xy - vec2(-.3, -.4))), pane * bd.z);
  for (int i = 0; i < 9; i++) { vec4 d = drop[i]; vec2 e = (q - d.xy) / vec2(d.z, d.z * 1.35); float r2 = dot(e, e); if (r2 < 1.) c = mix(c, c * (.80 + .34 * (e.y * .5 + .5)) + .30 * lt * smoothstep(.42, .0, length(e - vec2(-.3, -.4))), pane * smoothstep(1., .72, r2)); } }

#endif
 gl_FragColor = vec4(mix(c, S * (1. - .09 * pas * (1. - .8 * a.r)), k * (1. - wet) * (1. - .2 * pas * max(0., 1. - a.r - a.g))) + (n - .5) / 255., 1.); }`;

const W = 1672, H = 941, WHOLE = [0, 0, W, H], WINDOW = [205, 0, 345, 520], GUST = [44, 0, 796, 800]; // the parts of the painting that move: in rain, in a gust
const CLOTH = [500, 0, 340, 590], TAIL = [425, 510, 66, 42], LEAF = [152, 608, 56, 58], SHADE = [760, 380, 912, 561], DISC = [200, 350, 100, 100], SKYLIT = [524, 40, 760, 680], SKYGUST = [44, 0, 1240, 800], hides = (r) => r === WHOLE || r === GUST || r === SKYGUST || r === WINDOW; // with the plant, which answers a gust; hides: covers the window
const HEM = [524, 40, 246, 550], V0 = .08; // what moves when only the hem sways: nothing above V0 of the cloth's height
const BACK = [632, 260, 94, 320], BEAM = [524, 40, 1148, 801]; // the second curtain, behind; and what moves while the late sun shines in: hem, dust, the shadows in the patch
const CAST = [[868, 395, 44, 232], ...[0, 1, 2, 3, 4].map((i) => [800 + 175 * i, 781 + 14.6 * i, 172 + 3 * (i < 4), 37])]; // and where the edges of its shadow lie: they and the leaf are touched up four times a second

function Cloth(CURVES) {
const clamp = (v) => Math.min(1, Math.max(0, v)), mix = (a, b, k) => a + (b - a) * k, ease = (a, b, t) => (1 - Math.cos(Math.PI * clamp((t - a) / (b - a)))) / 2;
const at = (c, y, k = 1) => { const o = 1 - k; if (y <= c[0][k]) return c[0][o]; for (let i = 1; i < c.length; i++) if (y <= c[i][k]) return mix(c[i - 1][o], c[i][o], (y - c[i - 1][k]) / (c[i][k] - c[i - 1][k] || 1)); return c.at(-1)[o]; };

// ---- time. fill = 0 hanging, 1 as the painter lifted it
// Three gusts, none alike: the painter's own, one that takes breath in the middle, one that comes slowly. size: how much of it
let blow = null; const GUSTS = [
  (t) => ease(2.2, 6, t) - .12 * ease(6, 7.4, t) + .08 * ease(7.2, 8.4, t) - .99 * ease(8.4, 13.6, t) + .03 * ease(13.4, 15.6, t),
  (t) => .66 * ease(2.2, 5.4, t) - .30 * ease(5, 8, t) + .64 * ease(7.4, 10.8, t) - 1.02 * ease(10.6, 15, t) + .02 * ease(14.6, 16, t),
  (t) => .28 * ease(2.2, 5, t) + .70 * ease(4, 8.6, t) - .06 * ease(8.4, 9.6, t) - .95 * ease(9.4, 14.8, t) + .03 * ease(14.4, 16, t),
];
const fill = (t) => (blow ? blow.size * GUSTS[blow.kind](t) : GUSTS[0](t));

// ---- the cloth: every point has a place in the painting (lifted) and a place when it hangs
const NU = 36, NV = 44, B = { x: 515, w: 290, h: 530 }, L = (y) => at(CURVES.left, y) - 1.6, R = (y) => at(CURVES.right, y) + 1.6;
const hu = CURVES.hem.map(([x, y]) => [(x - L(y)) / (R(y) - L(y)), y]).sort((a, b) => a[0] - b[0]);
const src = [], rest = [], INK = [[697, 0], [701.5, 60], [705, 90], [709, 140], [712, 185], [717.5, 250], [723, 320], [723, 580]]; // the side curtain that must stay covered at rest
const HEM = 577; let keep = 0;
for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
  const u = i / NU, v = j / NV, y = v * (at(hu, u, 0) + 1.6);
  src.push([mix(L(y), R(y), u), y]);
  const ry = v * HEM; const g = u + Math.sin(Math.PI * u) * (.10 - .28 * ease(.05, .95, v)); const l = mix(545, 550, v), r = at(INK, ry) + 5; if (i === 1) keep = (R(y) - L(y)) / NU - (r - l) * g; rest.push([mix(l, r, g) + (i ? keep * (1 - u) ** 9 : 0), ry]); // the first column keeps its painted width, so the outline is not stretched; // straight down from the rail, an even hem
}
// air.swing: pixels of the sway to each side of its middle. The draught comes in through the window, so the middle lies a little to the right
const swing = (s) => .8 * s + 1.3 * Math.sin(.131 * s);
function hang(v, u, f, air, out) {
  if (!air?.sway) return;
  const s = air.s, low = clamp((v - V0) / (1 - V0)), q = swing(s) - 1.6 * v - .7 * u, A = air.sway * air.swing * (1 + .2 * Math.sin(.071 * s + 1) + .12 * Math.sin(.173 * s)) * (1 - ease(.05, .6, f));
  const drift = low ** 1.6 * A * (.7 + Math.sin(q) + .16 * Math.sin(1.73 * q - 2 * v + 2 * u));
  out[0] += drift; out[1] -= low * low * A * .13 * (1 + Math.sin(q + .9 + 1.4 * u)); out[2] += .004 * A * Math.cos(q + .6) * low;
}
// the second curtain hangs behind the first and follows it, later and less. v from 0 where it begins to move to 1 at its hem
function behind(u, v, f, wave, air, out) {
  const low = v ** 1.7, s = air?.s || 0, A = air?.sway ? air.sway * air.swing * .8 * (1 - ease(.05, .6, f)) : 0, q = swing(s - .9) - 1.5 * v - .4 * u, a = 5.2 * v - wave + 1.1 * u;
  out[0] = low * (30 * f * (1 + .22 * u) + A * (.7 + Math.sin(q)) + 4 * f * Math.sin(a)); out[1] = -low * v * (13 * f * (.75 + .25 * u) + .13 * A * (1 + Math.sin(q + .9)) + 2.2 * f * (1 + Math.sin(a + .9))); out[2] = 1 - .15 * v + v * (.10 * f * Math.cos(a + .5 + 2.5 * u) + .004 * A * Math.cos(q + .6));
}
function place(u, v, t, out, air) { // out: how far off its place, how bright, how full
  const f = fill(t - .95 * v ** 1.5 - .22 * u * v), g = clamp(fill(t - .5 * v) * 1.5); // the hem answers a second after the rail, the free edge last
  const a = 6.2 * v - 2.1 * t + 1.3 * u, wave = Math.sin(a) * v ** 1.4 * 7 * g + Math.sin(1.7 * a + 1) * v * v * 2.4 * g; // one long wave running down, a smaller one on it
  const sway = Math.sin(1.9 * (t - 13.2) - 1.6 * v) * v * v * 4.5 * ease(12.4, 13.8, t) * (1 - ease(13.8, 18.2, t)); // the last slow swing
  out[3] = f; out[0] = wave + sway; out[1] = -(1 + Math.sin(a + .9)) * v * v * 3.4 * g - Math.abs(sway) * .15; out[2] = 1 + .085 * Math.cos(a + .5) * g * Math.min(1, v * 2.5); // light slides over the swell
  hang(v, u, f, air, out);
}
const tip = CURVES.low.reduce((b, p, i) => p[0] > CURVES.low[b][0] ? i : b, 0), LOW = CURVES.low.slice(tip).sort((a, b) => a[0] - b[0]);
const NF = 22, flap = []; // the inside of the cloth, seen under the lifted corner
for (let j = 0; j <= 3; j++) for (let i = 0; i <= NF; i++) { const x = mix(702, 790.5, i / NF), yh = at(CURVES.hem, x, 0), yl = Math.max(yh, at(LOW, x, 0) + 1.4); flap.push([x, mix(yh, yl, j / 3), yh, j / 3, (x - L(yh)) / (R(yh) - L(yh))]); }

const edge = (x) => 778 + (x - 715) * .0835; // the far edge of the large patch of sun

  // the air between the gusts: a slow sway of the hem, and a small puff, which is the first part of a gust, held low
  const puffed = (p, d) => { if (!p) return 0; const a = p.age - d; return p.amp * (ease(0, .42 * p.len, a) - ease(.42 * p.len, p.len, a)); };
  function breeze(u, v, air, out) {
    const s = air.s, f = puffed(air.puff, .95 * v ** 1.5 + .22 * u * v), g = clamp(puffed(air.puff, .5 * v) * 1.5);
    const a = 6.2 * v - 1.6 * s + 1.3 * u, wave = Math.sin(a) * v ** 1.4 * 7 * g;
    out[3] = f; out[0] = wave; out[1] = -(1 + Math.sin(a + .9)) * v * v * 3.4 * g; out[2] = 1 + .085 * Math.cos(a + .5) * g * Math.min(1, v * 2.5);
    hang(v, u, f, air, out);
  }
  const FROM = new Float32Array(rest.flat()), WAY = new Float32Array(src.flatMap(([x, y], k) => { const h = y / 515; return [x + 9 * h ** 1.7 - rest[k][0], y - 2 * h * h - rest[k][1]]; })), CU = NU / 4, CV = NV / 2, few = new Float32Array((CU + 1) * (CV + 1) * 4), one = [0, 0, 1, 0];
  function whole(t, air, breath, d) {
    for (let j = 0, c = 0; j <= CV; j++) for (let i = 0; i <= CU; i++, c += 4) { if (air) breeze(i / CU, j / CV, air, one); else place(i / CU, j / CV, t, one, breath); few[c] = one[0]; few[c + 1] = one[1]; few[c + 2] = one[2]; few[c + 3] = one[3]; }
    for (let j = 0, k = 0; j <= NV; j++) { const a = (j >> 1) * (CU + 1) * 4, b = j & 1 ? a + (CU + 1) * 4 : a; for (let i = 0; i <= NU; i++, k++) { const n = Math.min(CU - 1, i >> 2), w = i / 4 - n, x = 4 * n, at = (q) => ((few[a + x + q] + few[b + x + q]) * (1 - w) + (few[a + x + 4 + q] + few[b + x + 4 + q]) * w) / 2, f = at(3), o = 6 * k; d[o] = FROM[2 * k] + WAY[2 * k] * f + at(0); d[o + 1] = FROM[2 * k + 1] + WAY[2 * k + 1] * f + at(1); d[o + 4] = at(2); } }
  }
  return { whole, behind, puffed, fill, swing, wind: (b) => (blow = b), flap, src, L, R, NU, NV, NF, B, at, mix, clamp, ease };
}

const SPRITE = [`attribute vec2 p, c, k; uniform vec4 turn; varying vec2 v; varying vec2 m; void main(){ vec2 d = p - turn.xy, q = turn.xy + vec2(d.x * turn.z - d.y * turn.w, d.x * turn.w + d.y * turn.z); v = c; m = k; gl_Position = vec4(q.x / 836. - 1., q.y / 470.5 - 1., 0., 1.); }`,
  `precision mediump float; varying vec2 v; varying vec2 m; uniform sampler2D s; uniform vec4 mul; void main(){ vec4 c = texture2D(s, v, -.4); gl_FragColor = vec4(min(c.rgb * m.x, vec3(c.a)), c.a) * mul * m.y; }`];
// the cloth's shadow, as in shot.js: two soft edges, worked out for each point instead of blurred on a canvas
const SHADOW = [`attribute vec2 p, c; varying vec2 v; varying vec2 q; void main(){ v = c; q = p; gl_Position = vec4(p.x / 836. - 1., p.y / 470.5 - 1., 0., 1.); }`,
  `precision highp float; varying vec2 v, q; uniform sampler2D s; uniform float t, f, w; const float PI = 3.14159265;
float es(float a, float b, float x){ return (1. - cos(PI * clamp((x - a) / (b - a), 0., 1.))) / 2.; } float edge(float x){ return 778. + (x - 715.) * .0835; }
float in_(float d){ float r = .5 * sqrt(1. - exp(-.63662 * d * d)); return d > 0. ? .5 + r : .5 - r; }
float drop(float x){ float x0 = mix(800., 838., f), s = max(0., (x - x0) / 860.), body = pow(min(1., s / .1), .6) * (1. - .45 * es(.12, 1., s)); return f * (34. + 34. * s) * body * (1. + .13 * sin(s * 11. + 1.2 - 1.1 * t)) + sin(2.3 * t) * 3. * f * body * .5; }
void main(){ float d = drop(q.x), sl = .0835 + (drop(q.x + 2.) - drop(q.x - 2.)) / 4., n = sqrt(1. + sl * sl), low = (edge(q.x) + d - q.y) / n, top = q.y - edge(q.x) + 8., wx = 886. + f * (30. + 9. * sin(q.y / 34. + 1. - 1.1 * t)) * es(380., 470., q.y) - q.x, x0 = mix(800., 838., f), a = 1.;
 for (int i = 0; i < 2; i++) { float r = i == 0 ? 2.5 : 6., k = i == 0 ? .55 : .45; a *= 1. - k * in_((q.x - x0) / r) * in_(low / r) * in_(top / r); a *= 1. - k * in_(wx / r) * in_((q.x - 872.) / r) * in_((620. - q.y) / r); }
 gl_FragColor = vec4(texture2D(s, v).rgb, 1.) * (1. - a) * .86 * w; }`];

export function moonIn(sky) {
  if (!sky || !(sky.lit > .02)) return null; const { az, alt, lit } = sky, on = ease(239, 241, az) * (1 - ease(271, 273, az)) * ease(6.5, 9, alt) * (1 - ease(44, 46, alt)) * (1 - ease(-7, -3, sky.sunAlt)); if (on <= 0) return null;
  return { on, k: lit, lit: sky.litTilt, north: sky.northTilt, x: 215 + (az - 239) / 34 * 285, y: 400 - (alt - 8) / 38 * 370, r: 15, shine: on * Math.min(1, lit * 1.15) ** .8, drop: Math.min(46, Math.max(-20, (alt - 16) * 2)) };
}
const inSteps = (v, n) => Math.round(v * n) / n; // what the whole room is painted again for goes in steps: a hair's change at every picture would paint all of it every time
/** what is left of the moon behind rain, cloud and fog: seen, its disc in the sky; shine, its light on the wall. The sky's light, the key and the region all go by these */
export const moonThrough = (q, { wet = 0, sun = 1, fog = 0, cloud = 0 }) => { if (!q) return { seen: 0, shine: 0 }; const veil = ease(40, 95, cloud || 0); return { seen: inSteps(q.on * (1 - Math.max(wet, 1 - sun, .85 * fog, .75 * veil)), 100), shine: inSteps(q.shine * (1 - .85 * veil) * (1 - wet) * sun * (1 - fog), 200) }; };
/** the faint light of the night sky on the wall (Vinh, 2026-12-28: it stays): comes when it is dark, leaves for rain and for the moon */
export const skyOn = (m, rise, set, wet, shine) => Math.round(45 * (m > 720 ? ease(set + 45, set + 75, m) : 1 - ease(rise - 75, rise - 45, m)) * (1 - wet) * (1 - ease(0, .3, shine))) / 100;
export function Room(pics, day, CURVES) {
  const bin = []; let gone = false; const empty = () => { gone = true; for (const f of bin.splice(0).reverse()) f(); };
  try { return build(pics, day, CURVES, bin, empty, () => gone); } catch (e) { empty(); throw e; } // half built: nothing stays behind
}
function build(pics, day, CURVES, bin, dispose, gone) {
  const M = Cloth(CURVES), { whole, behind, puffed, fill, swing, flap, src, NU, NV, NF, B, mix, clamp } = M, step = M.ease;
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl", { alpha: false, antialias: false }); if (!gl) return null;
  bin.push(() => { canvas.style.visibility = "hidden"; if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext(); }); // last of all
  const own = (kind) => { const o = gl["create" + kind](); bin.push(() => gl["delete" + kind](o)); return o; };
  const under = document.createElement("canvas"); under.width = W; under.height = H; const flat2 = under.getContext("2d", { alpha: false });
  const lay = (el, [x, y, w, h]) => { el.style.cssText = `position:absolute;left:${x / W * 100}%;top:${y / H * 100}%;width:${w / W * 100}%;height:${h / H * 100}%`; }; lay(under, WHOLE); lay(canvas, WHOLE);

  // ---- programs and textures. Units: 0 sun, 1 flat (both mixed here), 2 and 3 masks, 4 lights, 5 sprites, 6 clouds, 7 rain window
  const program = ([v, f]) => { const p = own("Program"); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); gl.deleteShader(o); } ["p", "c", "k"].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || "shader"); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const PIC = ["attribute vec2 p, c; varying vec2 v; void main(){}".replace(/.*/, "attribute vec2 p; uniform vec4 part; varying vec2 v; varying vec2 q; void main(){ v = (part.xy + p * part.zw) / vec2(1672., 941.); gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }"), ""];
  const lit3 = (rain) => { const g = program([PIC[0].replace(/varying vec2 v; varying vec2 q;/, "varying vec2 p2;").replace("v = (part", "p2 = (part"), (rain ? "#define RAIN\n" : "") + FRAG.replace("varying vec2 p;", "varying vec2 p2;").replace("void main(){", "void main(){ vec2 p = p2;").replaceAll("p.x, clamp(p.y", "p2.x, clamp(p2.y").replaceAll("clamp(p.y, .006", "clamp(p2.y, .006").replaceAll("vec2(p.x, (y", "vec2(p2.x, (y")]); gl.useProgram(g.p); ["sun", "flt", "mk", "mw", "li", "mn", "cld", "rw"].forEach((n, i) => n && g.u[n] && gl.uniform1i(g.u[n], i)); gl.uniform4fv(g.u.box, day.windows.flatMap((w) => w.slice(0, 4))); return g; };
  const DUST = 22, dust = program([`attribute vec2 p, c, k; uniform vec4 part; varying vec2 v; varying float m; void main(){ v = c * 2. - 1.; m = k.x; vec2 q = (p - part.xy) / part.zw * 2. - 1.; gl_Position = vec4(q.x, -q.y, 0., 1.); }`, `precision mediump float; varying vec2 v; varying float m; void main(){ float a = 1. - smoothstep(.15, 1., length(v)); gl_FragColor = vec4(vec3(1., .86, .62) * a * a * m, 0.); }`]);
  const sprite = program(SPRITE), cast = program(SHADOW), dry = lit3(false); let wetLight = null;
  for (const g of [sprite, cast]) { gl.useProgram(g.p); gl.uniform1i(g.u.s, 5); }
  const use = (unit, o) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, o); }, plain = () => { for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); };
  const load = (unit, im, f = gl.RGB, pre = false) => { const o = own("Texture"); use(unit, o); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre); if (im) gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, im); plain(); return o; };
  const soft = (im, w, h) => { const k = document.createElement("canvas"); k.width = w; k.height = h; k.getContext("2d").drawImage(im, 0, 0, w, h); const o = load(5, k, gl.RGBA, true); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return o; };
  const maskT = [load(2, pics.masks), load(3, pics.masks2)]; load(4, pics.lights); const cld = load(6, null); let rainPic = null;
  const bare = (im) => { const k = document.createElement("canvas"); k.width = W; k.height = H; const c = k.getContext("2d"); c.drawImage(im, 0, 0); for (const [x, y, w, h] of [[163, 630, 39, 11], [167, 641, 35, 23], [172, 615, 30, 15]]) c.drawImage(im, x + 46, y, w, h, x, y, w, h); return k; }; // the leaf is still painted into the flat room: wall over it, or two would show
  const hung = (im, low) => { const k = document.createElement("canvas"), [x, y, w, h] = BACK; k.width = w; k.height = h; const c = k.getContext("2d"); c.beginPath(); c.moveTo(4.6, 0); c.lineTo(86.5, 0); c.lineTo(90, 40); c.lineTo(91.6, 100); c.lineTo(91.6, 182); c.lineTo(4.6, 182); c.clip(); c.drawImage(im, x, y, w, h, 0, 0, w, h); const d = document.createElement("canvas"); d.width = w; d.height = h; const e = d.getContext("2d"); e.drawImage(k, 0, 0); e.drawImage(low, 0, 180, 94, 140); return d; };
  const clear = (im) => { const k = document.createElement("canvas"); k.width = W; k.height = H; const c = k.getContext("2d"); c.drawImage(im, 0, 0); const [x, y, w, h] = BACK; c.drawImage(im, 634, y + 60, 2, 196, 634, y + 60, 66, 196); c.drawImage(im, 598, 516, 36, 64, 634, 516, 70, 64); c.drawImage(im, 726, y + 60, 2, h - 60, 700, y + 60, 27, h - 60); return k; }; // frame, sill and wall go on behind the second curtain
  const cut2 = (im) => load(5, im, gl.RGBA, true), SETS = ["", "flat/"].map((d, i) => ({ room: load(5, clear(d ? bare(pics[d + "room"]) : pics[d + "room"])), front: soft(pics[d + "front"], 512, 1024), inside: soft(pics[d + "inside"], 512, 1024), side: soft(hung(pics[d + "room"], pics[d + "side"]), 128, 512), spool: cut2(pics[d + "spool"]), tail: cut2(pics[d + "tail"]), leaf: cut2(pics[d + "leaf"]) }));
  const asleepPic = cut2(pics["asleep-sun"]), asleepFlat = cut2(pics["asleep-flat"]), napPic = cut2(pics["nap-flat"]), discPic = cut2(pics.disc), shadePic = load(5, pics.shade);
  const moonT = pics.moon ? soft(pics.moon, 256, 256) : null; const bindMoon = () => moonT && use(5, moonT);
  const mixed = [0, 1].map((i) => { const o = own("Texture"); use(i, o); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); plain(); const f = own("Framebuffer"); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o, 0); return f; });

  // ---- shapes: x, y, u, v, brightness, cover for each point
  const shape = (n, idx, uv) => { const d = new Float32Array(n * 6); for (let i = 0; i < n; i++) { d[i * 6 + 2] = uv[2 * i]; d[i * 6 + 3] = uv[2 * i + 1]; d[i * 6 + 4] = d[i * 6 + 5] = 1; } const e = own("Buffer"); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); return { d, e, b: own("Buffer"), n: idx.length }; };
  const grid = (nu, nv) => { const a = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; a.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); } return new Uint16Array(a); };
  const EDGE = NV * (NU + 1), inB = ([x, y]) => [(x - B.x) / B.w, y / B.h], rows = [...src, ...src.slice(EDGE)], front = shape(rows.length, grid(NU, NV + 1), rows.flatMap(inB)), inside = shape(flap.length, grid(NF, 3), flap.flatMap(inB)); for (let i = src.length; i < rows.length; i++) front.d[i * 6 + 5] = 0; front.moved = inside.moved = true; const BU = 6, BV = 20, at2 = Array.from({ length: (BU + 1) * (BV + 1) }, (_, k) => [(k % (BU + 1)) / BU, Math.floor(k / (BU + 1)) / BV]), back = shape(at2.length, grid(BU, BV), at2.flat()); // one row more, a pixel below the hem and clear: a smooth edge
  const quad = ([x, y, w, h]) => { const s = shape(4, grid(1, 1), [0, 0, 1, 0, 0, 1, 1, 1]); [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([a, b], i) => { s.d[i * 6] = a; s.d[i * 6 + 1] = b; }); s.moved = true; return s; };
  const Q = { room: quad(WHOLE), spool: quad([514, 522, 44, 30]), tail: quad([433, 517, 52, 28]), leaf: quad([158, 614, 43, 46]), asleep: quad([325, 392, 180, 168]), disc: quad(DISC), shade: quad(SHADE), all: quad([0, 0, 1, 1]) };
  const grains = shape(DUST * 4, new Uint16Array(Array.from({ length: DUST }, (_, i) => [0, 1, 2, 1, 3, 2].map((n) => 4 * i + n)).flat()), Array.from({ length: DUST }, () => [0, 0, 1, 0, 0, 1, 1, 1]).flat());
  const GRAIN = Array.from({ length: DUST }, (_, i) => { const r = (n) => { const v = Math.sin(i * 41.37 + n * 17.93) * 24634.6345; return v - Math.floor(v); }; return { a: 640 * ((i * .618034) % 1), d: 6 + 180 * r(1), v: 2.2 + 3.2 * r(2), r: 2.3 + 2.4 * r(3) ** 2, b: .38 + .34 * r(4), w: .10 + .13 * r(5), q: 6.283 * r(6) }; });
  let now = null; const program2 = (g) => { if (now !== g) gl.useProgram((now = g).p); };
  const show = (s, o) => { if (o) use(5, o); gl.bindBuffer(gl.ARRAY_BUFFER, s.b); if (s.moved) { gl.bufferData(gl.ARRAY_BUFFER, s.d, gl.DYNAMIC_DRAW); s.moved = false; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.e); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 8); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0); };
  for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
  const p = [0, 0, 1], turn = (x = 0, y = 0, deg = 0) => gl.uniform4f(sprite.u.turn, x, y, Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180));
  function move(t, air, breath) { // the curtain at second t, or in the air between the gusts
    whole(t, air, breath, front.d);
    const d = front.d, x = (i) => 6 * (EDGE + i), nx = [], ny = []; for (let i = 0; i <= NU; i++) { const a = x(Math.max(0, i - 1)), b = x(Math.min(NU, i + 1)), dx = d[b] - d[a], dy = d[b + 1] - d[a + 1], l = Math.hypot(dx, dy) || 1; nx[i] = -dy / l; ny[i] = dx / l; }
    for (let i = 0; i <= NU; i++) { const a = x(i), b = 6 * (src.length + i); d[b] = d[a] + nx[i]; d[b + 1] = d[a + 1] + ny[i]; d[b + 4] = d[a + 4]; }
    const open = step(.3, 1, air ? puffed(air.puff, 1.05) : fill(t - 1.05)); if (open > .01) { inside.moved = true; flap.forEach(([, y, yh, , u], k) => { const i = clamp(u) * NU, i0 = Math.min(NU - 1, Math.floor(i)), base = NV * (NU + 1) + i0; const w = i - i0; inside.d[6 * k] = mix(d[6 * base], d[6 * base + 6], w); inside.d[6 * k + 1] = mix(d[6 * base + 1], d[6 * base + 7], w) - 1.6 + (y - yh) * open; const r = flap[k][3]; inside.d[6 * k + 5] = clamp((k % (NF + 1)) / 3); inside.d[6 * k + 4] = .80 + .22 * r + .07 * Math.sin(17 * u + 1) * (1 - .5 * r); }); }
    const late = air ? puffed(air.puff, 1.5) : fill(t - 1.5), wave = air ? 1.6 * air.s : 2.1 * t; at2.forEach(([u, v], k) => { behind(u, v, late, wave, air || breath, p); const o = 6 * k; back.d[o] = BACK[0] + u * BACK[2] + p[0]; back.d[o + 1] = BACK[1] + v * BACK[3] + p[1]; back.d[o + 4] = p[2]; }); back.moved = true;
    front.moved = true; return open;
  }

  // ---- one of the two pictures, only inside the given parts. Its alpha keeps where the cloth is
  function mixPart(i, parts, s) {
    const A = SETS[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, mixed[i]); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST);
    for (const [x, y, w, h] of parts) {
      const on = ([a, b, c, d]) => a < x + w && a + c > x && b < y + h && b + d > y, cloth = x + w > CLOTH[0]; gl.scissor(x, y, w, h); program2(sprite); turn(); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.uniform4f(sprite.u.mul, 1, 1, 1, 0); show(Q.room, A.room);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(true, true, true, false); gl.uniform4f(sprite.u.mul, 1, 1, 1, 1);
      if (s.sleeping && on([325, 392, 180, 168])) show(Q.asleep, i ? (s.nap ? napPic : asleepFlat) : asleepPic);
      if (!i) { const a = disc(s.m, s.set); if (a > 0 && on(DISC)) { gl.uniform4f(sprite.u.mul, a, a, a, a); show(Q.disc, discPic); gl.uniform4f(sprite.u.mul, 1, 1, 1, 1); } const full = s.air ? puffed(s.air.puff, .75) : fill(s.t - .75), w = s.breath, f = clamp(full + (w?.sway ? w.sway * w.swing * (1 - step(.05, .6, full)) * (.0125 + .01 * Math.sin(swing(w.s) - 2)) : 0)); if (f > 1e-4 && on(SHADE)) { program2(cast); gl.uniform1f(cast.u.t, s.air ? s.air.s % (20 * Math.PI) : s.t); gl.uniform1f(cast.u.f, f); gl.uniform1f(cast.u.w, step(0, .035, f)); show(Q.shade, shadePic); program2(sprite); } }
      if (cloth) { gl.colorMask(true, true, true, true); show(back, A.side); if (s.open > .01) show(inside, A.inside); show(front, A.front); gl.colorMask(true, true, true, false); }
      if (on([514, 522, 44, 30])) show(Q.spool, A.spool); if (!s.sleeping && on(TAIL)) { turn(476, 523, s.a); show(Q.tail, A.tail); } if (on(LEAF)) { turn(171, 625, s.b); show(Q.leaf, A.leaf); }
    }
    gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---- the light of the hour over them
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), IX = { morning: 0, night: 1, rain: 2, cloud: -1 }, art = pics.clouds;
  // four clouds, never two alike, drifting with the wind that fills the curtain; in a light wind about a quarter of an hour to cross the window
  const SKY = document.createElement("canvas"); SKY.width = 340; SKY.height = 450; const c2 = SKY.getContext("2d"); c2.imageSmoothingQuality = "high"; const FLOCK = [[0, .72, 92, 5.2, 60], [1, .60, 196, 3.6, 330], [2, .54, 262, 4.1, 640], [3, .50, 318, 3.1, 250]]; // which, size, height, speed in px a minute, start
  // eighteen stars, small and unlike each other; they hardly twinkle. Seen from 40 minutes after sunset until 45 before sunrise
  const STARS = Array.from({ length: 18 }, (_, i) => { const r = (n) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); }; return [6 + 328 * ((i * .618034 + .13 * r(1)) % 1), 10 + 285 * r(2) ** 1.25, .95 + .8 * r(3) ** 3, .45 + .55 * r(4)]; });
  const stars = (m, sr, ss, s) => { const on = m > 720 ? ease(ss + 40, ss + 80, m) : 1 - ease(sr - 80, sr - 45, m); if (on <= 0) return; c2.globalCompositeOperation = "destination-over"; c2.fillStyle = "#00f"; STARS.forEach(([x, y, r, b], i) => { c2.globalAlpha = on * b * (.93 + .07 * Math.sin(.37 * s + 2.4 * i)); c2.beginPath(); c2.arc(x, y, r, 0, 7); c2.fill(); }); c2.globalAlpha = 1; c2.globalCompositeOperation = "source-over"; };
  const clouds = m => { c2.clearRect(0, 0, 340, 450); for (const [n, s, y, v, at] of FLOCK) { const [x0, y0, w, h] = day.clouds[n], W = w * s, road = 340 + W + 70; c2.drawImage(art, x0, y0, w, h, ((m * v + at) % road) - W, y - h * s / 2, W, h * s); } return SKY; };
  // nine drops on the glass: each gathers for a while, then runs down in two or three pulls, takes the beads in its way and grows; its path clouds over again
  const DR = [[238, 96, 3.6, 150], [271, 212, 2.8, 120], [306, 120, 4, 190], [334, 300, 3, 90], [352, 190, 3.4, 150], [398, 150, 2.8, 170], [431, 262, 3.7, 110], [452, 176, 3, 160], [530, 214, 3.1, 120]];
  const drops = (s, wind) => DR.map(([x, y, r, way], i) => { const T = 46 + i * 9, n = Math.floor((s + i * 23) / T), u = (s + i * 23) - n * T, k = ((n * 37 + i * 11) % 17) / 17, X = x + 16 * (k - .5), a = T * .55, run = .30 * ease(a, a + 2.2, u) + .28 * ease(a + 3.2, a + 5, u) + .42 * ease(a + 6.4, a + 9, u), gone = 1 - ease(a + 9, a + 10.5, u); return { d: [X + run * way * (.05 - wind * .5) + 1.6 * Math.sin(run * 9 + i), y + run * way, (r * ease(0, .5 * T, u) * (1 + .35 * run)) * gone + .01, run > 0 ? 1 - ease(a + 10, T, u) : 0], top: y }; });
  // the leaves of the plant: middle, half length; each answers the wind in its own time, after the curtain
  const LV = [[75, 383, 25], [114, 431, 22], [102, 489, 27], [153, 518, 22], [127, 562, 24], [162, 575, 21], [139, 680, 24], [167, 728, 22], [152, 768, 21]], PLANT = [44, 352, 168, 448];
  const leaves = (t, air, breath) => LV.map(([x, y, r], i) => { const s = breath?.s || 0, late = 1.3 + .22 * i, f = t ? fill(t - late) : air ? puffed(air.puff, late) : 0, T = t || s; return [x, y, r, Math.PI / 180 * ((breath?.sway || 0) * (.9 * Math.sin(.83 * s - .6 * i) + .5 * Math.sin(.37 * s + 1.9 * i)) - f * (4.5 + 2.2 * Math.sin(2.6 * T + 1.7 * i)))]; });

  function hour(g, m, sr, ss, wet, two, st, sun) {
    const u = g.u, ks = day.keys.map(k => ({ ...k, at: (k.from_ === "r" ? sr : ss) + k.min })).sort((a, b) => a.at - b.at); let i = ks.findLastIndex(k => k.at <= m), A, B, t = 0;
    if (i < 0) A = B = ks[0]; else if (i === ks.length - 1) A = B = ks[i]; else { A = ks[i]; B = ks[i + 1]; t = (m - A.at) / (B.at - A.at); }
    const mx = (a, b) => a.map((v, j) => v + (b[j] - v) * t); ["sa", "sb", "sc"].forEach((n, j) => gl.uniform3fv(u[n], mx(rgb(A.sky[j]), rgb(B.sky[j])))); gl.uniform3fv(u.ga, A.room); gl.uniform3fv(u.gb, B.room); gl.uniform1f(u.ia, IX[A.light]); gl.uniform1f(u.ib, IX[B.light]); gl.uniform1f(u.mixt, t);
    ["c1", "c2"].forEach((n, j) => gl.uniform3fv(u[n], mx(rgb(A.cloud[j]), rgb(B.cloud[j])))); gl.uniform1f(u.cover, A.cover + (B.cover - A.cover) * t); gl.uniform3fv(u.cat, mx(A.peak, B.peak)); gl.uniform3fv(u.tn, mx(A.town, B.town)); gl.uniform1f(u.k, sunk(m, ss) * sun); gl.uniform1f(u.ps, paintsky(m, ss) * sun); gl.uniform1f(u.dull, 1 - sun); if (u.st) gl.uniform1f(u.st, st); gl.uniform1f(u.dim, 1 - .55 * ease(ss + 5, ss + 42, m)); gl.uniform1fv(u.on, day.windows.map((w, j) => lit(w, j, m, sr)));
    gl.uniform1f(u.wet, wet); gl.uniform1f(u.two, two); gl.uniform1f(u.rga, A.rainroom && B.rainroom ? A.rainroom + (B.rainroom - A.rainroom) * t : A.rainroom || B.rainroom); gl.uniform1f(u.day, (A.rainroom ? 1 : 0) + ((B.rainroom ? 1 : 0) - (A.rainroom ? 1 : 0)) * t); if (u.rs) gl.uniform3fv(u.rs, mx(A.rainsky, B.rainsky));
heavens(m, sr, ss);
  }
  let heaven = null, second = 0;
  const heavens = (m, sr, ss) => { const k = clouds(heaven ?? m); stars(m, sr, ss, second); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); use(6, cld); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, k); };
  let part = WHOLE, last = {}, had = [false, false]; canvas.width = W; canvas.height = H;
  // where a part of the painting lies on the screen, on whole pixels: the two canvases then agree everywhere, and nothing shifts when the upper one comes or goes
  let view = null, area = WHOLE, args = null;
  const region = (r) => { if (!view) return { part: r, w: r[2], h: r[3] }; const { k, ox, oy, n, dpr, x, y } = view, x0 = Math.floor((ox + r[0] * k) / n + .01) * n, y0 = Math.floor((oy + r[1] * k) / n + .01) * n, x1 = Math.ceil((ox + (r[0] + r[2]) * k) / n - .01) * n, y1 = Math.ceil((oy + (r[1] + r[3]) * k) / n - .01) * n;
    return { part: [(x0 - ox) / k, (y0 - oy) / k, (x1 - x0) / k, (y1 - y0) / k], w: (x1 - x0) / n, h: (y1 - y0) / n, css: `position:absolute;left:${x0 / dpr - x}px;top:${y0 / dpr - y}px;width:${(x1 - x0) / dpr}px;height:${(y1 - y0) / dpr}px` }; };
  const put = (el, r) => { if (view) el.style.cssText = region(r).css; else lay(el, r); };
  const cover = (r) => { if (area === r) return; area = r; const g = region(r); part = g.part; canvas.width = g.w; canvas.height = g.h; };
  function fit() {
    if (gone()) return;
    const stage = under.parentElement, b = stage?.getBoundingClientRect(); if (!b?.width) return; const dpr = devicePixelRatio || 1, x = b.left + scrollX, y = b.top + scrollY, k = b.width * dpr / W, n = Math.max(1, Math.ceil(k / 1.35)); // a very large screen: one painted point for n x n pixels
    if (view && view.k === k && view.x === x && view.y === y && view.dpr === dpr) return; view = { k, ox: x * dpr, oy: y * dpr, n, dpr, x, y };
    const g = region(WHOLE); under.width = g.w; under.height = g.h; put(under, WHOLE); area = null; last.m = last.key = last.live = undefined; if (args) draw(args);
  }
  // the beam goes from the edge of the curtain to the patch, falling .515 for every pixel to the right. Nothing begins or ends inside it: a grain fades in at the curtain and out at the far end
  function motes(air) {
    if (!(air?.motes > .003)) return; const s = air.s; GRAIN.forEach((g, i) => {
      const go = (g.a + g.v * s) % 640, turn = g.q + .8 * air.since, a = go + air.stir * (34 + 26 * Math.sin(turn)) + 9 * Math.sin(g.w * s + g.q), d = g.d + 12 * Math.sin(.77 * g.w * s + 2 * g.q) + air.stir * 24 * Math.cos(turn), x = 742 + a, y = 319 + .515 * (x - 730) + d;
      const b = air.motes * g.b * (.55 + .45 * Math.sin(3.1 * g.w * s + 5 * g.q)) * ease(0, 70, go) * (1 - ease(520, 630, go)) * ease(-8, 26, d) * (1 - ease(164, 198, d));
      for (let c = 0; c < 4; c++) { const o = 6 * (4 * i + c); grains.d[o] = x + (c % 2 ? g.r : -g.r); grains.d[o + 1] = y + (c > 1 ? g.r : -g.r); grains.d[o + 4] = b; } }); grains.moved = true;
    program2(dust); gl.uniform4fv(dust.u.part, part); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); show(grains); gl.disable(gl.BLEND);
  }
  const paint = (g) => { program2(g); bindMoon(); gl.uniform4fv(g.u.part, part); gl.viewport(0, 0, canvas.width, canvas.height); show(Q.all); };

  // small parts painted side by side on the upper canvas, copied from there into the painting underneath, before the upper one gets its own picture
  function dab(g, list) {
    const base = region(WHOLE).part, k = under.width / base[2], done = []; let x = 0, y = 0, row = 0; program2(g); bindMoon();
    for (const r of list) { const a = region(r); if (x + a.w > canvas.width) { x = 0; y += row; row = 0; } if (y + a.h > canvas.height || a.w > canvas.width) throw Error("dab"); gl.uniform4fv(g.u.part, a.part); gl.viewport(x, canvas.height - y - a.h, a.w, a.h); show(Q.all); done.push([a, x, y]); x += a.w; row = Math.max(row, a.h); }
    for (const [a, x, y] of done) flat2.drawImage(canvas, x, y, a.w, a.h, Math.round((a.part[0] - base[0]) * k), Math.round((a.part[1] - base[1]) * k), a.w, a.h);
  }

  function draw(now2) { if (gone() || gl.isContextLost()) return; const { t = 0, minute, rise, set, streaks = 1, sec = 0 } = now2, wet = inSteps(now2.wet ?? 0, 100), sun = inSteps(now2.sun ?? 1, 100), breath = now2.air ?? null, x = now2.more || {}, glass = inSteps(x.glass || 0, 50), fog = inSteps(x.fog || 0, 50), moonAt = moonIn(x.moon), { seen, shine } = moonThrough(moonAt, { wet, sun, fog, cloud: x.cloud }), moonOn = seen > 0 || shine > 0 ? moonAt : null, skl = skyOn(Math.floor(minute * 12) / 12, rise, set, wet, shine), air = !t && breath && (breath.sway || breath.puff || breath.light || breath.motes) ? breath : null; heaven = breath && breath.sky; second = breath?.s || 0; M.wind(breath?.blow || null); let { sleeping, nap: napping } = now2; args = now2;
    const m = Math.floor(minute * 12) / 12; if (sleeping === undefined) { sleeping = asleep(m, rise); napping = nap(m); } // the light moves on every five seconds
    const pose = sleeping ? (napping ? 2 : 1) : 0, need = [sunk(m, set) > 0 && wet < 1 && sun > 0 || shine > 0, sunk(m, set) < 1 || wet > 0 || sun < 1];
    if (pose !== last.pose) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); [pics.masks, pics.masks2].forEach((im, i) => { use(2 + i, maskT[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); }); if (sleeping) { for (const [u, n] of [[2, "asleep-masks"], [3, "asleep-masks2"]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.texSubImage2D(gl.TEXTURE_2D, 0, 325, 392, gl.RGB, gl.UNSIGNED_BYTE, pics[n]); } } had = [false, false]; }
    const full = last.m !== m || last.wet !== wet || last.streaks !== streaks || last.sun !== sun || pose !== last.pose || last.set !== set || last.rise !== rise || last.shine !== shine || last.skl !== skl, inPane = !full && (last.glass !== glass || last.fog !== fog || last.seen !== seen), drift = !full && last.sky !== breath?.sky && wet < 1 && sun > 0 && paintsky(m, set) < 1, moved = last.t !== t || !!air || !!last.air; if (moved) last.open = move(t, air, breath);
    const falls = wet > 0 && streaks > 0, only = air && !air.puff && !falls, was = last.live, live = breath?.light > 0 ? WHOLE : glass > 0 && only ? (need[0] ? WHOLE : skl ? SKYGUST : GUST) : skl && !need[0] && only ? SKYLIT : skl && !need[0] && !falls && (t || air) ? SKYGUST : t || air?.puff ? (need[0] ? WHOLE : GUST) : only ? (need[0] ? BEAM : HEM) : air ? (need[0] ? WHOLE : GUST) : falls ? WINDOW : null, small = only && last.only && last.open <= .01, touch = small && last.beat !== Math.floor(air.s * 5);
    const s = { t, air, breath, m, set, sleeping, nap: napping, open: last.open, a: 4 * (step(10.6, 11.9, t) - step(11.9, 13.2, t)), b: air ? -4 * (puffed(air.puff, .5) - puffed(air.puff, 1.6)) : -2 * (fill(t - .5) - fill(t - 1.6)) * 2 }; if (breath?.sway) s.b += breath.sway * .3 * breath.swing * Math.sin(.7 * breath.s + 1.1 * Math.sin(.19 * breath.s));
    need.forEach((yes, i) => { if (!yes) { had[i] = false; return; } if (!had[i]) mixPart(i, [WHOLE], s); else { const parts = [...(small ? [HEM, ...(touch || full ? [LEAF, ...(i ? [] : CAST)] : [])] : moved ? [CLOTH, LEAF, ...(sleeping || !t && !last.t ? [] : [TAIL]), ...(i ? [] : [SHADE])] : []), ...(!i && full ? [DISC] : [])]; if (parts.length) mixPart(i, parts, s); } had[i] = true; });
    let g = dry; if (wet > 0 || sun < 1 || glass > 0 || fog > 0) { if (!wetLight) { wetLight = lit3(true); now = null; load(7, pics["rain-window"]); } g = wetLight; }
    program2(g); if (full || last.g !== g) hour(g, m, rise, set, wet, need[1] ? 1 : 0, streaks, sun);
    if (drift) heavens(m, rise, set); program2(g); gl.uniform1f(g.u.pas, breath?.light || 0);
    const u = g.u, wind = (x.wind ?? .09) * (x.speed == null ? 1 : .8 + .5 * Math.min(1, Math.max(0, x.speed / 10))); gl.uniform4fv(u.leaf, leaves(t, air, breath).flat()); const fl = t ? fill(t - 1) : air ? puffed(air.puff, 1) : 0; gl.uniform1f(u.skl, skl); gl.uniform1f(u.sw, 60 * fl + (breath?.sway ? 3.6 * breath.sway * breath.swing * Math.sin(swing(breath.s) - 2) : 0));
    if (moonOn) { const q = moonOn, R = Math.PI / 180, dir = (a) => [Math.sin(a * R), -Math.cos(a * R)]; gl.uniform4f(u.moon, q.x, q.y, q.r, seen); gl.uniform4f(u.mdir, ...dir(q.lit), ...dir(q.north)); gl.uniform3f(u.mlit, q.k, shine, q.drop); } else { gl.uniform4f(u.moon, 0, 0, 1, 0); gl.uniform3f(u.mlit, 0, 0, 0); }
    if (u.beads) { const s0 = (sec || 0) % 3600, D = drops(s0, wind); gl.uniform1f(u.tm, s0 % 600); gl.uniform4fv(u.drop, D.flatMap((e) => falls ? e.d : [...e.d.slice(0, 3), e.d[3]])); gl.uniform1fv(u.top, D.map((e) => e.top)); gl.uniform1f(u.beads, glass); gl.uniform1f(u.fog, fog); gl.uniform1f(u.lean, wind); gl.uniform1f(u.much, x.much ?? .5); }
    // what goes to the screen: the whole painting underneath, painted when the light moves on; on top only the part that moves
    const sky = (drift || inPane) && !hides(live) ? [[205, 0, 173, 520], [378, 0, 172, 520]] : [];
    if (live === WHOLE) { cover(WHOLE); paint(g); }
    else {
      if (full || was !== live || moved && !live) { cover(WHOLE); paint(g); flat2.drawImage(canvas, 0, 0); }
      else for (const r of sky) dab(g, [r]);
      if (live) { cover(live); if (!full && touch) dab(g, [PLANT]); paint(g); }
    }
    if (live) motes(breath); const key = live || "none"; if (last.key !== key) { if (live) put(canvas, live); canvas.style.visibility = live ? "visible" : "hidden"; }
    last = { glass, fog, shine, seen, skl, air, breath, only, sky: breath?.sky, beat: air && Math.floor(air.s * 5), m, wet, streaks, sun, pose, set, rise, t, g, live, key, open: last.open };
  }
  let watching = null; // stops fit() from following the window, keeping what is painted
  return { els: [under, canvas], canvas, draw, unwatch() { watching?.(); }, fit(onError) { // with onError nothing is ever thrown from here, neither now nor at a later resize: it is told once, and the watching has stopped. Without it the first call throws
    if (gone()) return; let eye = null; const stop = () => { eye?.disconnect(); eye = null; removeEventListener("resize", again); document.removeEventListener("visibilitychange", again); }, fail = (e) => { stop(); if (!onError) throw e; onError(e); };
    let over = false; const again = () => { if (over || gone() || document.hidden) return; try { fit(); } catch (e) { over = true; fail(e); } };
    bin.push(stop); watching = stop; again(); if (over || gone()) return; try { eye = new ResizeObserver(again); eye.observe(under.parentElement); addEventListener("resize", again); document.addEventListener("visibilitychange", again); } catch (e) { over = true; fail(e); }
  }, dispose, snapshot() { if (gone() || gl.isContextLost()) return null; const r = area, v = view; view = area = null; cover(WHOLE); paint(last.g); motes(last.breath); const k = document.createElement("canvas"); k.width = W; k.height = H; k.getContext("2d").drawImage(canvas, 0, 0); view = v; area = null; cover(r); paint(last.g); motes(last.breath); return k; } };
}
export { asleep, nap };

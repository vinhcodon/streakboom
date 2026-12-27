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
const FRAG = `precision highp float; varying vec2 p; uniform sampler2D sun, flt, mk, mw, li, cld, rw; uniform float two, st, dull, pas; uniform float wet, day, tm, rga; uniform vec3 rs; uniform vec4 drop[9]; uniform vec3 c1, c2; uniform float cover; uniform vec3 sa, sb, sc, ga, gb, cat, tn; uniform float ia, ib, mixt, k, ps, dim; uniform vec4 box[15]; uniform float on[15];
float h(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 L(float i, vec3 g){
 if (i == 1.) { float y = clamp(p.y, .006, .994); return mix(texture2D(li, vec2(p.x, (y + 1.) / 4.)).rgb, texture2D(li, vec2(p.x, (y + 3.) / 4.)).rgb, max(wet, dull)) * 2.2 * g; } // no moon in the rain
 vec2 q = vec2(p.x, clamp(p.y, .006, .994)); return i < 0. ? g : texture2D(li, vec2(q.x, (q.y + i) / 4.)).rgb * 2.2 * g; }
float line(vec2 q, float w, float len, float v, float s){ q.x += q.y * .09; float c = floor(q.x / w), r = h(vec2(c, s)), y = q.y / len - tm * v * (.85 + .3 * r) - r * 37., f = fract(y), on = step(.74, h(vec2(c, floor(y) + s))); float x = abs(fract(q.x / w) - .2 - .6 * h(vec2(s, c))) * w; return on * smoothstep(.95, .15, x) * smoothstep(0., .5, f) * smoothstep(.62, .5, f); }
void main(){ vec4 S4 = texture2D(sun, p), F4 = texture2D(flt, p); vec3 S = S4.rgb, F = F4.rgb; vec4 a = texture2D(mk, p), b = texture2D(mw, p); vec2 q = p * vec2(1672., 941.); float cloth = two > .5 ? F4.a : S4.a; a *= 1. - cloth; float n = h(floor(q));
 vec3 lr = mix(mix(L(ia, ga), L(ib, gb), mixt), L(2., rga * mix(vec3(.86, .94, 1.28), vec3(1.), clamp(rga, 0., 1.))), max(wet, .5 * dull) * day); vec3 room = F * mix(lr, cat * mix(vec3(1.), vec3(.86, .90, .96), wet), b.b);
 float g0 = dot(room, vec3(.3, .5, .2)); room = mix(room, g0 * vec3(1., .985, 1.03) * mix(vec3(.80, .97, 1.36), vec3(1.), clamp(rga, 0., 1.)), .65 * cloth * max(wet, .5 * dull) * day); // the cloth is grey in the rain, as in the painter's rain plate
 float y = clamp(q.y / 447., 0., 1.); vec3 sky = y < .55 ? mix(sa, sb, y / .55) : mix(sb, sc, (y - .55) / .45); sky += (n - .5) * .012; vec4 cl = texture2D(cld, vec2((q.x - 208.) / 340., q.y / 450.)); if (q.x > 208. && q.x < 548. && q.y < 450.) sky = mix(sky, mix(c2, c1, cl.r), cl.a * cover); sky = mix(sky, F * dim * vec3(1., .97, 1.05), ps);
 room *= 1. - .045 * pas; room = mix(room, sky * .8, a.b * .42 * (1. - ps)); // the dull pane follows the sky
 vec3 t = mix(F, vec3(.439, .502, .620), .8 * b.r) * tn;
 for (int i = 0; i < 15; i++) { vec4 w = box[i]; vec2 e = clamp(min(q - w.xy, w.zw - q) + .5, 0., 1.); float o = on[i] * e.x * e.y; t = mix(t, vec3(.925, .722, .455) * (.92 - .1 * mod(float(i), 3.)), o); }

#ifdef RAIN
 vec3 rain = texture2D(rw, vec2((q.x - 205.) / 344., q.y / 520.)).rgb * rs; for (int i = 0; i < 15; i++) { vec4 w = box[i]; vec2 e = clamp(min(q - w.xy, w.zw - q) / 2.2 + .5, 0., 1.); rain += vec3(.50, .36, .19) * on[i] * e.x * e.y * (1. - .45 * day); } // lit windows, softer in the wet air
 float fall = line(q, 7., 34., 21., 1.) * .8 + line(q + 3., 11., 52., 17., 5.); rain += vec3(.16, .17, .19) * fall * mix(.4, .72, day) * st * mix(1., wet, dull);

#endif
 t = mix(t, sc * .9, .35 * b.g);
#ifdef RAIN
 sky = mix(sky, rain * 1.1, dull); t = mix(t, mix(t, rain, .4), dull); sky = mix(sky, rain, wet); t = mix(t, rain, wet); room = mix(room, rain * .86, a.b * .8 * max(wet, dull));
#endif
 vec3 c = room * max(0., 1. - a.r - a.g) + sky * a.r + t * a.g;
#ifdef RAIN
 float pane = max(a.r + a.g, a.b); for (int i = 0; i < 9; i++) { if (st <= 0.) break; vec4 d = drop[i]; vec2 e = (q - d.xy) / vec2(d.z, d.z * 1.35); float r2 = dot(e, e), trail = d.w * smoothstep(1.1, .3, abs(q.x - d.x)) * step(d.y - 46., q.y) * step(q.y, d.y) * (q.y - d.y + 46.) / 46.; c += pane * wet * st * (vec3(.10) * trail * mix(.4, 1., day)); if (r2 < 1.) c = mix(c, c * (.80 + .34 * (e.y * .5 + .5)) + .30 * mix(.45, 1., day) * smoothstep(.42, .0, length(e - vec2(-.3, -.4))), pane * wet * st * smoothstep(1., .72, r2)); }

#endif
 gl_FragColor = vec4(mix(c, S * (1. - .02 * pas), k * (1. - wet) * (1. - .16 * pas)) + (n - .5) / 255., 1.); }`;

const W = 1672, H = 941, WHOLE = [0, 0, W, H], WINDOW = [205, 0, 345, 520], GUST = [152, 0, 688, 666]; // the parts of the painting that move: in rain, in a gust
const CLOTH = [500, 0, 340, 590], TAIL = [425, 510, 66, 42], LEAF = [152, 608, 56, 58], SHADE = [760, 380, 912, 561], DISC = [200, 350, 100, 100];
const HEM = [524, 40, 246, 550], V0 = .08; // what moves when only the hem sways: nothing above V0 of the cloth's height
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
function place(k, t, out, air) {
  const [sx, sy] = src[k], [rx, ry] = rest[k], v = Math.floor(k / (NU + 1)) / NV, u = (k % (NU + 1)) / NU;
  const f = fill(t - .95 * v ** 1.5 - .22 * u * v), g = clamp(fill(t - .5 * v) * 1.5), h = sy / 515; // the hem answers a second after the rail, the free edge last
  const a = 6.2 * v - 2.1 * t + 1.3 * u, wave = Math.sin(a) * v ** 1.4 * 7 * g + Math.sin(1.7 * a + 1) * v * v * 2.4 * g; // one long wave running down, a smaller one on it
  const sway = Math.sin(1.9 * (t - 13.2) - 1.6 * v) * v * v * 4.5 * ease(12.4, 13.8, t) * (1 - ease(13.8, 18.2, t)); // the last slow swing
  out[0] = mix(rx, sx + 9 * h ** 1.7, f) + wave + sway; out[1] = mix(ry, sy - 2 * h * h, f) - (1 + Math.sin(a + .9)) * v * v * 3.4 * g - Math.abs(sway) * .15; out[2] = 1 + .085 * Math.cos(a + .5) * g * Math.min(1, v * 2.5); // light slides over the swell
  hang(v, u, f, air, out);
}
const tip = CURVES.low.reduce((b, p, i) => p[0] > CURVES.low[b][0] ? i : b, 0), LOW = CURVES.low.slice(tip).sort((a, b) => a[0] - b[0]);
const NF = 22, flap = []; // the inside of the cloth, seen under the lifted corner
for (let j = 0; j <= 3; j++) for (let i = 0; i <= NF; i++) { const x = mix(702, 790.5, i / NF), yh = at(CURVES.hem, x, 0), yl = Math.max(yh, at(LOW, x, 0) + 1.4); flap.push([x, mix(yh, yl, j / 3), yh, j / 3, (x - L(yh)) / (R(yh) - L(yh))]); }

const edge = (x) => 778 + (x - 715) * .0835; // the far edge of the large patch of sun

  // the air between the gusts: a slow sway of the hem, and a small puff, which is the first part of a gust, held low
  const puffed = (p, d) => { if (!p) return 0; const a = p.age - d; return p.amp * (ease(0, .42 * p.len, a) - ease(.42 * p.len, p.len, a)); };
  function breeze(k, air, out) {
    const [sx, sy] = src[k], [rx, ry] = rest[k], v = Math.floor(k / (NU + 1)) / NV, u = (k % (NU + 1)) / NU, h = sy / 515, s = air.s, f = puffed(air.puff, .95 * v ** 1.5 + .22 * u * v), g = clamp(puffed(air.puff, .5 * v) * 1.5);
    const a = 6.2 * v - 1.6 * s + 1.3 * u, wave = Math.sin(a) * v ** 1.4 * 7 * g;
    out[0] = mix(rx, sx + 9 * h ** 1.7, f) + wave; out[1] = mix(ry, sy - 2 * h * h, f) - (1 + Math.sin(a + .9)) * v * v * 3.4 * g; out[2] = 1 + .085 * Math.cos(a + .5) * g * Math.min(1, v * 2.5);
    hang(v, u, f, air, out);
  }
  return { place, breeze, puffed, fill, swing, wind: (b) => (blow = b), flap, src, L, R, NU, NV, NF, B, at, mix, clamp, ease };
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

export function Room(pics, day, CURVES) {
  const bin = []; let gone = false; const empty = () => { gone = true; for (const f of bin.splice(0).reverse()) f(); };
  try { return build(pics, day, CURVES, bin, empty, () => gone); } catch (e) { empty(); throw e; } // half built: nothing stays behind
}
function build(pics, day, CURVES, bin, dispose, gone) {
  const M = Cloth(CURVES), { place, breeze, puffed, fill, swing, flap, src, NU, NV, NF, B, mix, clamp } = M, step = M.ease;
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl", { alpha: false, antialias: false }); if (!gl) return null;
  bin.push(() => { canvas.style.visibility = "hidden"; if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext(); }); // last of all
  const own = (kind) => { const o = gl["create" + kind](); bin.push(() => gl["delete" + kind](o)); return o; };
  const under = document.createElement("canvas"); under.width = W; under.height = H; const flat2 = under.getContext("2d", { alpha: false });
  const lay = (el, [x, y, w, h]) => { el.style.cssText = `position:absolute;left:${x / W * 100}%;top:${y / H * 100}%;width:${w / W * 100}%;height:${h / H * 100}%`; }; lay(under, WHOLE); lay(canvas, WHOLE);

  // ---- programs and textures. Units: 0 sun, 1 flat (both mixed here), 2 and 3 masks, 4 lights, 5 sprites, 6 clouds, 7 rain window
  const program = ([v, f]) => { const p = own("Program"); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); gl.deleteShader(o); } ["p", "c", "k"].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || "shader"); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const PIC = ["attribute vec2 p, c; varying vec2 v; void main(){}".replace(/.*/, "attribute vec2 p; uniform vec4 part; varying vec2 v; varying vec2 q; void main(){ v = (part.xy + p * part.zw) / vec2(1672., 941.); gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }"), ""];
  const lit3 = (rain) => { const g = program([PIC[0].replace(/varying vec2 v; varying vec2 q;/, "varying vec2 p2;").replace("v = (part", "p2 = (part"), (rain ? "#define RAIN\n" : "") + FRAG.replace("varying vec2 p;", "varying vec2 p2;").replace("void main(){", "void main(){ vec2 p = p2;").replaceAll("p.x, clamp(p.y", "p2.x, clamp(p2.y").replaceAll("clamp(p.y, .006", "clamp(p2.y, .006").replaceAll("vec2(p.x, (y", "vec2(p2.x, (y")]); gl.useProgram(g.p); ["sun", "flt", "mk", "mw", "li", "", "cld", "rw"].forEach((n, i) => n && g.u[n] && gl.uniform1i(g.u[n], i)); gl.uniform4fv(g.u.box, day.windows.flatMap((w) => w.slice(0, 4))); return g; };
  const sprite = program(SPRITE), cast = program(SHADOW), dry = lit3(false); let wetLight = null;
  for (const g of [sprite, cast]) { gl.useProgram(g.p); gl.uniform1i(g.u.s, 5); }
  const use = (unit, o) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, o); }, plain = () => { for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); };
  const load = (unit, im, f = gl.RGB, pre = false) => { const o = own("Texture"); use(unit, o); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre); if (im) gl.texImage2D(gl.TEXTURE_2D, 0, f, f, gl.UNSIGNED_BYTE, im); plain(); return o; };
  const soft = (im, w, h) => { const k = document.createElement("canvas"); k.width = w; k.height = h; k.getContext("2d").drawImage(im, 0, 0, w, h); const o = load(5, k, gl.RGBA, true); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return o; };
  const maskT = [load(2, pics.masks), load(3, pics.masks2)]; load(4, pics.lights); const cld = load(6, null); let rainPic = null;
  const bare = (im) => { const k = document.createElement("canvas"); k.width = W; k.height = H; const c = k.getContext("2d"); c.drawImage(im, 0, 0); for (const [x, y, w, h] of [[163, 630, 39, 11], [167, 641, 35, 23], [172, 615, 30, 15]]) c.drawImage(im, x + 46, y, w, h, x, y, w, h); return k; }; // the leaf is still painted into the flat room: wall over it, or two would show
  const cut2 = (im) => load(5, im, gl.RGBA, true), SETS = ["", "flat/"].map((d, i) => ({ room: load(5, d ? bare(pics[d + "room"]) : pics[d + "room"]), front: soft(pics[d + "front"], 512, 1024), inside: soft(pics[d + "inside"], 512, 1024), side: soft(pics[d + "side"], 128, 256), spool: cut2(pics[d + "spool"]), tail: cut2(pics[d + "tail"]), leaf: cut2(pics[d + "leaf"]) }));
  const asleepPic = cut2(pics["asleep-sun"]), asleepFlat = cut2(pics["asleep-flat"]), napPic = cut2(pics["nap-flat"]), discPic = cut2(pics.disc), shadePic = load(5, pics.shade);
  const mixed = [0, 1].map((i) => { const o = own("Texture"); use(i, o); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); plain(); const f = own("Framebuffer"); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o, 0); return f; });

  // ---- shapes: x, y, u, v, brightness, cover for each point
  const shape = (n, idx, uv) => { const d = new Float32Array(n * 6); for (let i = 0; i < n; i++) { d[i * 6 + 2] = uv[2 * i]; d[i * 6 + 3] = uv[2 * i + 1]; d[i * 6 + 4] = d[i * 6 + 5] = 1; } const e = own("Buffer"); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); return { d, e, b: own("Buffer"), n: idx.length }; };
  const grid = (nu, nv) => { const a = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; a.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); } return new Uint16Array(a); };
  const EDGE = NV * (NU + 1), inB = ([x, y]) => [(x - B.x) / B.w, y / B.h], rows = [...src, ...src.slice(EDGE)], front = shape(rows.length, grid(NU, NV + 1), rows.flatMap(inB)), inside = shape(flap.length, grid(NF, 3), flap.flatMap(inB)); for (let i = src.length; i < rows.length; i++) front.d[i * 6 + 5] = 0; front.moved = inside.moved = true; // one row more, a pixel below the hem and clear: a smooth edge
  const quad = ([x, y, w, h]) => { const s = shape(4, grid(1, 1), [0, 0, 1, 0, 0, 1, 1, 1]); [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([a, b], i) => { s.d[i * 6] = a; s.d[i * 6 + 1] = b; }); s.moved = true; return s; };
  const Q = { room: quad(WHOLE), side: quad([632, 440, 94, 140]), spool: quad([514, 522, 44, 30]), tail: quad([433, 517, 52, 28]), leaf: quad([158, 614, 43, 46]), asleep: quad([325, 392, 180, 168]), disc: quad(DISC), shade: quad(SHADE), all: quad([0, 0, 1, 1]) };
  let now = null; const program2 = (g) => { if (now !== g) gl.useProgram((now = g).p); };
  const show = (s, o) => { if (o) use(5, o); gl.bindBuffer(gl.ARRAY_BUFFER, s.b); if (s.moved) { gl.bufferData(gl.ARRAY_BUFFER, s.d, gl.DYNAMIC_DRAW); s.moved = false; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.e); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 8); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.drawElements(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0); };
  for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
  const p = [0, 0, 1], hp = [0, 0, 1], turn = (x = 0, y = 0, deg = 0) => gl.uniform4f(sprite.u.turn, x, y, Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180));
  function move(t, air, breath) { const put = (k, o) => (air ? breeze(k, air, o) : place(k, t, o, breath)); // the curtain at second t, or in the air between the gusts
    for (let k = 0; k < src.length; k++) { put(k, p); const o = 6 * k; front.d[o] = p[0]; front.d[o + 1] = p[1]; front.d[o + 4] = p[2]; }
    const d = front.d, x = (i) => 6 * (EDGE + i), nx = [], ny = []; for (let i = 0; i <= NU; i++) { const a = x(Math.max(0, i - 1)), b = x(Math.min(NU, i + 1)), dx = d[b] - d[a], dy = d[b + 1] - d[a + 1], l = Math.hypot(dx, dy) || 1; nx[i] = -dy / l; ny[i] = dx / l; }
    for (let i = 0; i <= NU; i++) { const a = x(i), b = 6 * (src.length + i); d[b] = d[a] + nx[i]; d[b + 1] = d[a + 1] + ny[i]; d[b + 4] = d[a + 4]; }
    const open = step(.3, 1, air ? puffed(air.puff, 1.05) : fill(t - 1.05)); if (open > .01) { inside.moved = true; flap.forEach(([, y, yh, , u], k) => { const i = clamp(u) * NU, i0 = Math.min(NU - 1, Math.floor(i)), base = NV * (NU + 1) + i0; put(base, p); put(base + 1, hp); const w = i - i0; inside.d[6 * k] = mix(p[0], hp[0], w); inside.d[6 * k + 1] = mix(p[1], hp[1], w) - 1.6 + (y - yh) * open; }); }
    front.moved = true; return open;
  }

  // ---- one of the two pictures, only inside the given parts. Its alpha keeps where the cloth is
  function mixPart(i, parts, s) {
    const A = SETS[i]; gl.bindFramebuffer(gl.FRAMEBUFFER, mixed[i]); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST);
    for (const [x, y, w, h] of parts) {
      gl.scissor(x, y, w, h); program2(sprite); turn(); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.uniform4f(sprite.u.mul, 1, 1, 1, 0); show(Q.room, A.room);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.colorMask(true, true, true, false); gl.uniform4f(sprite.u.mul, 1, 1, 1, 1);
      if (s.sleeping) show(Q.asleep, i ? (s.nap ? napPic : asleepFlat) : asleepPic);
      if (!i) { const a = disc(s.m, s.set); if (a > 0) { gl.uniform4f(sprite.u.mul, a, a, a, a); show(Q.disc, discPic); gl.uniform4f(sprite.u.mul, 1, 1, 1, 1); } const full = s.air ? puffed(s.air.puff, .75) : fill(s.t - .75), w = s.breath, f = clamp(full + (w?.sway ? w.sway * w.swing * (1 - step(.05, .6, full)) * (.0125 + .01 * Math.sin(swing(w.s) - 2)) : 0)); if (f > 1e-4) { program2(cast); gl.uniform1f(cast.u.t, s.air ? s.air.s % (20 * Math.PI) : s.t); gl.uniform1f(cast.u.f, f); gl.uniform1f(cast.u.w, step(0, .035, f)); show(Q.shade, shadePic); program2(sprite); } }
      gl.colorMask(true, true, true, true); if (s.open > .01) { show(inside, A.inside); show(Q.side, A.side); } show(front, A.front); gl.colorMask(true, true, true, false);
      show(Q.spool, A.spool); if (!s.sleeping) { turn(476, 523, s.a); show(Q.tail, A.tail); } turn(171, 625, s.b); show(Q.leaf, A.leaf);
    }
    gl.colorMask(true, true, true, true); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---- the light of the hour over them
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), IX = { morning: 0, night: 1, rain: 2, cloud: -1 }, art = pics.clouds;
  // four clouds, never two alike, drifting with the wind that fills the curtain; about 50 minutes to cross the window
  const SKY = document.createElement("canvas"); SKY.width = 340; SKY.height = 450; const c2 = SKY.getContext("2d"); c2.imageSmoothingQuality = "high"; const FLOCK = [[0, .72, 92, 5.2, 60], [1, .60, 196, 3.6, 330], [2, .54, 262, 4.1, 640], [3, .50, 318, 3.1, 250]]; // which, size, height, speed in px a minute, start
  const clouds = m => { c2.clearRect(0, 0, 340, 450); for (const [n, s, y, v, at] of FLOCK) { const [x0, y0, w, h] = day.clouds[n], W = w * s, road = 340 + W + 260; c2.drawImage(art, x0, y0, w, h, ((m * v + at) % road) - W, y - h * s / 2, W, h * s); } return SKY; };
  // nine drops on the glass: each sits for most of a minute, then runs down a little way
  const DR = [[238, 96, 3.6], [271, 212, 2.8], [306, 120, 4], [334, 300, 3], [352, 190, 3.4], [398, 150, 2.8], [431, 262, 3.7], [452, 176, 3], [530, 214, 3.1]];
  const drops = s => DR.flatMap(([x, y, r], i) => { const T = 38 + i * 7, u = ((s + i * 17) % T) / T, run = ease(.86, .97, u); return [x + run * 1.5, y + run * 58, r * ease(0, .12, u) * (1 - ease(.965, 1, u)) + .01, run > 0 && run < 1 ? 1 : 0]; });

  function hour(g, m, sr, ss, wet, two, st, sun) {
    const u = g.u, ks = day.keys.map(k => ({ ...k, at: (k.from_ === "r" ? sr : ss) + k.min })).sort((a, b) => a.at - b.at); let i = ks.findLastIndex(k => k.at <= m), A, B, t = 0;
    if (i < 0) A = B = ks[0]; else if (i === ks.length - 1) A = B = ks[i]; else { A = ks[i]; B = ks[i + 1]; t = (m - A.at) / (B.at - A.at); }
    const mx = (a, b) => a.map((v, j) => v + (b[j] - v) * t); ["sa", "sb", "sc"].forEach((n, j) => gl.uniform3fv(u[n], mx(rgb(A.sky[j]), rgb(B.sky[j])))); gl.uniform3fv(u.ga, A.room); gl.uniform3fv(u.gb, B.room); gl.uniform1f(u.ia, IX[A.light]); gl.uniform1f(u.ib, IX[B.light]); gl.uniform1f(u.mixt, t);
    ["c1", "c2"].forEach((n, j) => gl.uniform3fv(u[n], mx(rgb(A.cloud[j]), rgb(B.cloud[j])))); gl.uniform1f(u.cover, A.cover + (B.cover - A.cover) * t); gl.uniform3fv(u.cat, mx(A.peak, B.peak)); gl.uniform3fv(u.tn, mx(A.town, B.town)); gl.uniform1f(u.k, sunk(m, ss) * sun); gl.uniform1f(u.ps, paintsky(m, ss) * sun); gl.uniform1f(u.dull, 1 - sun); if (u.st) gl.uniform1f(u.st, st); gl.uniform1f(u.dim, 1 - .55 * ease(ss + 5, ss + 42, m)); gl.uniform1fv(u.on, day.windows.map((w, j) => lit(w, j, m, sr)));
    gl.uniform1f(u.wet, wet); gl.uniform1f(u.two, two); gl.uniform1f(u.rga, A.rainroom && B.rainroom ? A.rainroom + (B.rainroom - A.rainroom) * t : A.rainroom || B.rainroom); gl.uniform1f(u.day, (A.rainroom ? 1 : 0) + ((B.rainroom ? 1 : 0) - (A.rainroom ? 1 : 0)) * t); if (u.rs) gl.uniform3fv(u.rs, mx(A.rainsky, B.rainsky));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); use(6, cld); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, clouds(heaven ?? m));
  }
  let heaven = null;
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
  const paint = (g) => { program2(g); gl.uniform4fv(g.u.part, part); gl.viewport(0, 0, canvas.width, canvas.height); show(Q.all); };

  // small parts painted side by side on the upper canvas, copied from there into the painting underneath, before the upper one gets its own picture
  function dab(g, list) {
    const base = region(WHOLE).part, k = under.width / base[2], done = []; let x = 0, y = 0, row = 0; program2(g);
    for (const r of list) { const a = region(r); if (x + a.w > canvas.width) { x = 0; y += row; row = 0; } if (y + a.h > canvas.height || a.w > canvas.width) throw Error("dab"); gl.uniform4fv(g.u.part, a.part); gl.viewport(x, canvas.height - y - a.h, a.w, a.h); show(Q.all); done.push([a, x, y]); x += a.w; row = Math.max(row, a.h); }
    for (const [a, x, y] of done) flat2.drawImage(canvas, x, y, a.w, a.h, Math.round((a.part[0] - base[0]) * k), Math.round((a.part[1] - base[1]) * k), a.w, a.h);
  }

  function draw(now2) { if (gone() || gl.isContextLost()) return; const { t = 0, minute, rise, set, wet = 0, streaks = 1, sun = 1, sec = 0 } = now2, breath = now2.air ?? null, air = !t && breath && (breath.sway || breath.puff) ? breath : null; heaven = breath && breath.sky; M.wind(breath?.blow || null); let { sleeping, nap: napping } = now2; args = now2;
    const m = Math.floor(minute * 12) / 12; if (sleeping === undefined) { sleeping = asleep(m, rise); napping = nap(m); } // the light moves on every five seconds
    const pose = sleeping ? (napping ? 2 : 1) : 0, need = [sunk(m, set) > 0 && wet < 1 && sun > 0, sunk(m, set) < 1 || wet > 0 || sun < 1];
    if (pose !== last.pose) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); [pics.masks, pics.masks2].forEach((im, i) => { use(2 + i, maskT[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); }); if (sleeping) { for (const [u, n] of [[2, "asleep-masks"], [3, "asleep-masks2"]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.texSubImage2D(gl.TEXTURE_2D, 0, 325, 392, gl.RGB, gl.UNSIGNED_BYTE, pics[n]); } } had = [false, false]; }
    const full = last.m !== m || last.wet !== wet || last.streaks !== streaks || last.sun !== sun || pose !== last.pose || last.set !== set || last.rise !== rise || last.sky !== breath?.sky || last.light !== (breath?.light || 0), moved = last.t !== t || !!air || !!last.air; if (moved) last.open = move(t, air, breath);
    const falls = wet > 0 && streaks > 0, only = air && !air.puff && !falls, was = last.live, live = t || air?.puff ? (need[0] ? WHOLE : GUST) : only ? HEM : air ? (need[0] ? WHOLE : GUST) : falls ? WINDOW : null, touch = only && was === HEM && last.beat !== Math.floor(air.s * 8);
    const s = { t, air, breath, m, set, sleeping, nap: napping, open: last.open, a: 4 * (step(10.6, 11.9, t) - step(11.9, 13.2, t)), b: air ? -4 * (puffed(air.puff, .5) - puffed(air.puff, 1.6)) : -2 * (fill(t - .5) - fill(t - 1.6)) * 2 }; if (breath?.sway) s.b += breath.sway * .3 * breath.swing * Math.sin(.7 * breath.s + 1.1 * Math.sin(.19 * breath.s));
    need.forEach((yes, i) => { if (!yes) { had[i] = false; return; } if (!had[i]) mixPart(i, [WHOLE], s); else { const parts = [...(only && was === HEM ? [HEM, ...(touch || full ? [LEAF, ...(i ? [] : CAST)] : [])] : moved ? [CLOTH, LEAF, ...(sleeping || !t && !last.t ? [] : [TAIL]), ...(i ? [] : [SHADE])] : []), ...(!i && full ? [DISC] : [])]; if (parts.length) mixPart(i, parts, s); } had[i] = true; });
    let g = dry; if (wet > 0 || sun < 1) { if (!wetLight) { wetLight = lit3(true); now = null; load(7, pics["rain-window"]); } g = wetLight; }
    program2(g); if (full || last.g !== g) hour(g, m, rise, set, wet, need[1] ? 1 : 0, streaks, sun);
    gl.uniform1f(g.u.pas, breath?.light || 0); if (falls) { const s0 = (sec || 0) % 600; gl.uniform1f(g.u.tm, s0); gl.uniform4fv(g.u.drop, drops(s0)); }
    // what goes to the screen: the whole painting underneath, painted when the light moves on; on top only the part that moves
    if (live === WHOLE) { cover(WHOLE); paint(g); }
    else {
      if (full || was !== live || moved && !live) { cover(WHOLE); paint(g); flat2.drawImage(canvas, 0, 0); }
      if (live) { cover(live); if (touch && !full) dab(g, need[0] ? [LEAF, ...CAST] : [LEAF]); paint(g); }
    }
    const key = live || "none"; if (last.key !== key) { if (live) put(canvas, live); canvas.style.visibility = live ? "visible" : "hidden"; }
    last = { air, sky: breath?.sky, light: breath?.light || 0, beat: air && Math.floor(air.s * 8), m, wet, streaks, sun, pose, set, rise, t, g, live, key, open: last.open };
  }
  let watching = null; // stops fit() from following the window, keeping what is painted
  return { els: [under, canvas], canvas, draw, unwatch() { watching?.(); }, fit(onError) { // with onError nothing is ever thrown from here, neither now nor at a later resize: it is told once, and the watching has stopped. Without it the first call throws
    if (gone()) return; let eye = null; const stop = () => { eye?.disconnect(); eye = null; removeEventListener("resize", again); document.removeEventListener("visibilitychange", again); }, fail = (e) => { stop(); if (!onError) throw e; onError(e); };
    let over = false; const again = () => { if (over || gone() || document.hidden) return; try { fit(); } catch (e) { over = true; fail(e); } };
    bin.push(stop); watching = stop; again(); if (over || gone()) return; try { eye = new ResizeObserver(again); eye.observe(under.parentElement); addEventListener("resize", again); document.addEventListener("visibilitychange", again); } catch (e) { over = true; fail(e); }
  }, dispose, snapshot() { if (gone() || gl.isContextLost()) return null; const r = area, v = view; view = area = null; cover(WHOLE); paint(last.g); const k = document.createElement("canvas"); k.width = W; k.height = H; k.getContext("2d").drawImage(canvas, 0, 0); view = v; area = null; cover(r); paint(last.g); return k; } };
}
export { asleep, nap };

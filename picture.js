// Draws the numbers with WebGL. Every frame, app.js says where each number is and how brightly it glows; looks.js decides on the shape.
const SIZE = 7;                                   // per number: three for its place (see below), how large it is, heat, how white the heat is, how much of its colour it has
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uSize; uniform float uPx; uniform int uPass;
vec4 screen(vec2 p) { return vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.); }
`;
// The place is left, width, height for a box; x, y, radius for a dot; angle, half its width, length for a wedge.
const SHAPE = [HEAD + `in vec2 aCorner; in vec4 aPlace; in vec3 aLook; uniform int uShape; uniform vec2 uMid; uniform float uInner, uLift;
out vec2 vAt; flat out vec4 vPlace; flat out vec3 vLook;
void main() {
  float halo = uPass == 0 ? 1. : 12. * uPx; vPlace = aPlace; vLook = aLook; if (uPass == 1 && aLook.x < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (uShape == 0) { vec2 h = aPlace.yz * .5; vAt = aCorner * (h + halo); gl_Position = screen(vec2(aPlace.x + h.x, uSize.y - uLift - h.y) + vAt); return; }
  if (uShape == 1) { vAt = aCorner * (aPlace.z + halo); gl_Position = screen(aPlace.xy + vAt); return; }
  float a = aPlace.x + aCorner.x * aPlace.y; vec2 dir = vec2(cos(a), sin(a)), side = vec2(-dir.y, dir.x) * aCorner.x;
  vAt = dir * (aCorner.y > 0. ? (aPlace.z + halo) / cos(aPlace.y) : max(0., uInner - halo)) + side * halo; gl_Position = screen(uMid + vAt);
}`, `#version 300 es
precision highp float; precision highp int;
in vec2 vAt; flat in vec4 vPlace; flat in vec3 vLook; out vec4 o; uniform vec3 uColour; uniform float uPx, uDim, uInner, uGap; uniform int uPass, uShape;
void main() {
  float d, up = 1., v = vPlace.w;
  if (uShape == 0) { vec2 h = vPlace.yz * .5; float r = min(3. * uPx, h.x * .45); vec2 q = abs(vAt) - h + r; d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; up = .5 - vAt.y / vPlace.z; }
  else if (uShape == 1) d = length(vAt) - vPlace.z;
  else { float l = length(vAt), a = atan(vAt.y, vAt.x) - vPlace.x; a = abs(mod(a + 3.14159265, 6.2831853) - 3.14159265); d = max(max(l - vPlace.z, uInner - l), l * sin(min(a - vPlace.y, 1.5)) + min(uGap, l * vPlace.y * .16)); up = l / vPlace.z; }
  vec3 hot = mix(uColour, vec3(1.), (.12 + .7 * vLook.y) * max(vLook.x, 0.));      // cools down through the pure colour
  if (uPass == 1) { d = max(d, 0.); o = vec4(uColour * exp(-d * d / (22. * uPx * uPx)) * .42 * vLook.x, 1.); return; }
  float g = .17 + .13 * v; vec3 own = uColour * (.5 + .3 * v);
  if (uShape == 1) { g = .3 + .12 * v; own = uColour * .88; }
  vec3 c = mix(vec3(g, g * 1.02, g * 1.06), own * uDim, vLook.z) * mix(.62, 1., clamp(up, 0., 1.)) * (1. + min(vLook.x, 0.));      // less than no heat: outside the part it works on
  o = vec4(mix(c, hot, clamp(vLook.x, 0., 1.)), clamp(.5 - d, 0., 1.));
}`];
// The line along the tips once the numbers are in order: it runs from the first to the last, then keeps pulsing.
const LINE = [HEAD + `in vec2 aCorner; in vec4 aSeg; in vec2 aRun; out float vAcross, vAlong, vLong, vRun;
void main() { float ext = 15. * uPx; vec2 d = aSeg.zw - aSeg.xy; float l = max(length(d), 1e-4); d /= l; float at = mix(-ext, l + ext, aCorner.x * .5 + .5); vAlong = at; vLong = l; vAcross = aCorner.y * ext; vRun = mix(aRun.x, aRun.y, clamp(at / l, 0., 1.)); gl_Position = screen(aSeg.xy + d * at + vec2(-d.y, d.x) * vAcross); }`, `#version 300 es
precision highp float; precision highp int;
in float vAcross, vAlong, vLong, vRun; out vec4 o; uniform vec3 uColour; uniform float uPx, uAge, uDraw, uCalm;
void main() {
  float age = uAge - vRun * uDraw; if (age < 0.) discard;
  float d = length(vec2(vAcross, max(max(-vAlong, vAlong - vLong), 0.))), core = clamp(1.7 * uPx - d + .5, 0., 1.);
  float run = uCalm * pow(.5 + .5 * cos(6.2832 * (vRun - uAge * .55)), 24.) * smoothstep(.2, 1., age), glow = exp(-d * d / (30. * uPx * uPx)) * (.5 + .4 * run + .4 * exp(-age * 6.));
  o = vec4(max(mix(uColour, vec3(1.), .82 + .18 * run) * core, uColour * glow), 1.);
}`];
// The threads. All of them are laid out beforehand, and one number, the time, decides how far they are drawn.
const THREAD = [HEAD + `in vec2 aCorner; in vec4 aSeg; in vec2 aMore; uniform vec4 uFit; uniform float uHalf, uNow; out float vAcross, vTime; flat out vec2 vMore;
void main() {
  if (aSeg.x > uNow) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 a = uFit.xy + aSeg.xy * uFit.zw, b = uFit.xy + aSeg.zw * uFit.zw, d = b - a; float l = max(length(d), 1e-4), ext = uHalf + 1.; d /= l; float at = mix(-uHalf * .5, l + uHalf * .5, aCorner.x * .5 + .5);
  vAcross = aCorner.y * ext; vTime = mix(aSeg.x, aSeg.z, clamp(at / l, 0., 1.)); vMore = aMore; gl_Position = screen(a + d * at + vec2(-d.y, d.x) * vAcross);
}`, `#version 300 es
precision highp float; precision highp int;
in float vAcross, vTime; flat in vec2 vMore; out vec4 o; uniform vec3 uColour; uniform float uHalf, uNow, uLong, uAge, uDim, uCalm, uFade;
void main() {
  if (vTime > uNow) discard; float v = vMore.x, g = .13 + .2 * v * v, back = (uNow - vTime) / uLong, front = uAge > 0. ? 0. : exp(-back * 28.);
  float run = uAge > 0. ? uCalm * pow(.5 + .5 * cos(6.2832 * (vTime / uLong - uAge * .55)), 24.) * smoothstep(.1, .8, uAge) : 0.;
  vec3 c = mix(vec3(g, g * 1.02, g * 1.06) + uColour * front * .3, uColour * (.42 + .53 * v) * uDim + uColour * front * .3, step(vMore.y, vTime));
  c = mix(c, mix(uColour, vec3(1.), .5), run * .45); o = vec4(c * clamp(uHalf - abs(vAcross) + .5, 0., 1.) * uFade, 1.);
}`];

export function createPicture(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" }); if (!gl) return null;
  const program = ([v, f]) => {
    const p = gl.createProgram(), u = {};
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u };
  };
  const corner = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const strip = ({ p, u }, parts) => {            // one rectangle, drawn once per number or piece of line
    const vao = gl.createVertexArray(), data = gl.createBuffer(), all = parts.reduce((a, [, n]) => a + n, 0) * 4; let at = 0; gl.bindVertexArray(vao);
    const place = (name, n, off, step, div) => { const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, step, off); gl.vertexAttribDivisor(l, div); };
    gl.bindBuffer(gl.ARRAY_BUFFER, corner); place("aCorner", 2, 0, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, data); for (const [name, n] of parts) { place(name, n, at, all, 1); at += n * 4; } gl.bindVertexArray(null);
    return { p, u, of: null, fill: (f) => { gl.bindBuffer(gl.ARRAY_BUFFER, data); gl.bufferData(gl.ARRAY_BUFFER, f, gl.DYNAMIC_DRAW); }, draw: (n) => { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } };
  };
  const shape = strip(program(SHAPE), [["aPlace", 4], ["aLook", 3]]), line = strip(program(LINE), [["aSeg", 4], ["aRun", 2]]), thread = program(THREAD), woven = [0, 1].map(() => strip(thread, [["aSeg", 4], ["aMore", 2]]));

  return {
    size: SIZE,
    // side: 0 or 1 in a race. box: the part of the canvas this side fills, in CSS pixels. look: from looks.js. data: SIZE values per number. tips: the finished line, x and y of each point.
    // age: seconds since the sort was done, negative before. weave: the threads, with now as the time in columns
    draw({ side, box, px, look, data, n, dim, colour, tips, age, long, calm, weave, now }) {
      const w = Math.round(box.w * px), h = Math.round(box.h * px), left = Math.round(box.x * px), low = canvas.height - Math.round(box.y * px) - h;
      gl.clearColor(.062, .066, .073, 1); if (!side) { gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); }      // the first one clears everything, also behind the menus
      gl.viewport(left, low, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(left, low, w, h); if (!n) return;
      const use = (s) => { gl.useProgram(s.p); gl.uniform2f(s.u.uSize, w, h); gl.uniform1f(s.u.uPx, px); gl.uniform3fv(s.u.uColour, colour); }; gl.enable(gl.BLEND);
      if (weave) {
        const s = woven[side], half = Math.max(.5, Math.min(look.step * .3, px + look.step * .045, 3.2 * px));      // the fewer threads, the thicker they are
        if (s.of !== weave) { s.of = weave; s.fill(weave.pieces); }
        use(s); gl.uniform4f(s.u.uFit, look.x(0), look.y(0), look.wide / weave.columns, -look.step); gl.uniform1f(s.u.uHalf, half); gl.uniform1f(s.u.uFade, Math.min(1, .55 + .15 * look.step / px)); gl.uniform1f(s.u.uNow, now); gl.uniform1f(s.u.uLong, weave.columns); gl.uniform1f(s.u.uAge, age); gl.uniform1f(s.u.uDim, dim); gl.uniform1f(s.u.uCalm, calm ? 0 : 1); gl.blendEquation(gl.MAX); s.draw(weave.pieces.length / 6);
      }
      use(shape); const u = shape.u; gl.uniform1f(u.uDim, dim); gl.uniform1i(u.uShape, look.shape); gl.uniform2f(u.uMid, ...(look.mid ?? [0, 0])); gl.uniform1f(u.uInner, look.inner ?? 0); gl.uniform1f(u.uLift, look.lift ?? 0); gl.uniform1f(u.uGap, look.shape === 2 && n <= 256 ? .5 * px : 0);
      shape.fill(data); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); gl.uniform1i(u.uPass, 0); shape.draw(n); gl.blendEquation(gl.MAX); gl.uniform1i(u.uPass, 1); shape.draw(n);
      if (tips && age > 0) {
        const m = tips.length / 2 - 1, seg = new Float32Array(m * 6); for (let i = 0; i < m; i++) seg.set([tips[i * 2], tips[i * 2 + 1], tips[i * 2 + 2], tips[i * 2 + 3], i / m, (i + 1) / m], i * 6);
        use(line); gl.uniform1f(line.u.uAge, age); gl.uniform1f(line.u.uDraw, long); gl.uniform1f(line.u.uCalm, calm ? 0 : 1); line.fill(seg); gl.blendEquation(gl.MAX); line.draw(m);
      }
      gl.blendEquation(gl.FUNC_ADD);
    },
  };
}

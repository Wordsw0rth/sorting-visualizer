// Draws the bars with WebGL. Every frame, app.js says where each bar is, how tall it is and how brightly it glows.
const SIZE = 6;                                   // numbers per bar: left, width, height, heat, how white the heat is, how much of its colour it has
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uSize; uniform float uPx; uniform int uPass;
vec4 screen(vec2 p) { return vec4(p.x / uSize.x * 2. - 1., 1. - p.y / uSize.y * 2., 0., 1.); }
`;
const BAR = [HEAD + `in vec2 aCorner; in vec3 aBox, aLook; out vec2 vAt; out vec2 vHalf; out vec3 vLook; out float vUp, vTall;
void main() {
  float halo = uPass == 0 ? 1. : 12. * uPx; if (uPass == 1 && aLook.x < .02) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vHalf = aBox.yz * .5; vec2 mid = vec2(aBox.x + vHalf.x, uSize.y - vHalf.y); vAt = aCorner * (vHalf + halo); vLook = aLook; vTall = aBox.z / uSize.y;
  vUp = .5 - vAt.y / aBox.z; gl_Position = screen(mid + vAt);
}`, `#version 300 es
precision highp float; precision highp int;
in vec2 vAt, vHalf; in vec3 vLook; in float vUp, vTall; out vec4 o; uniform vec3 uColour; uniform float uPx, uDim; uniform int uPass;
void main() {
  float r = min(3. * uPx, vHalf.x * .45); vec2 q = abs(vAt) - vHalf + r; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  vec3 hot = mix(uColour, vec3(1.), (.12 + .7 * vLook.y) * vLook.x);      // cools down through the pure colour
  if (uPass == 1) { d = max(d, 0.); o = vec4(uColour * exp(-d * d / (22. * uPx * uPx)) * .42 * vLook.x, 1.); return; }
  float g = .17 + .13 * vTall, shade = mix(.62, 1., clamp(vUp, 0., 1.));
  vec3 c = mix(vec3(g, g * 1.02, g * 1.06), uColour * (.5 + .3 * vTall) * uDim, vLook.z) * shade;
  o = vec4(mix(c, hot, min(vLook.x, 1.)), clamp(.5 - d, 0., 1.));
}`];
// The line along the tops of the bars once they are in order: it runs from left to right, then keeps pulsing.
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

export function createBars(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" }); if (!gl) return null;
  const program = ([v, f]) => {
    const p = gl.createProgram(), u = {};
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u };
  };
  const corner = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  const strip = (shader, parts) => {              // one rectangle, drawn once per bar or piece of line
    const { p, u } = program(shader), vao = gl.createVertexArray(), data = gl.createBuffer(), all = parts.reduce((a, [, n]) => a + n, 0) * 4; let at = 0; gl.bindVertexArray(vao);
    const place = (name, n, off, step, div) => { const l = gl.getAttribLocation(p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, step, off); gl.vertexAttribDivisor(l, div); };
    gl.bindBuffer(gl.ARRAY_BUFFER, corner); place("aCorner", 2, 0, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, data); for (const [name, n] of parts) { place(name, n, at, all, 1); at += n * 4; } gl.bindVertexArray(null);
    return { p, u, fill: (f) => { gl.bindBuffer(gl.ARRAY_BUFFER, data); gl.bufferData(gl.ARRAY_BUFFER, f, gl.DYNAMIC_DRAW); }, draw: (n) => { gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } };
  };
  const bar = strip(BAR, [["aBox", 3], ["aLook", 3]]), line = strip(LINE, [["aSeg", 4], ["aRun", 2]]);

  return {
    size: SIZE,
    // box: the part of the canvas this side fills, in CSS pixels. bars: SIZE numbers per bar, in real pixels. tops: the finished line, x and y of each point. age: seconds since the sort was done
    draw({ box, px, bars, n, dim, colour, tops, age, long, calm }) {
      const w = Math.round(box.w * px), h = Math.round(box.h * px), left = Math.round(box.x * px), low = canvas.height - Math.round(box.y * px) - h;
      gl.viewport(left, low, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(left, low, w, h); gl.clearColor(.062, .066, .073, 1); gl.clear(gl.COLOR_BUFFER_BIT); if (!n) return;
      const use = (s) => { gl.useProgram(s.p); gl.uniform2f(s.u.uSize, w, h); gl.uniform1f(s.u.uPx, px); gl.uniform3fv(s.u.uColour, colour); };
      use(bar); gl.uniform1f(bar.u.uDim, dim); bar.fill(bars); gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
      gl.uniform1i(bar.u.uPass, 0); bar.draw(n); gl.blendEquation(gl.MAX); gl.uniform1i(bar.u.uPass, 1); bar.draw(n);
      if (tops && age > 0) {
        const m = tops.length / 2 - 1, seg = new Float32Array(m * 6); for (let i = 0; i < m; i++) seg.set([tops[i * 2], tops[i * 2 + 1], tops[i * 2 + 2], tops[i * 2 + 3], i / m, (i + 1) / m], i * 6);
        use(line); gl.uniform1f(line.u.uAge, age); gl.uniform1f(line.u.uDraw, long); gl.uniform1f(line.u.uCalm, calm ? 0 : 1); line.fill(seg); line.draw(m);
      }
      gl.blendEquation(gl.FUNC_ADD);
    },
  };
}

import { useEffect, useImperativeHandle, useRef } from "react";
import { haptic } from "../../utils";
import { sfxOff, sfxRip } from "../../utils/sfx";

// The foil pack, and tearing it. The cut grows as far as the hand pulls and leans toward it, no two are the same,
// a half tear stays half torn, and the strip rolls up on springs until it comes off. Two canvases, so what's inside can come out between the pack's back and its front.
const PW = 720,
  PH = 960,
  U0 = 0.113,
  U1 = 0.947,
  LOW = 0.07,
  SPAN = 0.14,
  base = u => 0.1455 - 0.0187 * ((u - 0.15) / 0.7); // looks/pack.webp: how big it is, and where its seal ends
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  lerp = (a, b, k) => a + (b - a) * k;
class Spring {
  constructor(x, k, c) {
    Object.assign(this, { x, to: x, v: 0, k, c });
  }
  step(dt) {
    this.v += ((this.to - this.x) * this.k - this.v * this.c) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}

const VS = `#version 300 es
precision highp float; precision highp int; in vec2 a; out vec2 uv; out vec3 vN; uniform vec4 uRect; uniform vec2 uC, uView; uniform float uS, uHinge, uDir, uLift, uRise, uMouth; uniform vec3 uR; uniform int uPart;
mat3 turn(vec3 r){ vec3 c = cos(r), s = sin(r); return mat3(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x) * mat3(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y); }
void main(){ uv = mix(uRect.xy, uRect.zw, a); vec2 z = vec2(${PW}., ${PH}.); vec3 q = vec3((uv - .5) * z, 0.), N = vec3(0., 0., 1.); if (uPart == 3) { gl_Position = vec4(uv * 2. - 1., 0., 1.); return; }
	if (uPart == 2) { float s = abs(uHinge - uv.x) * z.x, R = 54., th = min(s / R, uLift), run = max(0., s - R * uLift), c = cos(th), n = sin(th); q.x = (uHinge - .5) * z.x - uDir * (R * n + run * c); q.z = R * (1. - c) + run * n; q.y -= uRise * s * s / z.x; N = vec3(uDir * n, 0., c); }
	else { float k = exp(-abs(q.y + z.y * .37) / 80.) * uMouth * sin(3.14159 * clamp(uv.x, .1, .95)); q.z += (uPart == 1 ? -10. : 52.) * k; if (uPart == 0) { q.y += 12. * k; N = normalize(vec3(0., -.5 * k, 1.)); } else q.y -= 20. * k; }
	mat3 m = turn(uR); q = m * q; vN = m * N; float w = 1. - q.z * uS / 1500.; vec2 s = uC + q.xy * uS / w; gl_Position = vec4(s.x / uView.x * 2. - 1., 1. - s.y / uView.y * 2., -q.z / 3000., 1.) * vec4(w, w, w, w); }`;
const FS = `#version 300 es
precision highp float; precision highp int; in vec2 uv; in vec3 vN; out vec4 o; uniform sampler2D uPack, uCut; uniform vec2 uTorn, uC, uView; uniform int uPart; uniform float uHinge, uMouth, uGlow, uT, uS; uniform vec3 uInk;
float aa(float d){ return clamp(d / max(length(vec2(dFdx(d), dFdy(d))), 1e-4) + .5, 0., 1.); }
void main(){ if (uPart == 3) { vec2 p = vec2(uv.x, 1. - uv.y) * uView - uC, m = p / (${PW}. * uS); m.y += .5; float a = atan(m.x, -m.y + .12), up = smoothstep(.06, -.1, m.y), far = length(m * vec2(1., .8)); // light out of its mouth
		float ray = .55 + .45 * sin(a * 11. + uT * 1.3) * sin(a * 6. - uT * .9 + 2.), k = uGlow * up * exp(-far * 1.5) * (.35 + .65 * ray) * smoothstep(1.5, .5, abs(a)); k += uGlow * .75 * exp(-26. * (m.y * m.y) - 9. * m.x * m.x); k = clamp(k, 0., 1.); o = vec4(uInk * k, k); return; }
	vec4 c = texture(uPack, uv), q = texture(uCut, vec2(uv.x, .5)); c.rgb /= max(c.a, .001); float cut = ${LOW} + ${SPAN} * (q.r * 255. * 256. + q.g * 255.) / 65535., d = (uv.y - cut) * ${PH}., al = c.a; bool torn = uv.x > uTorn.x && uv.x < uTorn.y;
	if (uPart == 0) { if (torn) { al *= aa(d); c.rgb = mix(vec3(.94, .985, .95), c.rgb, smoothstep(2., 5. + 7. * q.b, d)); } c.rgb *= .9 + .1 * vN.z; }
	else if (uPart == 1) { if (!torn) discard; al *= aa(d + 30. * uMouth) * step(d, 60.); c.rgb = mix(vec3(.52, .76, .6), vec3(.02, .16, .09), smoothstep(-26., 14., d)); }
	else { if (!torn) discard; al *= aa(-d); float f = vN.z; if (!gl_FrontFacing) c.rgb = mix(vec3(.6, .74, .66), vec3(.97, 1., .98), smoothstep(-1., .1, vN.x * .6 - f * .5)); else c.rgb = mix(vec3(.94, .985, .95), c.rgb, smoothstep(2., 5. + 7. * q.b, -d)); c.rgb *= .62 + .38 * abs(f); c.rgb += .5 * pow(clamp(1. - abs(abs(vN.x) - .5) * 2.4, 0., 1.), 4.); }
	o = vec4(c.rgb * al, al); }`;

function surface(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const pr = gl.createProgram();
  for (const [k, s] of [
    [gl.VERTEX_SHADER, VS],
    [gl.FRAGMENT_SHADER, FS],
  ]) {
    const x = gl.createShader(k);
    gl.shaderSource(x, s);
    gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(x));
      return null;
    }
    gl.attachShader(pr, x);
  }
  gl.linkProgram(pr);
  gl.useProgram(pr);
  const X = 64,
    Y = 14,
    v = [],
    n = [];
  for (let y = 0; y <= Y; y++) for (let x = 0; x <= X; x++) v.push(x / X, y / Y);
  for (let y = 0; y < Y; y++)
    for (let x = 0; x < X; x++) {
      const i = y * (X + 1) + x;
      n.push(i, i + 1, i + X + 1, i + 1, i + X + 2, i + X + 1);
    }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(n), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, "a");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const u = new Proxy({}, { get: (o, k) => (o[k] ??= gl.getUniformLocation(pr, k)) }),
    tex = unit => {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, unit ? gl.NEAREST : gl.LINEAR);
    };
  tex(0);
  tex(1);
  gl.uniform1i(u.uPack, 0);
  gl.uniform1i(u.uCut, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let ready = false;
  return {
    pack(img) {
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      ready = true;
    },
    cut(d) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 512, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    },
    start() {
      const r = Math.min(2, window.devicePixelRatio || 1),
        w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
        canvas.width = Math.round(w * r);
        canvas.height = Math.round(h * r);
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(u.uView, w, h);
      return ready;
    },
    draw(part, o) {
      gl.uniform1i(u.uPart, part);
      gl.uniform4f(u.uRect, ...(part === 2 ? [o.torn[0], 0, o.torn[1], 0.23] : [0, 0, 1, 1]));
      gl.uniform2f(u.uC, o.x, o.y);
      gl.uniform1f(u.uS, o.s);
      gl.uniform3f(u.uR, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
      gl.uniform2f(u.uTorn, ...o.torn);
      gl.uniform3f(u.uInk, ...(o.ink ?? [1, 1, 1]));
      for (const [k, v] of [
        ["uHinge", o.hinge],
        ["uDir", o.dir],
        ["uLift", Math.max(0.001, o.lift)],
        ["uRise", o.rise],
        ["uMouth", o.mouth],
        ["uGlow", o.glow ?? 0],
        ["uT", o.t ?? 0],
      ])
        gl.uniform1f(u[k], v);
      gl.drawElements(gl.TRIANGLES, n.length, gl.UNSIGNED_SHORT, 0);
    },
    end() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

/** box: where the sealed pack stands, in the picture's own pixels [x, y, w, h]. ready: what's inside is known, so it may come off. phase: "sealed", "items" (it stands lower, open) or "all" (it's gone).
 *  locked: it can't be torn yet. still: nothing moves by itself.
 *  dark: it's about to give up its best. ink: the color of its light. onStart: someone began to tear. onOff: it's open. children: what's coming out. pull: a ref; its auto() tears the pack by itself. */
export default function Tear({ pull, box, ready, phase, dark, locked, still, ink, onStart, onOff, children }) {
  const back = useRef(null),
    front = useRef(null),
    now = useRef({}),
    st = useRef(null);
  now.current = { box, ready, phase, dark, locked, still, ink, onStart, onOff };
  if (!st.current) {
    const t = (st.current = {
      p: 0,
      want: 0,
      dir: 1,
      q: [0],
      v: [(Math.random() - 0.5) * 0.012],
      noise: Array.from({ length: 512 }, Math.random),
      data: new Uint8Array(2048),
      held: null,
      off: false,
      ticks: 0,
      t: 0,
      lift: new Spring(0, 90, 11),
      rise: new Spring(0, 70, 11),
      mouth: new Spring(0, 120, 13),
      rz: new Spring(0, 200, 13),
      dx: new Spring(0, 200, 15),
      low: new Spring(0, 60, 13),
      glow: new Spring(0, 60, 14),
      strip: null,
    });
    for (let i = 1; i < 512; i++) t.noise[i] = lerp(t.noise[i - 1], t.noise[i], 0.35);
  }
  const grow = to => {
    const t = st.current;
    while (t.q.at(-1) < to) {
      const q = t.q.at(-1),
        run = t.q.length > 1 ? t.v.at(-1) - t.v.at(-2) : 0;
      let v = t.v.at(-1) + run * 0.55 + (Math.random() - 0.5) * 0.0062;
      if (t.aim != null) v += clamp(t.aim - v, -0.03, 0.03) * 0.1;
      t.q.push(q + 0.018 + Math.random() * 0.016);
      t.v.push(clamp(v, -0.012, 0.03));
    }
  };
  const bake = () => {
    const t = st.current;
    for (let i = 0, j = 0; i < 512; i++) {
      const u = i / 511,
        q = t.dir > 0 ? (u - U0) / (U1 - U0) : (U1 - u) / (U1 - U0);
      if (!i || t.dir < 0) j = 0;
      while (j < t.q.length - 2 && t.q[j + 1] < q) j++;
      const a = t.q[j],
        b = t.q[j + 1] ?? a + 1,
        w = lerp(t.v[j], t.v[j + 1] ?? t.v[j], clamp((q - a) / (b - a))),
        k = Math.round(clamp((base(u) + w - LOW) / SPAN) * 65535),
        o = i * 4;
      t.data[o] = k >> 8;
      t.data[o + 1] = k & 255;
      t.data[o + 2] = t.noise[i] * 255;
      t.data[o + 3] = 255;
    }
  };
  useImperativeHandle(pull, () => ({
    auto() {
      const t = st.current;
      if (!t.off) {
        t.self = true;
        begin();
      }
    },
  }));
  const begin = () => {
    const t = st.current;
    if (!t.begun) {
      t.begun = true;
      now.current.onStart?.();
    }
  };
  useEffect(() => {
    const t = st.current,
      A = surface(back.current),
      B = surface(front.current);
    if (!A || !B) {
      t.flat = true;
    }
    if (now.current.still) t.flat = true;
    const img = new Image();
    img.onload = () => {
      A?.pack(img);
      B?.pack(img);
    };
    img.src = "/looks/pack.webp";
    grow(0.1);
    bake();
    A?.cut(t.data);
    B?.cut(t.data);
    let last = performance.now(),
      raf = 0;
    const frame = ms => {
      raf = requestAnimationFrame(frame);
      let dt = clamp((ms - last) / 1000, 0, 0.05);
      last = ms;
      const n = now.current,
        [bx, by, bw, bh] = n.box();
      t.t += n.still ? 0 : dt;
      const held = t.held;
      const top = n.ready ? 1 : 0.86;
      if (t.self && !t.off) t.want = Math.min(top, t.want + dt * 1.7);
      if (t.want > t.p && !t.off) {
        const gap = t.want - t.p;
        t.p = Math.min(t.want, top, t.p + dt * (0.5 + gap * 13));
        grow(t.p + 0.1);
        bake();
        A?.cut(t.data);
        B?.cut(t.data);
        const k = Math.floor(t.p * 20);
        if (k > t.ticks) {
          t.ticks = k;
          sfxRip(t.p);
          if (k % 3 === 0) haptic.select();
          t.rz.v += t.dir * 0.12;
          t.dx.v += t.dir * 30;
        }
        t.dx.to = held ? t.dir * clamp(gap * 60, 0, 16) : 0;
      } else t.dx.to = 0;
      if (t.p >= 0.93 && !t.off) {
        t.off = true;
        t.p = 1;
        t.strip = { x: 0, y: 0, rz: 0, rx: 0, vx: t.dir * 420, vy: -760, wz: t.dir * 1.7, wx: 1.6, t: 0 };
        t.rz.v += t.dir * 1.2;
        sfxOff();
        haptic.success();
        setTimeout(() => now.current.onOff?.(), 240);
      }
      const hint =
          !t.begun && !held && !n.locked && !n.still
            ? Math.max(0, Math.sin((t.t % 3.4) * 3.6 - 6.2)) * (t.t % 3.4 > 1.72 && t.t % 3.4 < 2.6 ? 1 : 0)
            : 0,
        p = Math.max(t.p, hint * 0.085); // every few seconds a corner lifts by itself: it can be pulled
      t.lift.to = t.off
        ? 0.8 + 0.35 * Math.sin(t.t * 9)
        : t.p > 0
          ? held || t.self
            ? 1.2 + 1.15 * Math.min(1, t.p * 2)
            : 0.85 + 0.75 * Math.min(1, t.p * 2)
          : hint * 1.15;
      t.rise.to = t.p > 0 ? (held ? 0.16 : 0.05) : 0;
      t.mouth.to = t.off ? 1 : Math.min(0.55, t.p * 0.8);
      t.low.to = n.phase === "sealed" ? 0 : n.phase === "all" ? 2.4 : 1;
      t.glow.to = n.phase === "all" ? 0 : n.dark ? 1.25 : t.off ? 0.62 : t.p * 0.5;
      const shake = n.dark ? Math.sin(t.t * 47) * 0.011 : 0;
      for (const s of [t.lift, t.rise, t.mouth, t.rz, t.dx, t.low, t.glow]) for (let i = 0; i < 3; i++) s.step(dt / 3);
      const s = bw / PW,
        H = front.current?.clientHeight ?? 800,
        open = clamp(t.low.x),
        o = {
          x: bx + bw / 2 + t.dx.x,
          y:
            by +
            bh / 2 +
            (H * 0.76 - (by + bh * 0.13)) * open +
            Math.max(0, t.low.x - 1) * H * 0.7 +
            Math.sin(t.t * 1.6) * 3 * (1 - open),
          s,
          rz: t.rz.x + shake + (t.off ? 0 : Math.sin(t.t * 0.9) * 0.007),
          ry: held ? t.dir * 0.05 : Math.sin(t.t * 0.6) * 0.05 * (1 - open),
          rx: 0,
          dir: t.dir,
          lift: t.lift.x,
          rise: t.rise.x,
          mouth: t.mouth.x,
          t: t.t,
        };
      const reach = U0 + p * (U1 - U0),
        far = U1 - p * (U1 - U0),
        P = { ...o, torn: t.off ? [-1, 2] : t.dir > 0 ? [-1, reach] : [far, 2], hinge: t.dir > 0 ? reach : far };
      if (A?.start()) {
        if (t.glow.x > 0.01) A.draw(3, { ...P, y: o.y - PH * s * 0.36, x: o.x + 14 * s, glow: t.glow.x, ink: n.ink });
        if (p > 0) A.draw(1, P);
      }
      if (B?.start()) {
        B.draw(0, P);
        if (p > 0 && !t.off) B.draw(2, { ...P, torn: t.dir > 0 ? [0.02, reach] : [far, 0.98] });
        if (t.strip) {
          const z = t.strip;
          z.t += dt;
          z.vy += 2100 * dt;
          z.x += z.vx * dt;
          z.y += z.vy * dt;
          z.rz += z.wz * dt;
          z.rx += z.wx * dt;
          if (z.y < H * 1.4)
            B.draw(2, {
              ...P,
              x: bx + bw / 2 + z.x,
              y: by + bh / 2 + z.y,
              rz: z.rz,
              rx: z.rx,
              torn: [0.02, 0.98],
              hinge: t.dir > 0 ? U1 : U0,
            });
          else t.strip = null;
        }
      }
    };
    raf = requestAnimationFrame(frame);
    // no picture of it moving (a hidden tab, no WebGL): it still opens
    const plain = setInterval(() => {
      if ((t.flat || document.hidden) && t.begun && now.current.ready && !t.off) {
        t.off = true;
        t.p = 1;
        now.current.onOff?.();
      }
    }, 400);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(plain);
      A?.end();
      B?.end();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const spot = e => {
    const r = front.current.getBoundingClientRect(),
      [bx, by, bw, bh] = now.current.box();
    return [(e.clientX - r.left - bx) / bw, (e.clientY - r.top - by) / bh];
  };
  const down = e => {
    const t = st.current;
    if (t.off || locked || phase !== "sealed") return;
    const [u, v] = spot(e);
    t.tap = [e.clientX, e.clientY];
    if (v > -0.12 && v < 0.42) {
      t.held = { u };
      t.aim = v - base(u);
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = e => {
    const t = st.current;
    if (!t.held || t.off) return;
    const [u, v] = spot(e);
    t.aim = v - base(u);
    if (!t.set) {
      if (Math.abs(u - t.held.u) < 0.025) return;
      t.set = true;
      t.dir = u > t.held.u ? 1 : -1;
      begin();
    }
    const q = t.dir > 0 ? (u - U0) / (U1 - U0) : (U1 - u) / (U1 - U0),
      q0 = t.dir > 0 ? (t.held.u - U0) / (U1 - U0) : (U1 - t.held.u) / (U1 - U0);
    t.held.off ??= clamp(q0 - t.p, -0.02, 1);
    t.want = clamp(Math.max(t.want, q - t.held.off));
  };
  const up = e => {
    const t = st.current,
      tap = t.tap && Math.hypot(e.clientX - t.tap[0], e.clientY - t.tap[1]) < 8;
    t.held = null;
    t.tap = null;
    if (tap && !t.off && !locked && phase === "sealed") {
      t.self = true;
      begin();
    }
  };
  const over = { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" };
  return (
    <div
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => {
        st.current.held = null;
      }}
      onClickCapture={e => {
        if (st.current.set) {
          st.current.set = false;
          e.stopPropagation();
        }
      }}
      style={{
        position: "absolute",
        inset: 0,
        touchAction: "none",
        cursor: phase === "sealed" ? (locked ? "default" : "grab") : "pointer",
      }}
    >
      <canvas ref={back} aria-hidden="true" style={over} />
      {children}
      <canvas ref={front} aria-hidden="true" style={over} />
    </div>
  );
}

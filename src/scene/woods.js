// The woods behind the directory: a valley of spruces in the mountains, with mist drifting through it.
//
// Every tree has been grown twig by twig and drawn beforehand in the light of the whole sky, in six layers
// from the nearest trees to the last ridge (scripts/woods). For each point of a layer it is known how bright
// it is, what it covers, how far away it is and how high above the ground. The mist is a real volume that is
// worked out anew for each picture: it lies in the valley, creeps up the slopes, and is lit from beyond the
// upper right corner. Because the distances are known, it goes in between the trees. The wind moves both.
import { SIDE, noise } from "./block.js";
import { RANGES, VIEWS, heights, land } from "./woods/ground.js";
import sheets from "./woods/layers.json";
import wide0 from "./woods/wide-0.webp"; import wide1 from "./woods/wide-1.webp"; import wide2 from "./woods/wide-2.webp";
import wide3 from "./woods/wide-3.webp"; import wide4 from "./woods/wide-4.webp"; import wide5 from "./woods/wide-5.webp"; import wideFar from "./woods/wide-far.webp";
import tall0 from "./woods/tall-0.webp"; import tall1 from "./woods/tall-1.webp"; import tall2 from "./woods/tall-2.webp";
import tall3 from "./woods/tall-3.webp"; import tall4 from "./woods/tall-4.webp"; import tall5 from "./woods/tall-5.webp"; import tallFar from "./woods/tall-far.webp";

const FILES = { wide: [wide0, wide1, wide2, wide3, wide4, wide5, wideFar], tall: [tall0, tall1, tall2, tall3, tall4, tall5, tallFar] };
const STEPS = 5; // through the mist in each layer
const KEPT = 0.92; // of the mist in the pictures before
const ROOM = 0.965; // how much of the drawn picture is seen: the rest is there to move in
const MOVES = [1, 0.5, 0.27, 0.14, 0.07, 0.03]; // how far each layer goes when the eye moves
const BOWS = [0.0038, 0.0019, 0.0008, 0.0003, 0, 0]; // how far the tops of the trees bend in the wind
// Where the light comes from, as slopes from the eye, and how far it reaches.
const LAMP = { wide: [0.32, 0.25, 0.3, 0.23], tall: [0.135, 0.31, 0.17, 0.25] };
const f = (n) => Number(n).toFixed(6);

const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D block; uniform float time; uniform vec4 lamp; uniform vec3 lens; uniform vec4 frame;
in vec2 at;
vec4 look(vec3 p) { return textureLod(block, p, 0.); }
// How steep the look at a point of the drawn picture goes, across and up.
vec2 slope(vec2 q) { vec2 n = (q * 2. - 1.) * lens.xy; float c = cos(lens.z), s = sin(lens.z), d = c - s * n.y; return vec2(n.x, c * n.y + s) / d; }
vec2 place(vec2 uv) { return .5 + (uv - .5) * frame.xy + frame.zw; }
// How much light the mist there would throw to the eye: most near the lamp, and in soft beams.
float glow(vec2 w) {
  vec2 e = w - lamp.xy, g = e / lamp.zw; float a = atan(e.x, -e.y), r = length(e);
  float beams = look(vec3(a * .55, time * .0052, .37)).x * .6 + look(vec3(a * 1.6, time * .0085, .71)).y * .4;
  float clouds = look(vec3(time * .0058, .23, .61)).x;
  return (.033 + .37 * exp(-dot(g, g)) * (1. + (beams - .5) * 1.5 * smoothstep(.04, .3, r))) * (.72 + .56 * clouds);
}`;
const PLAIN = `#version 300 es
in vec2 corner; out vec2 at; void main() { at = corner * .5 + .5; gl_Position = vec4(corner, 0., 1.); }`;
// Two halves of a grey picture become two channels.
const FOLD = `#version 300 es
precision highp float; uniform sampler2D sheet; out vec4 color;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); color = vec4(texelFetch(sheet, p, 0).x, texelFetch(sheet, p + ivec2(0, textureSize(sheet, 0).y / 2), 0).x, 0., 1.); }`;
const MIST = `${HEAD}
uniform sampler2D ground; uniform float toss;
layout(location=0) out vec4 a_; layout(location=1) out vec4 b_; layout(location=2) out vec4 c_; layout(location=3) out vec4 d_;
const float EDGES[8] = float[8](${[...RANGES.map(([from]) => from), RANGES[5][1], 15000].map(f).join(",")});
// How dense the mist is at p: across, up, ahead, in metres.
float dense(vec3 p, bool fine) {
  float far = p.z, deep = log(far / ${f(land.near)}) / ${f(Math.log(land.far / land.near))};
  vec2 g = (texture(ground, vec2(p.x / far / ${f(land.side * 2)} + .5, deep) * vec2(${f((land.wide - 1) / land.wide)}, ${f((land.high - 1) / land.high)}) + vec2(${f(0.5 / land.wide)}, ${f(0.5 / land.high)})).xy * .9 - .45) * far;
  float size = 1. / (70. + far * .2);
  vec3 q = vec3(p.x * size, p.y * size * 1.9, log(far) * 2.1) * .5 + vec3(-.025, -.005, .01) * time;
  q += (look(q * .43 + vec3(0., 0., time * .011)).xyz - .5) * .56;
  float large = look(q * .31).x, bank = look(q * .62 + .37).y, round_ = look(q * .8 + vec3(0., 0., time * .013)).w;
  // The sea of mist on the floor of the valley.
  float thick = 12. + far * .07, top = g.y + thick * (.62 + (large - .5) * 4.6 + (round_ - .55) * 2.2);
  float sea = smoothstep(0., thick * .55, top - p.y);
  // Shreds that hang on the slopes.
  float above = max(p.y - g.x, 0.), shred = smoothstep(.49, .66, bank * .62 + round_ * .38) * exp(-above / (16. + far * .042)) * smoothstep(-.4, 1.2, above / 16.);
  float much = sea * (.55 + round_ * .9) + shred * 1.3;
  if (fine) much *= smoothstep(.12, .85, look(q * 2.3 + vec3(0., 0., time * .024)).w + much * .35);
  return much / (52. + far * .2);
}
void main() {
  vec2 w = slope(place(at)); float light = glow(w), through = 1., sum = 0.;
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), off = fract(grain + toss);
  vec2 kept[7];
  for (int i = 0; i < 7; i++) {
    float from = EDGES[i], grow = pow(EDGES[i + 1] / from, 1. / ${STEPS}.);
    for (int s = 0; s < ${STEPS}; s++) {
      float far = from * pow(grow, off), long_ = from * (grow - 1.);
      vec3 p = vec3(w * far, far).xyz;
      // Thin haze everywhere, less of it high up.
      float haze = exp(-max(p.y, 0.) / 1100.) / 3000., much = i < 6 ? dense(p, true) : 0., all = much + haze;
      if (all > 1e-6) {
        float shade = much > 1e-5 ? dense(p + vec3(.42, .62, .2) * (12. + far * .045), false) * (52. + far * .2) : 0.;
        float stops = exp(-all * long_), lit = light * (.36 + 1.5 * exp(-1.5 * shade));
        sum += through * (1. - stops) * lit; through *= stops;
      }
      from *= grow;
    }
    kept[i] = vec2(through, sum);
  }
  a_ = vec4(kept[0], kept[1]); b_ = vec4(kept[2], kept[3]); c_ = vec4(kept[4], kept[5]); d_ = vec4(kept[6], 0., 1.);
}`;
const layer = (i) => `
  if (left > .004) {
    vec2 u = q + eye * ${f(MOVES[i])}; u.y = 1. - u.y;
    vec2 cell = vec2(${f((i % 3) / 3)}, ${f(Math.floor(i / 3) / 2)}), in_ = clamp(u, .003, .997) * vec2(${f(1 / 3)}, .25);
    ${BOWS[i] ? `u.x += texture(far, cell + in_ + vec2(0., .25)).x * wind(u.x * ${f(1 + i * 0.7)} + ${f(i * 0.37)}) * ${f(BOWS[i])};` : ""}
    vec2 s = textureGrad(l${i}, vec2(u.x, (u.y - band[${i}].x) * band[${i}].y), across * vec2(1., band[${i}].y), up * vec2(1., band[${i}].y)).xy;
    s.y *= step(band[${i}].x, u.y);
    if (s.y > .002) {
      float t = texture(far, cell + in_).x; vec2 m = mix(m${i}, m${i + 1}, t);
      float tree = pow(s.x, 2.2) * band[${i}].z;
      dark += left * s.y * (tree * (.1 + 3.4 * light) * m.x + m.y);
      pale += left * s.y * (tree * 5.2 * m.x + (1. - m.x) * day(m, light));
      left *= 1. - s.y;
    }
  }`;
const SHOW = `${HEAD}
uniform sampler2D l0, l1, l2, l3, l4, l5, far, ma, mb, mc, md; uniform vec3 band[6]; uniform vec2 eye; uniform float day_, flip, bright; out vec4 color;
float wind(float x) { float gust = look(vec3(x * .9 - time * .045, .31, time * .017)).x - .32; return gust * 2.2 + (.25 + gust) * .8 * sin(time * 1.35 + x * 61.) + .22 * sin(time * 2.3 + x * 143.); }
// By day the mist is white, and only a little greyer where it is thick.
float day(vec2 m, float light) { return min(1., .72 + .5 * light + .16 * m.y / (1.02 - m.x) / max(light, .02)); }
void main() {
  vec2 uv = flip > .5 ? vec2(at.x, 1. - at.y) : at, q = place(uv), w = slope(q), across = vec2(dFdx(q.x), 0.), up = vec2(0., dFdy(q.y));
  vec4 a = texture(ma, uv), b = texture(mb, uv), c = texture(mc, uv), d = texture(md, uv);
  vec2 m0 = vec2(1., 0.), m1 = a.xy, m2 = a.zw, m3 = b.xy, m4 = b.zw, m5 = c.xy, m6 = c.zw;
  float light = glow(w), left = 1., dark = 0., pale = 0.;${[0, 1, 2, 3, 4, 5].map(layer).join("")}
  // The sky: high, slow, even clouds.
  float veil = look(vec3(w * vec2(1.1, 2.6) + vec2(-time * .0055, 0.), time * .004)).x * .65 + look(vec3(w * vec2(2.9, 6.1) + vec2(-time * .009, .4), time * .006)).y * .35;
  dark += left * (light * (.42 + .62 * veil) * d.x + d.y);
  pale += left * mix(.8 + .28 * veil + .1 * light, day(d.xy, light), 1. - d.x);
  float night = pow(clamp(dark * bright, 0., 1.), 1. / 1.95), white = mix(.945, pow(clamp(pale, 0., 1.), 1. / 2.2) * .945, .84);
  // Light mode prints light dark on paper (index.js), so by day this is what comes out right after that.
  float ink = pow(clamp((1. - white / .945) / .985, 0., 1.), 1. / 1.12);
  float speck = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; // hides the steps in the dark
  color = vec4(vec3(mix(night, ink, day_) + speck / 255.), 1.);
}`;

export class Woods {
  // `flip` turns the picture upside down, the way a texture wants it.
  constructor(canvas, { bright = 1, flip = false } = {}) {
    const gl = this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) throw new Error("The woods cannot be drawn here");
    Object.assign(this, { canvas, bright, flip, can: 1, share: 1, count: 0, fresh: 0, many: 0, late: 0, took: 0, sets: {} });
    this.fine = gl.getExtension("EXT_texture_filter_anisotropic");
    this.passes = Object.fromEntries(Object.entries({ fold: FOLD, mist: MIST, show: SHOW }).map(([name, code]) => [name, this.pass(code)]));
    gl.bindVertexArray(gl.createVertexArray());
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.ground = this.map(gl.RG8, land.wide, land.high);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, land.wide, land.high, gl.RG, gl.UNSIGNED_BYTE, Uint8Array.from(atob(heights), (c) => c.charCodeAt(0)));
  }

  // Everything it needs before it can be drawn. `aspect` says which view comes first.
  async fill(aspect) {
    const { gl } = this, [data] = await Promise.all([noise(), this.load(aspect < 1 ? "tall" : "wide", true)]);
    this.block = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.block);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, SIDE, SIDE, SIDE, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    for (const [name, value] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", gl.REPEAT], ["WRAP_T", gl.REPEAT], ["WRAP_R", gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_${name}`], value);
    await this.learned();
    return this;
  }

  // The pictures of one view. They go to the graphics card one by one, so nothing has to wait for long.
  async load(view) {
    if (this.sets[view]) return;
    const { gl } = this, set = this.sets[view] = { ready: false, layers: [] };
    const bitmaps = await Promise.all(FILES[view].map(async (url) => createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" })));
    await this.learned();
    if (gl.isContextLost()) return;
    for (const [i, bitmap] of bitmaps.entries()) {
      const { width, height } = bitmap, raw = this.map(gl.R8, width, height, i < 6 ? gl.NEAREST : gl.LINEAR);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RED, gl.UNSIGNED_BYTE, bitmap);
      bitmap.close();
      if (i === 6) set.far = raw;
      else {
        const one = this.layer(gl.RG8, width, height / 2, 1, 1 + Math.floor(Math.log2(Math.max(width, height / 2))));
        this.run("fold", one, {}, { sheet: raw });
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, one.map);
        gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.deleteTexture(raw.map); gl.deleteFramebuffer(one.into); set.layers.push(one);
      }
      await new Promise((done) => { setTimeout(done, 0); });
    }
    const { height, layers } = sheets[view];
    set.band = layers.flatMap(({ top, end, gain }) => [top / height, height / (end - top), gain]);
    set.ready = true; this.fresh = 0;
  }

  pass(code) {
    const { gl } = this, made = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, PLAIN], [gl.FRAGMENT_SHADER, code]]) { const shader = gl.createShader(kind); gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(made, shader); }
    gl.bindAttribLocation(made, 0, "corner");
    gl.linkProgram(made);
    return { made };
  }
  // The graphics card learns its part beside the page, where it can.
  learned() {
    const { gl } = this, later = gl.getExtension("KHR_parallel_shader_compile"), all = Object.values(this.passes);
    this.learning ||= (async () => {
      if (later) while (!gl.isContextLost() && !all.every(({ made }) => gl.getProgramParameter(made, later.COMPLETION_STATUS_KHR))) await new Promise((done) => { setTimeout(done, 30); });
      for (const one of all) {
        const { made } = one;
        if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(made).map((shader) => gl.getShaderInfoLog(shader)).join(" ") || "The woods cannot be drawn");
        one.set = {};
        for (let i = 0; i < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i += 1) { const name = gl.getActiveUniform(made, i).name.replace("[0]", ""); one.set[name] = gl.getUniformLocation(made, name); }
      }
    })();
    return this.learning;
  }

  map(kind, wide, high, filter = this.gl.LINEAR, levels = 1) {
    const { gl } = this, map = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, map);
    gl.texStorage2D(gl.TEXTURE_2D, levels, kind, wide, high);
    for (const [name, value] of [["MIN_FILTER", filter], ["MAG_FILTER", filter], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
    return { map, wide, high };
  }
  // Something to draw into, with one or more pictures at once.
  layer(kind, wide, high, many = 1, levels = 1) {
    const { gl } = this, maps = Array.from({ length: many }, () => this.map(kind, wide, high, gl.LINEAR, levels)), into = gl.createFramebuffer(), at = maps.map((_, i) => gl.COLOR_ATTACHMENT0 + i);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into);
    maps.forEach(({ map }, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, at[i], gl.TEXTURE_2D, map, 0));
    gl.drawBuffers(at);
    return { maps, map: maps[0].map, into, wide, high };
  }

  // One pass into a layer, or onto the canvas.
  run(name, into, values, maps = {}) {
    const { gl } = this, { made, set } = this.passes[name];
    gl.useProgram(made);
    gl.bindFramebuffer(gl.FRAMEBUFFER, into ? into.into : null);
    gl.viewport(0, 0, into ? into.wide : this.canvas.width, into ? into.high : this.canvas.height);
    if (set.block) { gl.uniform1i(set.block, 0); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, this.block); }
    Object.entries(maps).forEach(([key, { map }], i) => { if (!set[key]) return; gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, map); gl.uniform1i(set[key], i + 1); });
    for (const [key, value] of Object.entries(values)) if (set[key]) { if (key === "band") gl.uniform3fv(set[key], value); else { const list = [value].flat(); gl[`uniform${list.length}f`](set[key], ...list); } }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // How large it is on the screen. `most` is how many points it may have, in millions, and `soft` how many
  // of them the mist is worked out for.
  resize(width, height, most = this.most, soft = this.soft) {
    const { gl } = this, points = (width * height) / 1e6, part = Math.min(1, Math.sqrt((most * Math.min(1, this.can * 1.7)) / points)), fog = Math.min(0.5, Math.sqrt((soft * this.can) / points));
    Object.assign(this, { width, height, most, soft, aspect: width / height, fresh: 0 });
    [this.canvas.width, this.canvas.height] = [width, height].map((n) => Math.max(2, Math.round(n * part)));
    if (this.fog) { this.fog.maps.forEach(({ map }) => gl.deleteTexture(map)); gl.deleteFramebuffer(this.fog.into); }
    this.fog = this.layer(gl.RGBA16F, ...[width, height].map((n) => Math.max(2, Math.round(n * fog))), 4);
    this.load(this.aspect < 1 ? "tall" : "wide").catch(() => {});
  }

  // Not every device can do this much sixty times a second. `gap` is how long ago the last picture was,
  // `goal` how long that should be. When they keep coming late, first the mist gets fewer points, and only
  // then the trees. If that does not help, something else is the reason, and it gets them back.
  pace(gap, goal) {
    if (gap > 400) { this.many = this.late = this.took = 0; return; }
    this.many += 1; this.took += gap;
    if (gap > Math.max(goal * 1.45, 20.5)) this.late += 1;
    if (this.many < 40) return;
    const each = this.took / this.many, { late, tried } = this;
    this.many = this.late = this.took = 0; this.tried = null;
    if (tried && each > tried.each * 0.88) { this.can = tried.can; this.settled = true; this.resize(this.width, this.height); }
    else if (late > 12 && this.can > 0.2 && !this.settled) { this.tried = { each, can: this.can }; this.can *= 0.6; this.resize(this.width, this.height); }
  }

  // The picture at a moment. `eye` is where it is looked at from, `day` from 0 to 1 is light mode. `whole` is
  // for one that stands by itself: its mist has to be fine at once, while in the others it gathers.
  draw(time, eye = [0, 0], day = 0, whole = false) {
    const { gl, sets } = this, want = this.aspect < 1 ? "tall" : "wide", view = sets[want]?.ready ? want : Object.keys(sets).find((name) => sets[name].ready);
    if (!this.block || !view || !this.fog || gl.isContextLost()) return false;
    const { width, height, tan, up } = VIEWS[view], own = width / height, set = sets[view], fit = [Math.min(1, this.aspect / own) * ROOM, Math.min(1, own / this.aspect) * ROOM];
    const all = { time: time + 40, lamp: LAMP[view], lens: [tan * own, tan, up], frame: [...fit, 0, 0] };
    if (whole) this.fresh = 0;
    for (let i = whole ? 24 : 1; i > 0; i -= 1) {
      this.fresh += 1; this.count += 1;
      const old = whole ? 1 - 1 / this.fresh : Math.min(KEPT, 1 - 1 / this.fresh);
      gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 - old); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
      this.run("mist", this.fog, { ...all, toss: (this.count * 0.61803398875) % 1 }, { ground: this.ground });
      gl.disable(gl.BLEND);
    }
    const [ma, mb, mc, md] = this.fog.maps, [l0, l1, l2, l3, l4, l5] = set.layers;
    this.run("show", null, { ...all, band: set.band, eye, day_: day, flip: this.flip ? 1 : 0, bright: this.bright }, { l0, l1, l2, l3, l4, l5, far: set.far, ma, mb, mc, md });
    return true;
  }

  end() { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}

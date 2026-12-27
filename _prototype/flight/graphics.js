// A thin layer over WebGL 2: programs, blocks and sheets of numbers, and drawing into them.
import { VERTEX } from "./dust.js";

export class Graphics {
  constructor(canvas, options = {}) {
    const gl = this.gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", ...options });
    if (!gl) throw new Error("WebGL 2 is needed");
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("No half floats to draw into");
    this.plain = gl.createVertexArray(); gl.bindVertexArray(this.plain);
    this.later = gl.getExtension("KHR_parallel_shader_compile"); this.clock = gl.getExtension("EXT_disjoint_timer_query_webgl2");
    this.frames = new Map(); this.named = 0; this.asked = []; this.timing = []; this.fine = new Set();
  }

  program(fragment, vertex = VERTEX) {
    const { gl } = this, made = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([kind, code]) => { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(made, s); return [s, code]; });
    gl.linkProgram(made);
    return { made, parts };
  }

  // Waits until a program is ready, without holding up the page.
  async done(one) {
    const { gl } = this, { made, parts } = one;
    while (this.later && !gl.getProgramParameter(made, this.later.COMPLETION_STATUS_KHR)) await new Promise((r) => { setTimeout(r, 15); });
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) {
      const say = parts.map(([s, code]) => { const log = gl.getShaderInfoLog(s); if (!log) return ""; const at = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] || 0); return `${log}\n${code.split("\n").slice(Math.max(0, at - 2), at + 1).join("\n")}`; }).join("\n");
      throw new Error(say.trim() || gl.getProgramInfoLog(made));
    }
    one.set = {};
    for (let i = 0, n = gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i < n; i += 1) { const { name, type } = gl.getActiveUniform(made, i); one.set[name.replace("[0]", "")] = [gl.getUniformLocation(made, name), type]; }
    return one;
  }

  use(one, maps, values) {
    const { gl } = this; let unit = 0;
    gl.useProgram(one.made);
    for (const [name, map] of Object.entries(maps)) {
      if (!one.set[name]) continue;
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(map.kind, map.id); gl.uniform1i(one.set[name][0], unit); unit += 1;
    }
    this.say(one, values);
  }

  say(one, values) {
    const { gl } = this;
    for (const [name, v] of Object.entries(values)) {
      if (!one.set[name]) continue;
      const [at, type] = one.set[name];
      if (type === gl.INT || type === gl.BOOL) gl.uniform1i(at, v);
      else if (type === gl.FLOAT) { if (v.length) gl.uniform1fv(at, v); else gl.uniform1f(at, v); }
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v); else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v); else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v); else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, v);
    }
  }

  texture(kind, size, format, { smooth = true, repeat = false, levels = 1 } = {}) {
    const { gl } = this, id = gl.createTexture(); this.named += 1;
    gl.bindTexture(kind, id);
    if (size.length === 3) gl.texStorage3D(kind, levels, gl[format], ...size); else gl.texStorage2D(kind, levels, gl[format], ...size);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : smooth ? gl.LINEAR : gl.NEAREST); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(kind, gl.TEXTURE_WRAP_S, wrap === gl.REPEAT && repeat !== "deep" ? wrap : gl.CLAMP_TO_EDGE); gl.texParameteri(kind, gl.TEXTURE_WRAP_T, wrap === gl.REPEAT && repeat !== "deep" ? wrap : gl.CLAMP_TO_EDGE);
    if (size.length === 3) gl.texParameteri(kind, gl.TEXTURE_WRAP_R, wrap);
    return { kind, id, size, format, name: `t${this.named}` };
  }

  // A block of numbers, a sheet, and a pile of sheets.
  block(size, format, options) { return this.texture(this.gl.TEXTURE_3D, size, format, options); }
  sheet(w, h, format, options) { return this.texture(this.gl.TEXTURE_2D, [w, h], format, options); }
  pile(w, h, many, format, options) { return this.texture(this.gl.TEXTURE_2D_ARRAY, [w, h, many], format, options); }
  // New sheets are cleared at once. Else the browser does it when they are first used, and holds up a frame.
  wipe(...all) {
    const { gl } = this; gl.clearColor(0, 0, 0, 0);
    for (const one of all) { this.into(one.size[2] ? Array.from({ length: one.size[2] }, (_, i) => [one, i]) : [one]); gl.clear(gl.COLOR_BUFFER_BIT); }
  }
  free(...all) {
    for (const one of all) {
      if (!one) continue;
      for (const [key, frame] of this.frames) if (key.split(/[.,]/).includes(one.name)) { this.gl.deleteFramebuffer(frame); this.frames.delete(key); }
      this.gl.deleteTexture(one.id);
    }
  }

  // Draw into sheets, or into slices of blocks and piles ([block, slice]). No targets: onto the canvas.
  // `where` is the part to draw to: x, y, width, height.
  into(targets, where) {
    const { gl } = this;
    if (!targets) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(...(where || [0, 0, gl.canvas.width, gl.canvas.height])); return; }
    const list = targets.map((t) => (Array.isArray(t) ? t : [t, -1])), deep = list.some(([t]) => t.kind === gl.TEXTURE_3D);
    // One frame for each block, whose slice is changed all the time, and one for each fixed set of targets.
    const key = list.map(([t, slice]) => (deep ? t.name : `${t.name}.${slice}`)).join(); let frame = this.frames.get(key); const fresh = !frame;
    if (fresh) { frame = gl.createFramebuffer(); this.frames.set(key, frame); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    if (fresh || deep) list.forEach(([t, slice], i) => { if (slice < 0) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.id, 0); else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t.id, 0, slice); });
    if (fresh) {
      gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
      // Can it be drawn into? Asking makes the page wait, so once for every kind is enough.
      const what = list.map(([t]) => `${t.kind}${t.format}`).join();
      if (!this.fine.has(what)) { const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER); if (ok !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Cannot draw into this: ${ok}`); this.fine.add(what); }
    }
    gl.viewport(...(where || [0, 0, list[0][0].size[0], list[0][0].size[1]]));
  }

  draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  // How long the graphics chip works on something, in thousandths of a second. The answer comes some
  // frames later, and not in every browser.
  timed(work, then) {
    const { gl, clock } = this;
    if (!clock || this.timing.length > 60) { work(); return; }
    const query = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, query); work(); gl.endQuery(clock.TIME_ELAPSED_EXT); this.timing.push([query, then]);
  }

  // Waits until everything is drawn. Only for measuring.
  wait() { const { gl } = this; this.into(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }

  // The numbers in a small sheet, at once. The page waits for it.
  read(sheet) { const { gl } = this, [w, h] = sheet.size, numbers = new Float32Array(w * h * 4); this.into([sheet]); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, numbers); return numbers; }

  // The same without waiting: they come some frames later, when `answers` finds them.
  ask(sheet, then) {
    const { gl } = this, [w, h] = sheet.size, numbers = new Float32Array(w * h * 4), store = gl.createBuffer();
    this.into([sheet]);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, store); gl.bufferData(gl.PIXEL_PACK_BUFFER, numbers.byteLength, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.asked.push({ store, numbers, then, sign: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) });
  }
  answers() {
    const { gl, clock } = this;
    while (this.timing.length && gl.getQueryParameter(this.timing[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [query, then] = this.timing.shift(), took = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(query);
      if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) then(took);
    }
    this.asked = this.asked.filter(({ store, numbers, then, sign }) => {
      if (gl.getSyncParameter(sign, gl.SYNC_STATUS) !== gl.SIGNALED) return true;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, store); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, numbers); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(store); gl.deleteSync(sign); then(numbers);
      return false;
    });
  }
}

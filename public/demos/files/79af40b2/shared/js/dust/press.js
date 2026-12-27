import { Flock } from "./flock.js";
import { strewn } from "./grains.js";

// Draws words of dust: round spots of light, with soft edges at any size, that add up as light does.
// It works in a worker (letters.worker.js) or, where there is none to be had, on the page itself.
const PLACE = `#version 300 es
in vec4 grain; uniform vec2 screen; uniform vec3 at, small; out float seen, reach, across;
void main() {
  // A word can be drawn smaller than it is, around its middle. Its grains come closer together then.
  seen = grain.w * pow(small.z, .7); reach = grain.z * at.z * pow(small.z, .6) + .5; across = ceil(reach * 2.) + 1.;
  vec2 to = ((grain.xy - small.xy) * small.z + small.xy + at.xy) * at.z / screen * 2. - 1.;
  gl_Position = seen > .004 ? vec4(to.x, -to.y, 0., 1.) : vec4(2., 2., 2., 1.); gl_PointSize = across;
}`;
const SPOT = `#version 300 es
precision highp float;
in float seen, reach, across; out vec4 light;
void main() { light = vec4(.957, .961, .973, 1.) * seen * clamp(reach - length(gl_PointCoord - .5) * across, 0., 1.); }`;

class Ink {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) throw new Error("No WebGL2 here");
    const program = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, PLACE], [gl.FRAGMENT_SHADER, SPOT]]) {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, code); gl.compileShader(shader); gl.attachShader(program, shader);
    }
    gl.bindAttribLocation(program, 0, "grain");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || "The letters cannot be drawn");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.enable(gl.SCISSOR_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    [this.screen, this.at, this.small] = ["screen", "at", "small"].map((name) => gl.getUniformLocation(program, name));
  }
  // Empties as much of the canvas as is asked for, from its upper left corner.
  clear(wide, high) {
    const { gl } = this, foot = gl.drawingBufferHeight - high;
    gl.viewport(0, foot, wide, high); gl.scissor(0, foot, wide, high);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.screen, wide, high);
  }
  draw({ flock: { now: grains }, small }, x, y, ratio) {
    const { gl } = this;
    gl.uniform3f(this.at, x, y, ratio); gl.uniform3f(this.small, ...small);
    gl.bufferData(gl.ARRAY_BUFFER, grains, gl.STREAM_DRAW);
    gl.drawArrays(gl.POINTS, 0, grains.length / 4);
  }
  free() { this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}

const fit = (canvas, { width, height, ratio }) => {
  const wide = Math.max(1, Math.round(width * ratio)), high = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== wide || canvas.height !== high) { canvas.width = wide; canvas.height = high; }
  return [wide, high];
};

// Each word has a canvas of its own where it stands. On its way there it can be drawn on the air
// instead, a canvas as large as the screen. `tell` hears how far a word is: "here" with its first
// picture, "stands" when all of it has arrived, "near" once it is in its own place as well as on the
// air, "gone" when nothing is left of it, and "lost" when there is nothing to draw with.
export class Press {
  constructor(tell) { this.tell = tell; this.words = new Map(); this.frame = this.last = 0; this.sky = this.bench = null; this.run = this.run.bind(this); }

  // Everything the page asks for arrives here: which of these, for which word, and what it needs.
  take([what, id, ...rest]) {
    try { this[what](id, ...rest); } catch (error) { this.tell("lost", 0, String(error?.message || error)); }
  }

  air(_, canvas, room) { this.sky = { canvas, room, ink: new Ink(canvas) }; }
  room(_, room) { if (this.sky) { this.sky.room = room; this.sky.stale = true; this.wake(); } }
  clear() { this.sky?.ink.free(); this.sky = null; for (const word of this.words.values()) if (word.at) { word.at = null; this.stir(word); } }

  // `plan` is what grains.js measured, `room` where the word's own canvas lies around its letters.
  word(id, canvas, plan, room) { this.words.set(id, { id, canvas, room, flock: new Flock(strewn(plan), plan.size), pen: canvas?.getContext("2d") || null, rate: 1, at: null, small: [0, 0, 1], both: false, begun: false, here: false, told: true, awake: false }); }
  lay(id, plan, room) { const word = this.words.get(id), { pointer } = word.flock; word.flock.lay(strewn(plan), plan.size); word.flock.pointer = pointer; word.room = room; word.told = true; word.at = null; word.both = false; this.stir(word); }
  drop(id) { this.words.delete(id); if (this.sky) { this.sky.stale = true; this.wake(); } }

  stand(id, at = null) { const word = this.words.get(id); word.flock.recall(); word.flock.off = false; word.flock.end = 0; word.begun = true; word.told = false; word.at = this.sky ? at : null; this.stir(word); }
  gather(id, field, at = null, slow = 1) { const word = this.words.get(id); word.flock.gather(...field, slow); this.go(word, at); }
  follow(id, other, at, apart, field) { const word = this.words.get(id), from = this.words.get(other); word.flock.follow(from.flock, ...apart, ...field); from.told = false; this.stir(from); this.go(word, at); }
  scatter(id, field) { const word = this.words.get(id); word.flock.scatter(...field); word.told = false; this.stir(word); }
  // Its own canvas gets its size now: a browser needs a moment to show one that has just changed.
  go(word, at) { Object.assign(word, { begun: true, at: this.sky ? at : null, told: false, rate: 1, both: false }); if (word.at && word.canvas) fit(word.canvas, word.room); this.stir(word); }

  // Whether it is still on the air, where it is by now, and how fast it goes. To come off it, it is
  // drawn in both places until the page has turned from the one to the other.
  move(id, at) { const word = this.words.get(id); if (word?.at) { word.at = at; this.stir(word); } }
  land(id) { const word = this.words.get(id); if (word?.at && word.canvas && !word.both) { word.both = true; this.stir(word); this.tell("near", id); } }
  home(id) { const word = this.words.get(id); if (word?.at) { word.at = null; word.both = false; this.stir(word); } }
  hurry(id, rate) { const word = this.words.get(id); if (word) word.rate = rate; }
  shrink(id, small) { const word = this.words.get(id); if (word) { word.small = small; this.stir(word); } }
  point(id, at) { const word = this.words.get(id); if (word && (word.flock.pointer || at)) { word.flock.pointer = at; this.stir(word); } }

  // Until it has been told how to come in, there is nothing of it to be seen.
  stir(word) { if (!word.begun) return; word.awake = true; if (this.sky) this.sky.stale = true; this.wake(); }
  wake() { if (!this.frame) { this.last = 0; this.frame = requestAnimationFrame(this.run); } }

  run(now) {
    const gap = this.last ? Math.min(0.04, (now - this.last) / 1000) : 1 / 120, { sky } = this;
    let again = false;
    this.frame = 0; this.last = now;
    try {
      for (const word of this.words.values()) {
        if (!word.awake) continue;
        const { flock } = word, moves = flock.step(gap * word.rate);
        if (sky) sky.stale = true;
        if (!word.at || word.both) this.print(word);
        if (!word.here) { word.here = true; this.tell("here", word.id); }
        if (flock.stands && !word.told) {
          word.told = true;
          this.tell(flock.off ? "gone" : "stands", word.id);
          if (!flock.off && !word.both) { this.land(word.id); if (word.both) this.print(word); }
        }
        word.awake = moves;
        again ||= word.awake;
      }
      if (sky?.stale) {
        sky.stale = false;
        sky.ink.clear(...fit(sky.canvas, sky.room));
        for (const word of this.words.values()) if (word.at) { sky.ink.draw(word, ...word.at, sky.room.ratio); sky.stale = again; }
      }
      if (sky?.ink.gl.isContextLost() || this.bench?.ink.gl.isContextLost()) throw new Error("The graphics card went away");
    } catch (error) { this.tell("lost", 0, String(error?.message || error)); return; }
    if (again || sky?.stale) this.frame ||= requestAnimationFrame(this.run);
  }

  // One bench for all of them: a browser gives a page only a few canvases of this kind.
  print(word) {
    const { canvas, pen, room } = word;
    if (!canvas) return;
    const [wide, high] = fit(canvas, room);
    if (!this.bench) { const sheet = typeof OffscreenCanvas === "undefined" ? document.createElement("canvas") : new OffscreenCanvas(wide, high); this.bench = { sheet, ink: new Ink(sheet) }; }
    const { sheet, ink } = this.bench;
    if (sheet.width < wide || sheet.height < high) { sheet.width = Math.max(sheet.width, wide); sheet.height = Math.max(sheet.height, high); }
    ink.clear(wide, high);
    ink.draw(word, -room.left, -room.top, room.ratio);
    pen.globalCompositeOperation = "copy";
    pen.drawImage(sheet, 0, 0, wide, high, 0, 0, wide, high);
  }

  end() { cancelAnimationFrame(this.frame); this.words.clear(); this.sky?.ink.free(); this.bench?.ink.free(); this.sky = this.bench = null; }
}

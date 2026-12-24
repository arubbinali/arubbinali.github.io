// Shaders, built beside the page and not in its way. three.js asks the graphics driver for
// each one at the moment it is first drawn with, and the whole page waits for the answer:
// seconds of it, on a first visit. Here they are all asked for up front, built at the same
// time, and nothing is drawn before they are there.
import { VarNode } from "three/webgpu";

// Hands the page back to the visitor for a moment.
export const breathe = () => new Promise((done) => { window.setTimeout(done, 0); });

// While it writes a shader, three.js works out the type of a variable each time it is asked,
// all the way back through what the variable was made of. In a long shader that is most of
// the work, so here the answers are kept. The shaders come out the same, letter for letter.
function keepTypes() {
  const { prototype } = VarNode, plain = prototype.getNodeType, known = new WeakMap();
  prototype.getNodeType = function getNodeType(builder) {
    if (builder.buildStage === "setup") return plain.call(this, builder);
    let types = known.get(builder);
    if (!types) known.set(builder, types = new Map());
    let type = types.get(this);
    if (type === undefined) types.set(this, type = plain.call(this, builder));
    return type;
  };
  return () => { prototype.getNodeType = plain; };
}

// Something the graphics card works out, under WebGPU.
async function pipelineFor(backend, pipeline, bindings) {
  const { device } = backend, layout = device.createPipelineLayout({ bindGroupLayouts: bindings.map((group) => backend.get(group).layout) });
  const { module } = backend.get(pipeline.computeProgram);
  backend.get(pipeline).pipeline = await device.createComputePipelineAsync({ compute: module, layout });
}

// The same under WebGL 2. three.js asks how it went right after it ordered the program, and
// has to wait for that. So it is stopped there, and does it again when the program is done.
async function programFor(backend, pipeline, bindings) {
  const { gl } = backend, make = () => Object.getPrototypeOf(backend).createComputePipeline.call(backend, pipeline, bindings);
  const instead = (ways) => { Object.assign(gl, ways); try { make(); } finally { for (const key of Object.keys(ways)) delete gl[key]; } };
  const enough = {}, program = gl.createProgram(), nothing = () => {};
  try { instead({ createProgram: () => program, getProgramParameter: () => { throw enough; } }); } catch (error) { if (error !== enough) throw error; }
  const later = gl.getExtension("KHR_parallel_shader_compile");
  while (later && !gl.getProgramParameter(program, later.COMPLETION_STATUS_KHR)) await new Promise((done) => { window.setTimeout(done, 30); });
  instead({ createProgram: () => program, attachShader: nothing, transformFeedbackVaryings: nothing, linkProgram: nothing });
}

export class Builder {
  constructor(renderer) { this.renderer = renderer; this.waiting = []; this.forget = keepTypes(); }

  // Something that will be drawn into a target, or onto the screen.
  async drawing(object, camera, target = null) {
    const { renderer } = this;
    renderer.setRenderTarget(target);
    this.waiting.push(renderer.compileAsync(object, camera));
    renderer.setRenderTarget(null);
    await breathe();
  }

  // Something the graphics card will work out. three.js can only build these on the spot, so
  // for a moment this stands in for the step where it would, and leaves the running out.
  async computing(node) {
    const { backend } = this.renderer, build = backend.isWebGPUBackend ? pipelineFor : programFor;
    backend.createComputePipeline = (pipeline, bindings) => { this.waiting.push(build(backend, pipeline, bindings)); };
    backend.compute = () => {};
    try { this.renderer.compute(node); } finally { delete backend.createComputePipeline; delete backend.compute; }
    await breathe();
  }

  done() { this.forget(); return Promise.all(this.waiting); }
}

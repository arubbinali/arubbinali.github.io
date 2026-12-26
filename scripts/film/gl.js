// A little help with the graphics card.
export function kit(canvas) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  for (const name of ["EXT_color_buffer_float", "OES_texture_float_linear", "EXT_float_blend"]) if (!gl.getExtension(name)) console.warn("missing", name);
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic"), most = gl.getParameter(sharp.MAX_TEXTURE_MAX_ANISOTROPY_EXT);

  function program(vertex, fragment) {
    const made = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const one = gl.createShader(type); gl.shaderSource(one, `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${text}`); gl.compileShader(one);
      if (!gl.getShaderParameter(one, gl.COMPILE_STATUS)) throw new Error(`${gl.getShaderInfoLog(one)}\n${text.split("\n").map((l, i) => `${i + 3} ${l}`).join("\n")}`);
      gl.attachShader(made, one);
    }
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made));
    const places = {}, units = {}; let unit = 0;
    for (let i = 0; i < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i += 1) {
      const { name, type } = gl.getActiveUniform(made, i), plain = name.replace("[0]", "");
      places[plain] = [gl.getUniformLocation(made, name), type];
      if (type === gl.SAMPLER_2D) units[plain] = unit++;
    }
    const put = { [gl.FLOAT]: (l, v) => gl.uniform1f(l, v), [gl.INT]: (l, v) => gl.uniform1i(l, v), [gl.FLOAT_VEC2]: (l, v) => gl.uniform2f(l, v[0], v[1]), [gl.FLOAT_VEC3]: (l, v) => (v.length > 3 ? gl.uniform3fv(l, v) : gl.uniform3f(l, v[0], v[1], v[2])), [gl.FLOAT_VEC4]: (l, v) => gl.uniform4f(l, v[0], v[1], v[2], v[3]), [gl.FLOAT_MAT3]: (l, v) => gl.uniformMatrix3fv(l, false, v) };
    return { made, use(values) {
      gl.useProgram(made);
      for (const name in values) {
        const place = places[name]; if (!place) continue;
        if (place[1] === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + units[name]); gl.bindTexture(gl.TEXTURE_2D, values[name].id ?? values[name]); gl.uniform1i(place[0], units[name]); } else put[place[1]](place[0], values[name]);
      }
    } };
  }
  function texture(source, { colour = true, mips = true, repeat = gl.CLAMP_TO_EDGE } = {}) {
    const id = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, id);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, colour ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat);
    if (mips) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, most);
    return { id, wide: source.width, high: source.height };
  }
  function target(wide, high, format = gl.RGBA16F, linear = true) {
    const id = gl.createTexture(), frame = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, id); gl.texStorage2D(gl.TEXTURE_2D, 1, format, wide, high);
    for (const side of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, side, linear ? gl.LINEAR : gl.NEAREST);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, id, 0);
    return { id, frame, wide, high };
  }
  const into = (to) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.frame : null); gl.viewport(0, 0, to ? to.wide : canvas.width, to ? to.high : canvas.height); };
  const plain = gl.createVertexArray();
  const all = () => { gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const quad = () => { gl.bindVertexArray(plain); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  function points(lists) { // [numbers, how many for each]
    const id = gl.createVertexArray(); gl.bindVertexArray(id);
    lists.forEach(([numbers, each], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, numbers, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, each, gl.FLOAT, false, 0, 0); });
    const many = lists[0][0].length / lists[0][1];
    return (some = many) => { gl.bindVertexArray(id); gl.drawArrays(gl.POINTS, 0, some); };
  }
  return { gl, program, texture, target, into, all, quad, points };
}
export const WHOLE = "out vec2 at; void main() { vec2 k = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); at = k * .5 + .5; gl_Position = vec4(k, 0., 1.); }";

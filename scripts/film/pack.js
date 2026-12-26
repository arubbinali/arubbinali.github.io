// Pictures into a film: the last picture as the numbers an encoder wants, and the coded pieces as an MP4 file.
/* global VideoEncoder, VideoFrame */
import { WHOLE } from "./gl.js";

// Y, Cb and Cr after BT.709, limited range, 4:2:0, with 8 or 10 bits. The colour samples sit on the left of each pair, as players expect.
function planes(K, source, wide, high, bits) {
  const { gl, program, target, into, all } = K, each = bits > 8 ? 2 : 4, to = target(wide / each, high * 1.5, gl.RGBA8, false);
  const turn = program(WHOLE, `out vec4 o; uniform sampler2D map; uniform vec2 size; uniform float bits; uniform vec2 lean;
float chance(vec2 p) { vec3 k = fract(vec3(p.xyx) * .1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
vec3 rgb(ivec2 p) { return clamp(texelFetch(map, ivec2(clamp(p.x, 0, int(size.x) - 1), int(size.y) - 1 - p.y), 0).rgb, 0., 1.); }
float sample_(int x, int y) {
  int w = int(size.x), h = int(size.y); float top = bits > 8. ? 4. : 1., v; vec2 at;
  if (y < h) { v = 16. + 219. * dot(rgb(ivec2(x, y)), vec3(.2126, .7152, .0722)); at = vec2(x, y); }
  else {
    int part = (y - h) / (h / 4), n = ((y - h) % (h / 4)) * w + x, cx = (n % (w / 2)) * 2, cy = (n / (w / 2)) * 2; vec3 c = vec3(0.);
    for (int i = -1; i < 2; i++) for (int j = 0; j < 2; j++) c += rgb(ivec2(cx + i, cy + j)) * (i == 0 ? .25 : .125);
    float l = dot(c, vec3(.2126, .7152, .0722)); v = 128. + 224. * (part == 0 ? (c.b - l) / 1.8556 : (c.r - l) / 1.5748) + (part == 0 ? lean.x : lean.y); at = vec2(cx, cy) + float(part + 1) * 511.;
  }
  return floor(v * top + chance(at));
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  if (bits > 8.) { float a = sample_(p.x * 2, p.y), b = sample_(p.x * 2 + 1, p.y); o = vec4(mod(a, 256.), floor(a / 256.), mod(b, 256.), floor(b / 256.)) / 255.; }
  else o = vec4(sample_(p.x * 4, p.y), sample_(p.x * 4 + 1, p.y), sample_(p.x * 4 + 2, p.y), sample_(p.x * 4 + 3, p.y)) / 255.;
}`);
  const step = bits > 8 ? 2 : 1, layout = [{ offset: 0, stride: wide * step }, { offset: wide * high * step, stride: (wide / 2) * step }, { offset: wide * high * step * 1.25, stride: (wide / 2) * step }];
  // lean: moves the colours by parts of a step, against an encoder that moves them the other way.
  return (timestamp, duration, lean = [0, 0]) => {
    const data = new Uint8Array(wide * high * 1.5 * step); gl.disable(gl.BLEND); into(to); turn.use({ map: source, size: [wide, high], bits, lean }); all(); gl.readPixels(0, 0, to.wide, to.high, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return new VideoFrame(data, { format: bits > 8 ? "I420P10" : "I420", codedWidth: wide, codedHeight: high, timestamp, duration, layout, colorSpace: { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: false } });
  };
}

// ---- MP4
const bytes = (...parts) => { const all = parts.flat(9).map((p) => (typeof p === "number" ? Uint8Array.of(p) : typeof p === "string" ? new TextEncoder().encode(p) : p)), out = new Uint8Array(all.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of all) { out.set(p, at); at += p.length; } return out; };
const u16 = (v) => Uint8Array.of(v >> 8, v & 255), u32 = (v) => Uint8Array.of(v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, v & 255), zeros = (n) => new Uint8Array(n);
const box = (name, ...parts) => { const inside = bytes(...parts); return bytes(u32(inside.length + 8), name, inside); }, full = (name, version, flags, ...parts) => box(name, version, u32(flags).slice(1), ...parts);
const list = (numbers) => { const out = new Uint8Array(numbers.length * 4), view = new DataView(out.buffer); numbers.forEach((n, i) => view.setUint32(i * 4, n)); return out; };

// AV1 comes as units. The one that only says "next picture" does not belong into a file, the first one describes the film.
const units = (data) => { const out = []; let at = 0; while (at < data.length) { const head = data[at], kind = (head >> 3) & 15, more = (head >> 2) & 1; let p = at + 1 + more, size = 0; for (let i = 0; i < 8; i += 1) { const b = data[p++]; size |= (b & 127) << (i * 7); if (!(b & 128)) break; } out.push({ kind, from: at, body: p, to: p + size }); at = p + size; } return out; };
const strip = (data) => bytes(...units(data).filter((x) => x.kind !== 2).map((x) => data.subarray(x.from, x.to)));
function about(data) { // the box that describes AV1, from its sequence header
  const one = units(data).find((x) => x.kind === 1), body = data.subarray(one.body, one.to); let at = 0; const bits = (n) => { let v = 0; for (let i = 0; i < n; i += 1) { v = v * 2 + ((body[at >> 3] >> (7 - (at & 7))) & 1); at += 1; } return v; };
  const profile = bits(3); bits(1); if (bits(1)) throw new Error("still picture"); if (bits(1)) throw new Error("timing info is not read here"); const delay = bits(1), points = bits(5) + 1; let level = 0, tier = 0;
  for (let i = 0; i < points; i += 1) { bits(12); const l = bits(5), t = l > 7 ? bits(1) : 0; if (delay && bits(1)) bits(4); if (!i) { level = l; tier = t; } }
  const wb = bits(4) + 1, hb = bits(4) + 1; const wide = bits(wb) + 1, high = bits(hb) + 1; if (bits(1)) { bits(4); bits(3); } bits(3); bits(1); bits(1); bits(1); bits(1); const order = bits(1); if (order) { bits(1); bits(1); } const tools = bits(1) ? 2 : bits(1); if (tools > 0 && !bits(1)) bits(1); if (order) bits(3); bits(3);
  const deep = bits(1), mono = profile === 1 ? 0 : bits(1), told = bits(1), colour = told ? [bits(8), bits(8), bits(8)] : null, range = bits(1);
  return { box: box("av1C", 0x81, (profile << 5) | level, (tier << 7) | (deep << 6) | (mono << 4) | 0b1100, 0, data.slice(one.from, one.to)), text: { profile, level, tier, wide, high, deep, mono, colour, range } };
}
function mp4({ codec, wide, high, rate, chunks, description }) { // chunks: { data, key }
  const av1 = codec.startsWith("av01"), told = av1 ? about(chunks[0].data) : { box: box("avcC", new Uint8Array(description)), text: {} }, data = av1 ? chunks.map((c) => strip(c.data)) : chunks.map((c) => c.data), scale = rate * 256, long = chunks.length * 256;
  const matrix = list([0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000]), entry = box(av1 ? "av01" : "avc1", zeros(6), u16(1), zeros(16), u16(wide), u16(high), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(0xffff), told.box, box("colr", "nclx", u16(1), u16(1), u16(1), 0), box("pasp", u32(1), u32(1)));
  const start = box("ftyp", "isom", u32(512), "isom", "iso2", av1 ? "av01" : "avc1", "mp41");
  const moov = (offset) => box("moov", full("mvhd", 0, 0, u32(0), u32(0), u32(scale), u32(long), u32(0x10000), u16(0x100), zeros(10), matrix, zeros(24), u32(2)),
    box("trak", full("tkhd", 0, 3, u32(0), u32(0), u32(1), u32(0), u32(long), zeros(8), u16(0), u16(0), u16(0), u16(0), matrix, u32(wide * 65536), u32(high * 65536)),
      box("mdia", full("mdhd", 0, 0, u32(0), u32(0), u32(scale), u32(long), u16(0x55c4), u16(0)), full("hdlr", 0, 0, u32(0), "vide", zeros(12), "film", 0),
        box("minf", full("vmhd", 0, 1, zeros(8)), box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))),
          box("stbl", full("stsd", 0, 0, u32(1), entry), full("stts", 0, 0, u32(1), u32(data.length), u32(256)), full("stss", 0, 0, u32(chunks.filter((c) => c.key).length), list(chunks.flatMap((c, i) => (c.key ? [i + 1] : [])))), full("stsc", 0, 0, u32(1), u32(1), u32(data.length), u32(1)), full("stsz", 0, 0, u32(0), u32(data.length), list(data.map((d) => d.length))), full("stco", 0, 0, u32(1), u32(offset)))))));
  const all = data.reduce((n, d) => n + d.length, 0), place = start.length + moov(0).length + 8;
  return { file: new Blob([start, moov(place), u32(all + 8), new TextEncoder().encode("mdat"), ...data], { type: "video/mp4" }), about: told.text };
}

// ---- The encoder. For each picture: `quality` is its quantiser, and `key` says that a player can start there.
async function recorder({ codec, wide, high, rate = 60, hard = "prefer-hardware" }) {
  const chunks = [], kind = codec.startsWith("av01") ? "av1" : "avc"; let description, wrong = null, before = -1, sent = 0;
  const encoder = new VideoEncoder({ output: (c, meta) => { if (meta?.decoderConfig?.description && !description) description = meta.decoderConfig.description; if (c.timestamp <= before) wrong = new Error("pictures out of order"); before = c.timestamp; const data = new Uint8Array(c.byteLength); c.copyTo(data); chunks.push({ data, key: c.type === "key", timestamp: c.timestamp }); }, error: (e) => { wrong = e; } });
  const how = { codec, width: wide, height: high, framerate: rate, hardwareAcceleration: hard, latencyMode: "quality", bitrateMode: "quantizer", ...(kind === "avc" ? { avc: { format: "avc" } } : {}) };
  const can = await VideoEncoder.isConfigSupported(how); if (!can.supported) throw new Error(`not supported: ${JSON.stringify(how)}`); encoder.configure(how);
  return {
    chunks,
    async add(frame, quality, key) { if (wrong) throw wrong; encoder.encode(frame, { keyFrame: key, [kind]: { quantizer: Math.round(quality) } }); frame.close(); sent += 1; while (encoder.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 1)); },
    async finish() { await encoder.flush(); encoder.close(); if (wrong) throw wrong; if (chunks.length !== sent) throw new Error(`${chunks.length} of ${sent} pictures came back`); return { chunks, description }; },
  };
}

// The same picture in another size, with a sharp filter (Lanczos, two lobes).
function resized(K, wide, high) {
  const { program, target, into, all, gl } = K, [across, both] = [null, target(wide, high, gl.RGBA16F, false)]; let first = across;
  const turn = program(WHOLE, `in vec2 at; out vec4 o; uniform sampler2D map; uniform vec2 way; uniform float scale;
float sinc(float x) { x *= 3.14159265; return abs(x) < 1e-4 ? 1. : sin(x) / x; }
void main() { vec2 size = vec2(textureSize(map, 0)); float p = dot(at * size, way), reach = 2. * scale, sum = 0.; vec3 c = vec3(0.); ivec2 rest = ivec2(gl_FragCoord.xy), top = ivec2(size) - 1;
  for (float i = ceil(p - reach - .5); i <= p + reach - .5; i++) { float d = (i + .5 - p) / scale, w = sinc(d) * sinc(d * .5); ivec2 from = way.x > .5 ? ivec2(int(i), rest.y) : ivec2(rest.x, int(i)); c += texelFetch(map, clamp(from, ivec2(0), top), 0).rgb * w; sum += w; }
  o = vec4(clamp(c / sum, 0., 1.), 1.); }`);
  return (map) => { first ||= target(wide, map.high, gl.RGBA16F, false); gl.disable(gl.BLEND); into(first); turn.use({ map, way: [1, 0], scale: map.wide / wide }); all(); into(both); turn.use({ map: first, way: [0, 1], scale: map.high / high }); all(); return both; };
}

// ---- The whole film, one picture after the other, into all its files at once.
export async function shoot({ picture, K, WIDE, HIGH, LONG, rough, starts }, name, files) {
  const many = Math.round(LONG * 60), keys = new Set([0, ...starts.map((t) => Math.round(t * 60))]), began = performance.now();
  for (const f of files) { f.high = Math.round((f.wide * HIGH) / WIDE); f.film = await recorder(f); f.size = f.wide === WIDE ? (map) => map : resized(K, f.wide, f.high); }
  for (let i = 0; i < many; i += 1) {
    const map = picture(i / 60, { fine: true }), r = rough(i / 60);
    for (const f of files) {
      const sized = f.size(map); f.planes ||= planes(K, sized, f.wide, f.high, f.bits);
      await f.film.add(f.planes(Math.round((i * 1e6) / 60), Math.round(1e6 / 60), f.lean.map((l) => l * r)), f.calm + (f.dust - f.calm) * r, keys.has(i));
    }
    if (i % 120 === 119) console.log(`${(i + 1) / 60} of ${LONG.toFixed(1)} seconds are drawn, after ${Math.round((performance.now() - began) / 1000)} seconds.`);
  }
  for (const f of files) {
    const { chunks, description } = await f.film.finish(), { file } = mp4({ ...f, rate: 60, chunks, description });
    await fetch(`/${name}${f.end}`, { method: "POST", body: file }); console.log(`${name}${f.end}: ${(file.size / 1e6).toFixed(1)} MB, ${((file.size * 8) / LONG / 1e6).toFixed(2)} Mbit/s`);
  }
}

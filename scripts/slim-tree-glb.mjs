// Offline tool: turns a downloaded tree model into a light, texture-free one for the game.
//   node scripts/slim-tree-glb.mjs <in.glb> <out.glb> [--nodes name1,name2] [--solid 4000] [--leaves 0.3]
// --nodes keeps only the subtrees with these node names (to split a file holding several trees).
// --solid is the triangle target for trunks and other solid parts (vertex clustering).
// --leaves is the share of leaf cards (alpha-textured triangles) to keep; each kept card grows to cover for the rest.
// Trees are drawn as small letters, so textures are wasted: each texture's colour is baked into the vertices and the
// textures are dropped. Node transforms are baked too; the trunk's foot ends up at the origin and the tree is
// scaled to height 1 (the game sizes it). Output: one mesh with two primitives, solid ('bark') then 'leaves'.
import fs from 'node:fs';
import zlib from 'node:zlib';

const COMPONENT_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const NORMALIZE = { 5121: 255, 5123: 65535 };
const FLOAT = 5126;
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
// A leaf card whose texture is clear at every point sampled inside it is dropped; a kept card grows by this share of what keeping
// fewer would need, so the crown stays about as full.
const LEAF_MIN_ALPHA = 0.5;
// Barycentric points inside a card where its texture is sampled: the centre and halfway to each corner and edge.
const CARD_SAMPLES = Object.freeze([
  [1 / 3, 1 / 3, 1 / 3], [2 / 3, 1 / 6, 1 / 6], [1 / 6, 2 / 3, 1 / 6], [1 / 6, 1 / 6, 2 / 3],
  [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5],
]);
const LEAF_COVER = 0.85;
// Vertices this close to the lowest point (as a share of the height) mark the trunk's foot.
const FOOT_SHARE = 0.02;

const args = process.argv.slice(2);
const [input, output] = args;
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? fallback : args[i + 1];
};
const keepNodes = option('nodes', null)?.split(',') ?? null;
const solidTarget = Number(option('solid', 4000));
const leafShare = Number(option('leaves', 0.3));
if (!input || !output) {
  console.error('usage: node scripts/slim-tree-glb.mjs <in.glb> <out.glb> [--nodes a,b] [--solid 4000] [--leaves 0.3]');
  process.exit(1);
}

const { json, bin } = readGlb(fs.readFileSync(input));
const images = new Map();
const solid = { positions: [], normals: [], colors: [], indices: [] };
const leaves = { positions: [], normals: [], colors: [] };
const scene = json.scenes[json.scene ?? 0];
for (const root of scene.nodes) visit(root, identity(), keepNodes === null);

const solidOut = decimate(solid, solidTarget);
const leavesOut = thinLeaves(leaves, leafShare);
placeOnGround(solidOut, leavesOut);
fs.writeFileSync(output, writeGlb(pack(solidOut, leavesOut)));
console.log(`${input}: solid ${solid.indices.length / 3} -> ${solidOut.indices.length / 3} triangles, `
  + `leaves ${leaves.positions.length / 9} -> ${leavesOut.positions.length / 9}`);
console.log(`wrote ${output} (${(fs.statSync(output).size / 1e6).toFixed(2)} MB)`);

function visit(index, parentMatrix, included) {
  const node = json.nodes[index];
  const matrix = multiply(parentMatrix, localMatrix(node));
  const inside = included || keepNodes?.includes(node.name);
  if (inside && node.mesh !== undefined) {
    for (const primitive of json.meshes[node.mesh].primitives) collect(primitive, matrix);
  }
  for (const child of node.children ?? []) visit(child, matrix, inside);
}

/** Reads one primitive, in world space, with its colour per vertex (from its texture, vertex colours or factor). */
function collect(primitive, matrix) {
  const material = json.materials?.[primitive.material] ?? {};
  const pbr = material.pbrMetallicRoughness ?? {};
  const factor = pbr.baseColorFactor ?? [1, 1, 1, 1];
  const positions = readAccessor(primitive.attributes.POSITION);
  const count = positions.length / 3;
  const normals = primitive.attributes.NORMAL !== undefined ? readAccessor(primitive.attributes.NORMAL) : new Float32Array(count * 3);
  const uvs = primitive.attributes.TEXCOORD_0 !== undefined ? readAccessor(primitive.attributes.TEXCOORD_0) : null;
  const vertexColors = primitive.attributes.COLOR_0 !== undefined ? readAccessor(primitive.attributes.COLOR_0) : null;
  const colorSize = vertexColors ? TYPE_SIZE[json.accessors[primitive.attributes.COLOR_0].type] : 0;
  const image = pbr.baseColorTexture && uvs ? imageOf(pbr.baseColorTexture.index) : null;
  const indices = primitive.indices !== undefined ? readAccessor(primitive.indices) : Uint32Array.from({ length: count }, (_, i) => i);

  const rgba = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const sample = image ? image.sample(uvs[i * 2], uvs[i * 2 + 1]) : [1, 1, 1, 1];
    for (let c = 0; c < 4; c++) {
      const vertex = vertexColors ? (c < colorSize ? vertexColors[i * colorSize + c] : 1) : 1;
      rgba[i * 4 + c] = sample[c] * vertex * factor[c];
    }
  }
  const world = transformPoints(positions, matrix, 1);
  const worldNormals = transformPoints(normals, matrix, 0);
  const isLeaves = material.alphaMode === 'BLEND' || material.alphaMode === 'MASK';
  if (isLeaves) addLeafCards(world, worldNormals, rgba, indices, image, uvs);
  else addSolid(world, worldNormals, rgba, indices);
}

function addSolid(world, normals, rgba, indices) {
  const offset = solid.positions.length / 3;
  for (let i = 0; i < world.length / 3; i++) {
    solid.positions.push(world[i * 3], world[i * 3 + 1], world[i * 3 + 2]);
    solid.normals.push(...normalize(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]));
    solid.colors.push(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  }
  for (const index of indices) solid.indices.push(offset + index);
}

/** Each leaf card keeps one flat colour: the opaque average of its texture at its corners and middle. */
function addLeafCards(world, normals, rgba, indices, image, uvs) {
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t], indices[t + 1], indices[t + 2]];
    // Leaf cards are transparent at their corners: judge them by points inside (centre, and toward each corner).
    const samples = image
      ? CARD_SAMPLES.map(([a, b, c]) => image.sample(
        a * uvs[corners[0] * 2] + b * uvs[corners[1] * 2] + c * uvs[corners[2] * 2],
        a * uvs[corners[0] * 2 + 1] + b * uvs[corners[1] * 2 + 1] + c * uvs[corners[2] * 2 + 1]))
      : corners.map((v) => [rgba[v * 4], rgba[v * 4 + 1], rgba[v * 4 + 2], rgba[v * 4 + 3]]);
    // A card holds a small leaf in a mostly clear square: it counts if any point inside is solid.
    if (Math.max(...samples.map((s) => s[3])) < LEAF_MIN_ALPHA) continue;
    const weight = samples.reduce((sum, s) => sum + s[3], 0);
    const color = [0, 1, 2].map((c) => samples.reduce((sum, s) => sum + s[c] * s[3], 0) / weight);
    for (const v of corners) {
      leaves.positions.push(world[v * 3], world[v * 3 + 1], world[v * 3 + 2]);
      leaves.normals.push(...normalize(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]));
      leaves.colors.push(...color);
    }
  }
}

/** Keeps every n-th card (spread evenly) and grows each around its centre to fill the gaps. */
function thinLeaves({ positions, normals, colors }, share) {
  const cards = positions.length / 9;
  const stride = Math.max(1, Math.round(1 / share));
  const growth = 1 + (Math.sqrt(stride) - 1) * LEAF_COVER;
  const out = { positions: [], normals: [], colors: [] };
  for (let card = 0; card < cards; card += stride) {
    const base = card * 9;
    const centre = [0, 1, 2].map((c) => (positions[base + c] + positions[base + 3 + c] + positions[base + 6 + c]) / 3);
    for (let corner = 0; corner < 3; corner++) {
      for (let c = 0; c < 3; c++) {
        const at = base + corner * 3 + c;
        out.positions.push(centre[c] + (positions[at] - centre[c]) * growth);
        out.normals.push(normals[at]);
        out.colors.push(colors[at]);
      }
    }
  }
  return out;
}

/** Grid clustering, searching the grid size that lands nearest the target; clusters average position, normal and colour. */
function decimate({ positions, normals, colors, indices }, target) {
  if (indices.length === 0) return { positions: [], normals: [], colors: [], indices: [] };
  const count = positions.length / 3;
  const { min, max } = bounds(positions);
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  let low = 8;
  let high = 1024;
  let best = null;
  while (high - low > 1) {
    const resolution = Math.floor((low + high) / 2);
    const result = cluster(resolution);
    const triangles = result.indices.length / 3;
    if (!best || Math.abs(triangles - target) < Math.abs(best.indices.length / 3 - target)) best = result;
    if (triangles > target) high = resolution;
    else low = resolution;
  }
  return best;

  function cluster(resolution) {
    const cell = extent / resolution;
    const clusterOf = new Int32Array(count);
    const keys = new Map();
    const sums = [];
    for (let i = 0; i < count; i++) {
      const key = [0, 1, 2].map((c) => Math.floor((positions[i * 3 + c] - min[c]) / cell)).join(',');
      let id = keys.get(key);
      if (id === undefined) {
        id = keys.size;
        keys.set(key, id);
        sums.push(new Float64Array(10));
      }
      clusterOf[i] = id;
      const sum = sums[id];
      for (let c = 0; c < 3; c++) {
        sum[c] += positions[i * 3 + c];
        sum[3 + c] += normals[i * 3 + c];
        sum[6 + c] += colors[i * 3 + c];
      }
      sum[9]++;
    }
    const seen = new Set();
    const out = { positions: [], normals: [], colors: [], indices: [] };
    for (let t = 0; t < indices.length; t += 3) {
      const a = clusterOf[indices[t]];
      const b = clusterOf[indices[t + 1]];
      const c = clusterOf[indices[t + 2]];
      if (a === b || b === c || a === c) continue;
      const key = [a, b, c].sort((x, y) => x - y).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      out.indices.push(a, b, c);
    }
    for (const sum of sums) {
      const n = sum[9];
      out.positions.push(sum[0] / n, sum[1] / n, sum[2] / n);
      out.normals.push(...normalize(sum[3], sum[4], sum[5]));
      out.colors.push(sum[6] / n, sum[7] / n, sum[8] / n);
    }
    return out;
  }
}

/** Moves the trunk's foot to the origin and scales the whole tree to height 1. */
function placeOnGround(...parts) {
  const all = parts.flatMap((part) => part.positions);
  const { min, max } = bounds(all);
  const height = max[1] - min[1];
  const footY = min[1] + height * FOOT_SHARE;
  const trunk = parts[0].positions.length ? parts[0].positions : all;
  let footX = 0;
  let footZ = 0;
  let feet = 0;
  for (let i = 0; i < trunk.length; i += 3) {
    if (trunk[i + 1] > footY) continue;
    footX += trunk[i];
    footZ += trunk[i + 2];
    feet++;
  }
  footX /= feet || 1;
  footZ /= feet || 1;
  for (const part of parts) {
    for (let i = 0; i < part.positions.length; i += 3) {
      part.positions[i] = (part.positions[i] - footX) / height;
      part.positions[i + 1] = (part.positions[i + 1] - min[1]) / height;
      part.positions[i + 2] = (part.positions[i + 2] - footZ) / height;
    }
  }
}

function pack(solidPart, leafPart) {
  const chunks = [];
  let length = 0;
  const out = {
    asset: { version: '2.0', generator: 'slim-tree-glb', extras: json.asset?.extras },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'tree', mesh: 0 }],
    meshes: [{ name: 'tree', primitives: [] }], materials: [], buffers: [{ byteLength: 0 }], bufferViews: [], accessors: [],
  };
  const addAccessor = (values, type, componentType, target, extra = {}) => {
    const padding = (4 - (length % 4)) % 4;
    if (padding) chunks.push(Buffer.alloc(padding));
    length += padding;
    const bytes = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
    out.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength, target });
    chunks.push(bytes);
    length += bytes.byteLength;
    out.accessors.push({ bufferView: out.bufferViews.length - 1, componentType, type, count: values.length / TYPE_SIZE[type], ...extra });
    return out.accessors.length - 1;
  };
  const addPart = (name, part, doubleSided) => {
    if (part.positions.length === 0) return;
    const positions = Float32Array.from(part.positions);
    const attributes = {
      POSITION: addAccessor(positions, 'VEC3', FLOAT, ARRAY_BUFFER, bounds(positions)),
      NORMAL: addAccessor(Float32Array.from(part.normals), 'VEC3', FLOAT, ARRAY_BUFFER),
      COLOR_0: addAccessor(Float32Array.from(part.colors), 'VEC3', FLOAT, ARRAY_BUFFER),
    };
    const primitive = { attributes, material: out.materials.length };
    if (part.indices) {
      const big = positions.length / 3 >= 65536;
      primitive.indices = addAccessor(big ? Uint32Array.from(part.indices) : Uint16Array.from(part.indices), 'SCALAR',
        big ? 5125 : 5123, ELEMENT_ARRAY_BUFFER);
    }
    out.materials.push({ name, doubleSided, pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 1 } });
    out.meshes[0].primitives.push(primitive);
  };
  addPart('bark', solidPart, false);
  addPart('leaves', leafPart, true);
  out.buffers[0].byteLength = length;
  return { json: out, bin: Buffer.concat(chunks, length) };
}

/** The base colour image of a texture, decoded once, sampled by uv (glTF uv: origin top left, repeating). */
function imageOf(textureIndex) {
  const source = json.textures[textureIndex].source;
  if (!images.has(source)) {
    const image = json.images[source];
    if (image.mimeType !== 'image/png') throw new Error(`only PNG textures are supported, got ${image.mimeType}`);
    const view = json.bufferViews[image.bufferView];
    const { width, height, pixels } = decodePng(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength));
    const toLinear = (value) => (value / 255) ** 2.2;
    images.set(source, {
      sample(u, v) {
        const x = Math.min(width - 1, Math.floor((((u % 1) + 1) % 1) * width));
        const y = Math.min(height - 1, Math.floor((((v % 1) + 1) % 1) * height));
        const at = (y * width + x) * 4;
        return [toLinear(pixels[at]), toLinear(pixels[at + 1]), toLinear(pixels[at + 2]), pixels[at + 3] / 255];
      },
    });
  }
  return images.get(source);
}

/** A minimal PNG decoder: 8-bit greyscale, RGB or RGBA (with or without alpha), not interlaced. Returns RGBA pixels. */
function decodePng(buffer) {
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const data = [];
  while (offset < buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + chunkLength);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[12] !== 0) throw new Error('only 8-bit, non-interlaced PNGs are supported');
      colorType = body[9];
    } else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + chunkLength;
  }
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType];
  if (!channels) throw new Error(`unsupported PNG colour type ${colorType}`);
  const raw = zlib.inflateSync(Buffer.concat(data));
  const rowBytes = width * channels;
  const rows = new Uint8Array(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (rowBytes + 1)];
    for (let x = 0; x < rowBytes; x++) {
      const value = raw[y * (rowBytes + 1) + 1 + x];
      const left = x >= channels ? rows[y * rowBytes + x - channels] : 0;
      const up = y > 0 ? rows[(y - 1) * rowBytes + x] : 0;
      const upLeft = x >= channels && y > 0 ? rows[(y - 1) * rowBytes + x - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      rows[y * rowBytes + x] = (value + predicted) & 0xff;
    }
  }
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const at = i * channels;
    const grey = channels <= 2;
    pixels[i * 4] = rows[at];
    pixels[i * 4 + 1] = grey ? rows[at] : rows[at + 1];
    pixels[i * 4 + 2] = grey ? rows[at] : rows[at + 2];
    pixels[i * 4 + 3] = channels === 4 ? rows[at + 3] : channels === 2 ? rows[at + 1] : 255;
  }
  return { width, height, pixels };
}

function readAccessor(index) {
  const accessor = json.accessors[index];
  if (accessor.sparse) throw new Error('sparse accessors are not supported');
  const view = json.bufferViews[accessor.bufferView];
  const size = TYPE_SIZE[accessor.type];
  const bytes = COMPONENT_BYTES[accessor.componentType];
  const stride = view.byteStride ?? size * bytes;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const data = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const isFloat = accessor.componentType === FLOAT;
  const read = { 1: 'getUint8', 2: 'getUint16', 4: isFloat ? 'getFloat32' : 'getUint32' }[bytes];
  const scale = accessor.normalized ? NORMALIZE[accessor.componentType] ?? 1 : 1;
  const values = isFloat || accessor.normalized ? new Float32Array(accessor.count * size) : new Uint32Array(accessor.count * size);
  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < size; c++) values[i * size + c] = data[read](start + i * stride + c * bytes, true) / scale;
  }
  return values;
}

function readGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file');
  const jsonLength = buffer.readUInt32LE(12);
  const glbJson = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength + 8;
  return { json: glbJson, bin: buffer.subarray(binStart, binStart + buffer.readUInt32LE(20 + jsonLength)) };
}

function writeGlb({ json: glbJson, bin: binChunk }) {
  const jsonBytes = Buffer.from(JSON.stringify(glbJson), 'utf8');
  const jsonPadded = Buffer.concat([jsonBytes, Buffer.alloc((4 - (jsonBytes.length % 4)) % 4, 0x20)]);
  const binPadded = Buffer.concat([binChunk, Buffer.alloc((4 - (binChunk.length % 4)) % 4)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonPadded.length + 8 + binPadded.length, 8);
  const chunkHeader = (chunkLength, type) => {
    const chunk = Buffer.alloc(8);
    chunk.writeUInt32LE(chunkLength, 0);
    chunk.writeUInt32LE(type, 4);
    return chunk;
  };
  return Buffer.concat([header, chunkHeader(jsonPadded.length, 0x4e4f534a), jsonPadded,
    chunkHeader(binPadded.length, 0x004e4942), binPadded]);
}

// Column-major 4x4 matrices, as glTF stores them.
function identity() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }

function localMatrix(node) {
  if (node.matrix) return node.matrix;
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function multiply(a, b) {
  const out = new Array(16).fill(0);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    }
  }
  return out;
}

/** w = 1 for points, 0 for directions (normals: fine here, as the models are not skewed). */
function transformPoints(values, m, w) {
  const out = new Float32Array(values.length);
  for (let i = 0; i < values.length; i += 3) {
    const [x, y, z] = [values[i], values[i + 1], values[i + 2]];
    out[i] = m[0] * x + m[4] * y + m[8] * z + m[12] * w;
    out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13] * w;
    out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14] * w;
  }
  return out;
}

function normalize(x, y, z) {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
}

function bounds(values) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < values.length; i += 3) {
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], values[i + c]);
      max[c] = Math.max(max[c], values[i + c]);
    }
  }
  return { min, max };
}

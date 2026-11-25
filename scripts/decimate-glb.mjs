// Offline tool: shrinks a rigged single-mesh GLB for the game.
//   node scripts/decimate-glb.mjs <in.glb> <out.glb> <targetTriangles> [--no-texture]
// --no-texture leaves the base colour out too, for a mesh that borrows another model's texture (dash afterimages).
// Figures are drawn as a few dozen rows of letters, so 300k triangles per enemy is wasted work.
// Vertex clustering on a grid (searching the grid size that lands near the target) keeps the silhouette,
// the skin weights and the animations. Normal and metal/roughness maps are dropped: the game re-dresses models
// in Lambert materials and uses only the base colour.
import fs from 'node:fs';

const COMPONENT_BYTES = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARRAY_OF = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const KEPT_ATTRIBUTES = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'];
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;

const [input, output, target, ...flags] = process.argv.slice(2);
const keepTexture = !flags.includes('--no-texture');
if (!input || !output || !Number(target)) {
  console.error('usage: node scripts/decimate-glb.mjs <in.glb> <out.glb> <targetTriangles> [--no-texture]');
  process.exit(1);
}

const { json, bin } = readGlb(fs.readFileSync(input));
if (json.meshes.length !== 1 || json.meshes[0].primitives.length !== 1) throw new Error('expected one mesh with one primitive');
const primitive = json.meshes[0].primitives[0];
const source = Object.fromEntries(KEPT_ATTRIBUTES.filter((name) => name in primitive.attributes)
  .map((name) => [name, readAccessor(primitive.attributes[name])]));
const indices = readAccessor(primitive.indices).values;
const { attributes, triangles } = decimate(source, indices, Number(target));
console.log(`${input}: ${indices.length / 3} -> ${triangles.length / 3} triangles, ${attributes.POSITION.count} vertices`);
fs.writeFileSync(output, writeGlb(repack(attributes, triangles)));
console.log(`wrote ${output} (${(fs.statSync(output).size / 1e6).toFixed(2)} MB)`);

function readGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file');
  const jsonLength = buffer.readUInt32LE(12);
  const glbJson = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binStart = 20 + jsonLength + 8;
  const binLength = buffer.readUInt32LE(20 + jsonLength);
  return { json: glbJson, bin: buffer.subarray(binStart, binStart + binLength) };
}

function readAccessor(index) {
  const accessor = json.accessors[index];
  if (accessor.sparse) throw new Error('sparse accessors are not supported');
  const view = json.bufferViews[accessor.bufferView];
  const size = TYPE_SIZE[accessor.type];
  const bytes = COMPONENT_BYTES[accessor.componentType];
  const stride = view.byteStride ?? size * bytes;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const Values = ARRAY_OF[accessor.componentType];
  const values = new Values(accessor.count * size);
  const data = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const read = { 1: 'getUint8', 2: 'getUint16', 4: accessor.componentType === 5126 ? 'getFloat32' : 'getUint32' }[bytes];
  for (let i = 0; i < accessor.count; i++) {
    for (let c = 0; c < size; c++) values[i * size + c] = data[read](start + i * stride + c * bytes, true);
  }
  return { values, size, componentType: accessor.componentType, normalized: accessor.normalized, type: accessor.type };
}

/** Grid clustering: every vertex in a cell merges into one, at the cell's average position. */
function decimate(attributesIn, triangleIndices, targetTriangles) {
  const positions = attributesIn.POSITION.values;
  const count = positions.length / 3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], positions[i * 3 + c]);
      max[c] = Math.max(max[c], positions[i * 3 + c]);
    }
  }
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  // Fewer cells, fewer triangles: search the resolution that lands closest to the target.
  let low = 8;
  let high = 1024;
  let best = null;
  while (high - low > 1) {
    const resolution = Math.floor((low + high) / 2);
    const result = cluster(resolution);
    if (!best || Math.abs(result.triangles.length / 3 - targetTriangles) < Math.abs(best.triangles.length / 3 - targetTriangles)) {
      best = result;
    }
    if (result.triangles.length / 3 > targetTriangles) high = resolution;
    else low = resolution;
  }
  return best;

  function cluster(resolution) {
    const cell = extent / resolution;
    const clusterOf = new Int32Array(count);
    const keys = new Map();
    const sums = [];
    const firsts = [];
    for (let i = 0; i < count; i++) {
      const key = [0, 1, 2].map((c) => Math.floor((positions[i * 3 + c] - min[c]) / cell)).join(',');
      let id = keys.get(key);
      if (id === undefined) {
        id = keys.size;
        keys.set(key, id);
        sums.push([0, 0, 0, 0]);
        firsts.push(i);
      }
      clusterOf[i] = id;
      const sum = sums[id];
      for (let c = 0; c < 3; c++) sum[c] += positions[i * 3 + c];
      sum[3]++;
    }
    const seen = new Set();
    const triangles = [];
    for (let t = 0; t < triangleIndices.length; t += 3) {
      const a = clusterOf[triangleIndices[t]];
      const b = clusterOf[triangleIndices[t + 1]];
      const c = clusterOf[triangleIndices[t + 2]];
      if (a === b || b === c || a === c) continue;
      const key = [a, b, c].sort((x, y) => x - y).join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      triangles.push(a, b, c);
    }
    const attributes = {};
    for (const [name, attribute] of Object.entries(attributesIn)) {
      const values = new attribute.values.constructor(keys.size * attribute.size);
      firsts.forEach((vertex, id) => {
        for (let c = 0; c < attribute.size; c++) values[id * attribute.size + c] = attribute.values[vertex * attribute.size + c];
      });
      attributes[name] = { ...attribute, values, count: keys.size };
    }
    sums.forEach(([x, y, z, n], id) => attributes.POSITION.values.set([x / n, y / n, z / n], id * 3));
    return { attributes, triangles };
  }
}

/** A fresh binary chunk holding the new mesh plus everything else still referenced (skin, animations, base colour). */
function repack(attributes, triangles) {
  const chunks = [];
  let length = 0;
  const out = { ...json, buffers: [{ byteLength: 0 }], bufferViews: [], accessors: [] };
  const addView = (bytes, targetType) => {
    const padding = (4 - (length % 4)) % 4;
    if (padding) chunks.push(Buffer.alloc(padding));
    length += padding;
    out.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.byteLength, ...(targetType && { target: targetType }) });
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    length += bytes.byteLength;
    return out.bufferViews.length - 1;
  };
  const addAccessor = (values, { componentType, type, normalized }, targetType, bounds) => {
    out.accessors.push({
      bufferView: addView(values, targetType), componentType, type, count: values.length / TYPE_SIZE[type],
      ...(normalized && { normalized }), ...bounds,
    });
    return out.accessors.length - 1;
  };
  const copied = new Map();
  const copyAccessor = (index) => {
    if (!copied.has(index)) {
      const accessor = json.accessors[index];
      const { values } = readAccessor(index);
      const bounds = accessor.min ? { min: accessor.min, max: accessor.max } : {};
      copied.set(index, addAccessor(values, accessor, undefined, bounds));
    }
    return copied.get(index);
  };

  const newAttributes = {};
  for (const [name, attribute] of Object.entries(attributes)) {
    const bounds = name === 'POSITION' ? positionBounds(attribute.values) : undefined;
    newAttributes[name] = addAccessor(attribute.values, attribute, ARRAY_BUFFER, bounds);
  }
  const vertexCount = attributes.POSITION.count;
  const indexValues = vertexCount < 65536 ? Uint16Array.from(triangles) : Uint32Array.from(triangles);
  const indexAccessor = addAccessor(indexValues, { componentType: vertexCount < 65536 ? 5123 : 5125, type: 'SCALAR' },
    ELEMENT_ARRAY_BUFFER);
  out.meshes = [{ ...json.meshes[0], primitives: [{ ...primitive, attributes: newAttributes, indices: indexAccessor }] }];

  out.skins = json.skins?.map((skin) => ({ ...skin, inverseBindMatrices: copyAccessor(skin.inverseBindMatrices) }));
  out.animations = json.animations?.map((animation) => ({
    ...animation,
    samplers: animation.samplers.map((sampler) => ({ ...sampler, input: copyAccessor(sampler.input), output: copyAccessor(sampler.output) })),
  }));

  const material = json.materials[primitive.material];
  const baseColor = keepTexture ? material.pbrMetallicRoughness?.baseColorTexture : undefined;
  if (baseColor) {
    const texture = json.textures[baseColor.index];
    const image = json.images[texture.source];
    const view = json.bufferViews[image.bufferView];
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    out.images = [{ mimeType: image.mimeType, bufferView: addView(bytes) }];
    out.textures = [{ source: 0, ...(texture.sampler !== undefined && { sampler: texture.sampler }) }];
  } else {
    delete out.images;
    delete out.textures;
  }
  out.materials = [{
    name: material.name, doubleSided: material.doubleSided,
    pbrMetallicRoughness: { ...(baseColor && { baseColorTexture: { index: 0 } }), metallicFactor: 0, roughnessFactor: 1 },
  }];
  out.meshes[0].primitives[0].material = 0;
  out.buffers[0].byteLength = length;
  return { json: out, bin: Buffer.concat(chunks, length) };
}

function positionBounds(values) {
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
  return Buffer.concat([
    header, chunkHeader(jsonPadded.length, 0x4e4f534a), jsonPadded, chunkHeader(binPadded.length, 0x004e4942), binPadded,
  ]);
}

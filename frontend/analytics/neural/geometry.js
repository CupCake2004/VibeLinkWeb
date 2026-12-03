import { BufferGeometry, BufferAttribute, InstancedBufferGeometry, InstancedBufferAttribute } from './vendor/dependencies.js';

export function createFilamentGeometry(network) {
  const { positions, arcLengths, brightness, curveOffsets, phaseSpeed, filamentHubs, count } = network;
  const total = (positions.length / 3 - count) * 2;
  const position = new Float32Array(total * 3);
  const data = new Float32Array(total * 4);
  const hub = new Float32Array(total);
  let cursor = 0;
  for (let line = 0; line < count; line++) {
    for (let i = curveOffsets[line]; i < curveOffsets[line + 1] - 1; i++) {
      for (let endpoint = 0; endpoint < 2; endpoint++) {
        const sample = i + endpoint;
        position.set(positions.subarray(sample * 3, sample * 3 + 3), cursor * 3);
        data.set([arcLengths[sample], brightness[sample], phaseSpeed[line * 2], phaseSpeed[line * 2 + 1]], cursor * 4);
        hub[cursor] = filamentHubs[line];
        cursor++;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aData', new BufferAttribute(data, 4));
  geometry.setAttribute('aHub', new BufferAttribute(hub, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

// One instanced quad per nucleus: no hardware point-size limit.
export function createHaloGeometry(hubs) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([
    -1,-1,0, 1,-1,0, 1,1,0, -1,1,0,
  ]), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array([0,0, 1,0, 1,1, 0,1]), 2));
  geometry.setIndex([0,1,2, 0,2,3]);
  geometry.setAttribute('aCenter', new InstancedBufferAttribute(new Float32Array(hubs.flatMap(h => h.position.toArray())), 3));
  geometry.setAttribute('aRadius', new InstancedBufferAttribute(new Float32Array(hubs.map(h => h.radius)), 1));
  geometry.setAttribute('aTone', new InstancedBufferAttribute(new Float32Array(hubs.length).fill(-1), 1));
  geometry.instanceCount = hubs.length;
  return geometry;
}

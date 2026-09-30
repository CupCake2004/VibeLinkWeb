import { writeFile } from 'node:fs/promises';
import { generateNetwork } from '../generate.js';
import { DEFAULTS, WORLD } from '../config.js';
const network = generateNetwork(DEFAULTS, { filaments: 700, segments: 70 });
let paths = '';
for (let line = 0; line < network.count; line++) {
  let d = '';
  for (let i = network.curveOffsets[line]; i < network.curveOffsets[line + 1]; i++) {
    const x = network.positions[i * 3] + WORLD.width / 2;
    const y = WORLD.height / 2 - network.positions[i * 3 + 1];
    d += `${i === network.curveOffsets[line] ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)} `;
  }
  paths += `<path d="${d}" opacity="${network.brightness[network.curveOffsets[line]].toFixed(3)}"/>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 760"><defs><radialGradient id="h"><stop stop-color="#d6ffff"/><stop offset=".06" stop-color="#7ceaff"/><stop offset=".13" stop-color="#237cff" stop-opacity=".8"/><stop offset=".45" stop-color="#173dff" stop-opacity=".25"/><stop offset="1" stop-color="#103bff" stop-opacity="0"/></radialGradient></defs><path fill="#030c23" d="M0 0h1800v760H0z"/><g stroke="#497dff" stroke-width=".85" fill="none">${paths}</g>${network.hubs.map(h => `<circle cx="${h.position.x + 900}" cy="${380 - h.position.y}" r="${h.radius * 1.4}" fill="url(#h)"/>`).join('')}</svg>`;
await writeFile(new URL('../poster.svg', import.meta.url), svg);
console.log('Static fallback generated from the same seeded network.');

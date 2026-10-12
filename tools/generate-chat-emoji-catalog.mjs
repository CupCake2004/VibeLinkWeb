// Regenerate with: node tools/generate-chat-emoji-catalog.mjs <emoji-test.txt>
// Source: https://www.unicode.org/Public/emoji/latest/emoji-test.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sourcePath = process.argv[2];
if (!sourcePath) throw new Error('Pass the official emoji-test.txt path.');
const outputPath = fileURLToPath(new URL('../frontend/home/emoji-catalog.generated.mjs', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const version = source.match(/^# Version: ([\d.]+)/m)?.[1];
if (!version) throw new Error('Missing Unicode Emoji version.');

const entries = [];
let group = '';
for (const line of source.split(/\r?\n/)) {
  if (line.startsWith('# group: ')) group = line.slice(9);
  const match = line.match(/^([0-9A-F ]+)\s*;\s*fully-qualified\s*#\s*\S+\s+E[\d.]+\s+(.+)$/);
  if (!match || group === 'Component') continue;
  const emoji = String.fromCodePoint(...match[1].trim().split(/\s+/).map(hex => parseInt(hex, 16)));
  entries.push([emoji, match[2].trim(), group]);
}
if (entries.length < 3000) throw new Error(`Only ${entries.length} emoji parsed; refusing to replace the catalog.`);

const heading = `// Generated from Unicode Emoji ${version} emoji-test.txt.\n` +
  '// Source: https://www.unicode.org/Public/emoji/latest/emoji-test.txt\n' +
  '// Unicode data terms: https://www.unicode.org/terms_of_use.html\n';
writeFileSync(outputPath, `${heading}export const EMOJI_CATALOG = ${JSON.stringify(entries)};\n`, 'utf8');
console.log(`Generated ${entries.length} emoji from Unicode Emoji ${version}.`);

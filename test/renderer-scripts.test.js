import test from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('renderer scripts can share one classic-script global scope', async () => {
  const engine = await readFile(new URL('../src/audio-engine.js', import.meta.url), 'utf8');
  const application = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  new vm.Script(`${engine}\n${application}`, { filename: 'renderer-bundle.js' });
});

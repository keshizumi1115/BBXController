import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('index is self-contained for direct file opening', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /(?:src|href)=["']\//, 'absolute paths do not work reliably from file://');
  assert.doesNotMatch(html, /<script[^>]+type=["']module["']/, 'ES modules are blocked by file:// CORS in some browsers');
  assert.match(html, /src=["']\.\/src\/audio-engine\.js["']/);
  assert.match(html, /src=["']\.\/src\/main\.js["']/);
});

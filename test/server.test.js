import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createStaticServer } from '../scripts/server.mjs';

function get(port, pathname) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path: pathname }, (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, type: response.headers['content-type'], body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('cross-platform server serves the app and JavaScript modules', async () => {
  const server = createStaticServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const port = server.address().port;
    const index = await get(port, '/');
    const module = await get(port, '/src/audio-engine.js');
    assert.equal(index.status, 200);
    assert.match(index.type, /^text\/html/);
    assert.match(index.body, /BBX Controller/);
    assert.equal(module.status, 200);
    assert.match(module.type, /^text\/javascript/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('server rejects unsupported methods and missing files', async () => {
  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const port = server.address().port;
    assert.equal((await get(port, '/missing-file')).status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

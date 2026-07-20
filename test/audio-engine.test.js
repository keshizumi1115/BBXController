import test from 'node:test';
import assert from 'node:assert/strict';
await import('../src/audio-engine.js');
const { calculateRms, calculateSpectralCentroid, classifyTimbre, sensitivityToThreshold } = globalThis.BBXAudio;

test('silence has zero RMS', () => assert.equal(calculateRms(new Uint8Array(32).fill(128)), 0));
test('RMS reflects waveform amplitude', () => assert.ok(Math.abs(calculateRms(Uint8Array.from([0, 128, 255, 128])) - 0.704) < 0.01));
test('spectral centroid locates an isolated bin', () => {
  const data = new Uint8Array(16); data[4] = 255;
  assert.equal(calculateSpectralCentroid(data, 48000, 32), 6000);
});
test('timbre classification recognizes drum-like feature profiles', () => {
  const common = { crestFactor: .5 };
  assert.equal(classifyTimbre({ ...common, lowRatio: .7, midRatio: .27, highRatio: .03, centroidNorm: .4, flatness: .2, zeroCrossingRate: .08 }).type, 'kick');
  assert.equal(classifyTimbre({ ...common, lowRatio: .08, midRatio: .6, highRatio: .32, centroidNorm: .73, flatness: .6, zeroCrossingRate: .35 }).type, 'snare');
  assert.equal(classifyTimbre({ ...common, lowRatio: .01, midRatio: .12, highRatio: .87, centroidNorm: .92, flatness: .75, zeroCrossingRate: .56 }).type, 'hihat');
});
test('more sensitivity yields a lower threshold', () => assert.ok(sensitivityToThreshold(90) < sensitivityToThreshold(30)));

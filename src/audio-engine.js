(function initializeAudioEngine() {
function calculateRms(timeData) {
  if (!timeData.length) return 0;
  let sum = 0;
  for (const sample of timeData) {
    const normalized = (sample - 128) / 128;
    sum += normalized * normalized;
  }
  return Math.sqrt(sum / timeData.length);
}

function calculateSpectralCentroid(frequencyData, sampleRate, fftSize) {
  let weighted = 0;
  let magnitude = 0;
  const binWidth = sampleRate / fftSize;
  for (let i = 1; i < frequencyData.length; i += 1) {
    const value = frequencyData[i] / 255;
    if (value < 0.025) continue;
    const energy = value * value;
    weighted += i * binWidth * energy;
    magnitude += energy;
  }
  return magnitude ? weighted / magnitude : 0;
}

function extractTimbreFeatures(frequencyData, timeData, sampleRate, fftSize) {
  const binWidth = sampleRate / fftSize;
  const bands = { low: 0, mid: 0, high: 0 };
  let energy = 0;
  let weightedFrequency = 0;
  let magnitudeSum = 0;
  let logMagnitudeSum = 0;
  let activeBins = 0;

  for (let i = 1; i < frequencyData.length; i += 1) {
    const frequency = i * binWidth;
    if (frequency > 12000) break;
    const magnitude = frequencyData[i] / 255;
    if (magnitude < 0.008) continue;
    const binEnergy = magnitude * magnitude;
    energy += binEnergy;
    weightedFrequency += frequency * binEnergy;
    magnitudeSum += magnitude;
    logMagnitudeSum += Math.log(Math.max(magnitude, 1e-6));
    activeBins += 1;
    if (frequency < 180) bands.low += binEnergy;
    else if (frequency < 2500) bands.mid += binEnergy;
    else bands.high += binEnergy;
  }

  const total = energy || 1;
  const rms = calculateRms(timeData);
  let peak = 0;
  let zeroCrossings = 0;
  let previous = 0;
  for (let i = 0; i < timeData.length; i += 1) {
    const sample = (timeData[i] - 128) / 128;
    peak = Math.max(peak, Math.abs(sample));
    if (i && ((sample >= 0) !== (previous >= 0))) zeroCrossings += 1;
    previous = sample;
  }

  const arithmeticMean = activeBins ? magnitudeSum / activeBins : 0;
  const geometricMean = activeBins ? Math.exp(logMagnitudeSum / activeBins) : 0;
  return {
    lowRatio: bands.low / total,
    midRatio: bands.mid / total,
    highRatio: bands.high / total,
    centroid: energy ? weightedFrequency / energy : 0,
    centroidNorm: Math.min(1, Math.log10(1 + (energy ? weightedFrequency / energy : 0)) / Math.log10(12001)),
    flatness: arithmeticMean ? geometricMean / arithmeticMean : 0,
    zeroCrossingRate: timeData.length > 1 ? zeroCrossings / (timeData.length - 1) : 0,
    crestFactor: rms ? Math.min(1, (peak / rms - 1) / 5) : 0,
  };
}

const PROFILES = {
  kick:   { lowRatio: .62, midRatio: .33, highRatio: .05, centroidNorm: .43, flatness: .24, zeroCrossingRate: .10, crestFactor: .52 },
  snare:  { lowRatio: .08, midRatio: .57, highRatio: .35, centroidNorm: .74, flatness: .58, zeroCrossingRate: .34, crestFactor: .48 },
  hihat:  { lowRatio: .01, midRatio: .16, highRatio: .83, centroidNorm: .91, flatness: .73, zeroCrossingRate: .55, crestFactor: .38 },
};

const FEATURE_WEIGHTS = { lowRatio: 2.5, midRatio: 1.5, highRatio: 2.2, centroidNorm: 1.4, flatness: .8, zeroCrossingRate: 1.1, crestFactor: .25 };

function classifyTimbre(features) {
  const distances = Object.entries(PROFILES).map(([type, profile]) => {
    const distance = Object.entries(FEATURE_WEIGHTS).reduce((sum, [feature, weight]) => {
      const delta = features[feature] - profile[feature];
      return sum + delta * delta * weight;
    }, 0);
    return { type, distance };
  }).sort((a, b) => a.distance - b.distance);

  const best = distances[0];
  const separation = Math.max(0, distances[1].distance - best.distance);
  const fit = Math.exp(-best.distance * 1.7);
  const confidence = Math.max(0, Math.min(1, fit * (0.55 + Math.min(0.45, separation * 1.6))));
  return { type: best.type, confidence, distances: Object.fromEntries(distances.map(({ type, distance }) => [type, distance])) };
}

function sensitivityToThreshold(sensitivity) {
  const bounded = Math.max(20, Math.min(95, sensitivity));
  return 0.22 - ((bounded - 20) / 75) * 0.19;
}

globalThis.BBXAudio = Object.freeze({
  calculateRms,
  calculateSpectralCentroid,
  extractTimbreFeatures,
  classifyTimbre,
  sensitivityToThreshold,
});
})();

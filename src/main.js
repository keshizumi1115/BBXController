(function initializeApplication() {
const { calculateRms, extractTimbreFeatures, classifyTimbre, sensitivityToThreshold } = globalThis.BBXAudio;

const $ = (selector) => document.querySelector(selector);
const canvas = $('#spectrum');
const ctx = canvas.getContext('2d');
const controls = {
  sensitivity: $('#sensitivity'), confidence: $('#confidence'), attack: $('#attack'), cooldown: $('#cooldown'),
};
const counts = { kick: 0, snare: 0, hihat: 0 };
let audioContext;
let analyser;
let stream;
let animationId;
let running = false;
let lastHit = 0;
let previousRms = 0;
let frequencyData;
let timeData;

function withTimeout(promise, milliseconds, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new DOMException(message, 'TimeoutError')), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

function updateSettings() {
  $('#sensitivityValue').textContent = `${controls.sensitivity.value}%`;
  $('#confidenceValue').textContent = `${controls.confidence.value}%`;
  $('#attackValue').textContent = `${(controls.attack.value / 100).toFixed(2)}×`;
  $('#cooldownValue').textContent = `${controls.cooldown.value} ms`;
  const threshold = sensitivityToThreshold(Number(controls.sensitivity.value));
  $('#thresholdMarker').style.left = `${Math.min(96, threshold * 260)}%`;
}

function setStatus(state, text) {
  $('#status').dataset.state = state;
  $('#status span').textContent = text;
}

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function drawSpectrum(data = new Uint8Array(96)) {
  const { width, height } = canvas.getBoundingClientRect();
  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, 'rgba(32, 217, 255, .8)');
  gradient.addColorStop(0.55, 'rgba(255, 65, 108, .45)');
  gradient.addColorStop(1, 'rgba(255, 176, 0, .08)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.moveTo(0, height);
  const visibleBins = Math.min(data.length, 256);
  for (let x = 0; x <= width; x += 3) {
    const position = x / width;
    const index = Math.min(visibleBins - 1, Math.floor(position * position * visibleBins));
    const y = height - (data[index] / 255) * (height - 8);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90, 225, 255, .85)'; ctx.lineWidth = 1.5; ctx.stroke();
}

function trigger(type, source = 'audio', analysis = null) {
  counts[type] += 1;
  $(`#${type}Count`).textContent = `${counts[type]} HITS`;
  const card = $(`[data-trigger="${type}"]`);
  card.classList.remove('active'); void card.offsetWidth; card.classList.add('active');
  setTimeout(() => card.classList.remove('active'), 160);
  const detail = { type, key: { kick: 'a', snare: 's', hihat: 'd' }[type], source, analysis, timestamp: Date.now() };
  window.dispatchEvent(new CustomEvent('bbx-trigger', { detail }));
  const confidence = analysis ? ` · 確度 ${Math.round(analysis.confidence * 100)}%` : '';
  $('#message').textContent = `${type.toUpperCase()} を検出${confidence}`;
}

function analyse() {
  if (!running) return;
  analyser.getByteFrequencyData(frequencyData);
  analyser.getByteTimeDomainData(timeData);
  const rms = calculateRms(timeData);
  const db = rms ? 20 * Math.log10(rms) : -Infinity;
  $('#levelText').textContent = Number.isFinite(db) ? `${db.toFixed(1)} dB` : '-∞ dB';
  $('#levelBar').style.width = `${Math.min(100, rms * 260)}%`;
  drawSpectrum(frequencyData);

  const now = performance.now();
  const threshold = sensitivityToThreshold(Number(controls.sensitivity.value));
  const isTransient = rms > threshold && rms > previousRms * (Number(controls.attack.value) / 100) && now - lastHit > Number(controls.cooldown.value);
  if (isTransient) {
    const features = extractTimbreFeatures(frequencyData, timeData, audioContext.sampleRate, analyser.fftSize);
    const result = classifyTimbre(features);
    if (result.confidence >= Number(controls.confidence.value) / 100) trigger(result.type, 'audio', { ...result, features });
    else $('#message').textContent = `衝撃音を検出しましたが、音色判定の確度が不足しています（${Math.round(result.confidence * 100)}%）`;
    lastHit = now;
  }
  previousRms = previousRms * 0.72 + rms * 0.28;
  animationId = requestAnimationFrame(analyse);
}

async function start() {
  setStatus('live', '準備中');
  $('#message').textContent = '音声エンジンを起動しています…';
  $('#toggleButton').disabled = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('この環境ではマイク入力APIを利用できません。BBX Controllerを再インストールしてください。');
    }
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) throw new Error('音声解析エンジンを初期化できません。BBX Controllerを再インストールしてください。');

    // Safari/WebKitでは、許可ダイアログの後ではユーザー操作が失われる。
    // クリックハンドラー内で先にAudioContextを開始しておく。
    audioContext = new AudioContextClass();
    const resumePromise = audioContext.resume();
    if (globalThis.desktopAPI) {
      $('#message').textContent = 'macOSのマイク権限を確認しています…';
      const permitted = await withTimeout(globalThis.desktopAPI.requestMicrophoneAccess(), 30000, 'macOSの権限確認がタイムアウトしました。');
      if (!permitted) throw new DOMException('OSのマイク権限が拒否されています。', 'NotAllowedError');
    }
    $('#message').textContent = 'マイクデバイスへ接続しています…';
    stream = await withTimeout(
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }),
      30000,
      'マイクデバイスへの接続がタイムアウトしました。',
    );
    await withTimeout(resumePromise, 5000, '音声エンジンを再開できませんでした。');
    analyser = audioContext.createAnalyser();
    // 48 kHz時に約21 msの解析窓。音色を判別できる周波数分解能を保ちつつ遅延を抑える。
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.15; analyser.minDecibels = -90; analyser.maxDecibels = -10;
    frequencyData = new Uint8Array(analyser.frequencyBinCount);
    timeData = new Uint8Array(analyser.fftSize);
    audioContext.createMediaStreamSource(stream).connect(analyser);
    running = true; previousRms = 0; lastHit = 0;
    $('#toggleButton').disabled = false;
    $('#toggleButton span:last-child').textContent = 'マイクを停止';
    $('#toggleButton').classList.add('stop');
    setStatus('live', '入力中');
    $('#message').textContent = '入力を監視しています。短い衝撃音を鳴らしてください。';
    analyse();
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    await audioContext?.close().catch(() => {});
    stream = undefined;
    audioContext = undefined;
    $('#toggleButton').disabled = false;
    setStatus('error', '利用不可');
    const messages = {
      NotAllowedError: 'マイクが拒否されています。macOSの「システム設定 → プライバシーとセキュリティ → マイク」でBBX Controllerを許可し、アプリを再起動してください。',
      NotFoundError: '利用できるマイクが見つかりません。Macの「システム設定 → サウンド → 入力」で入力機器を確認してください。',
      NotReadableError: 'マイクをほかのアプリが使用中か、macOSが入力を開始できませんでした。他の録音アプリを終了して再試行してください。',
      AbortError: 'マイクの開始が中断されました。アプリを再起動してから再試行してください。',
      TimeoutError: `${error.message} アプリを完全に終了してから再試行してください。`,
    };
    $('#message').textContent = messages[error.name] ?? `マイクを開始できません: ${error.message || error.name}`;
  }
}

function stop() {
  running = false; cancelAnimationFrame(animationId); stream?.getTracks().forEach((track) => track.stop()); audioContext?.close();
  $('#toggleButton span:last-child').textContent = 'マイクを開始'; $('#toggleButton').classList.remove('stop');
  setStatus('idle', '待機中'); $('#message').textContent = 'マイクを停止しました。A・S・D キーでボタンのテストができます。';
  $('#levelBar').style.width = '0%'; $('#levelText').textContent = '-∞ dB'; drawSpectrum();
}

$('#toggleButton').addEventListener('click', () => running ? stop() : start());
Object.values(controls).forEach((control) => control.addEventListener('input', updateSettings));
$('#resetButton').addEventListener('click', () => { Object.assign(controls.sensitivity, { value: 65 }); Object.assign(controls.confidence, { value: 25 }); Object.assign(controls.attack, { value: 135 }); Object.assign(controls.cooldown, { value: 180 }); updateSettings(); });
document.querySelectorAll('.trigger-button').forEach((button) => button.addEventListener('click', () => trigger({ a: 'kick', s: 'snare', d: 'hihat' }[button.dataset.key], 'manual')));
window.addEventListener('keydown', (event) => { const type = { a: 'kick', s: 'snare', d: 'hihat' }[event.key.toLowerCase()]; if (type && !event.repeat) trigger(type, 'keyboard'); });
window.addEventListener('resize', () => { resizeCanvas(); drawSpectrum(); });
resizeCanvas(); drawSpectrum(); updateSettings();
})();

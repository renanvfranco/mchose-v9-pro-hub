// MCHOSE V9 Pro Hub — Renderer UI + Low-Latency WebAudio Sidetone Engine

const els = {
  connPill: document.getElementById('connPill'),
  connText: document.getElementById('connText'),
  batteryPercent: document.getElementById('batteryPercent'),
  batteryStateTag: document.getElementById('batteryStateTag'),
  batFill: document.getElementById('batFill'),
  batteryBar: document.getElementById('batteryBar'),
  fwInfo: document.getElementById('fwInfo'),
  btnRefresh: document.getElementById('btnRefresh'),

  mouseCard: document.getElementById('mouseCard'),
  mousePct: document.getElementById('mousePct'),
  mouseState: document.getElementById('mouseState'),
  mouseBar: document.getElementById('mouseBar'),

  kbCard: document.getElementById('kbCard'),
  kbPct: document.getElementById('kbPct'),
  kbState: document.getElementById('kbState'),
  kbBar: document.getElementById('kbBar'),

  btnSpeakerMute: document.getElementById('btnSpeakerMute'),
  speakerVal: document.getElementById('speakerVal'),
  speakerSlider: document.getElementById('speakerSlider'),

  btnMicMute: document.getElementById('btnMicMute'),
  micVal: document.getElementById('micVal'),
  micSlider: document.getElementById('micSlider'),
  micVuFill: document.getElementById('micVuFill'),

  sidetoneToggle: document.getElementById('sidetoneToggle'),
  sidetoneSub: document.getElementById('sidetoneSub'),
  sidetoneControls: document.getElementById('sidetoneControls'),
  sidetoneSlider: document.getElementById('sidetoneSlider'),
  sidetoneVal: document.getElementById('sidetoneVal'),
  sidetoneHpToggle: document.getElementById('sidetoneHpToggle'),

  eqButtons: Array.from(document.querySelectorAll('.seg-btn')),
  matButtons: Array.from(document.querySelectorAll('.mat-btn')),
  autoStartToggle: document.getElementById('autoStartToggle'),

  btnHide: document.getElementById('btnHide'),
  btnClose: document.getElementById('btnClose'),
  btnCheckUpdate: document.getElementById('btnCheckUpdate'),
  updateBanner: document.getElementById('updateBanner'),
  updateText: document.getElementById('updateText'),
  updateProgressWrap: document.getElementById('updateProgressWrap'),
  updateProgressBar: document.getElementById('updateProgressBar'),
  btnInstallUpdate: document.getElementById('btnInstallUpdate')
};

let currentState = {};
let currentSettings = {
  backdropMaterial: 'mica',
  sidetoneEnabled: false,
  sidetoneGain: 75,
  sidetoneHighPass: true,
  autoStart: false
};

let draggingSpeaker = false;
let draggingMic = false;

// --- Low-Latency WebAudio Sidetone Engine ---
class SidetoneEngine {
  constructor() {
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.hpFilter = null;
    this.gainNode = null;
    this.active = false;
    this.gainPercent = 75;
    this.highPass = true;
    this.micMuted = false;
  }

  async findMchoseDevices() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const mic = devices.find(
      (d) => d.kind === 'audioinput' && d.label.toLowerCase().includes('mchose')
    );
    const spk = devices.find(
      (d) => d.kind === 'audiooutput' && d.label.toLowerCase().includes('mchose')
    );
    return {
      micId: mic ? mic.deviceId : undefined,
      spkId: spk ? spk.deviceId : undefined
    };
  }

  async start(gainPercent, highPass) {
    this.gainPercent = gainPercent;
    this.highPass = highPass;
    if (this.active) {
      this.applyParams();
      return;
    }

    try {
      // Request initial mic access so device labels are populated
      const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
      probe.getTracks().forEach((t) => t.stop());

      const { micId, spkId } = await this.findMchoseDevices();
      const constraints = {
        audio: {
          deviceId: micId ? { exact: micId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
          latency: 0
        }
      };

      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.ctx = new AudioContext({ latencyHint: 'interactive' });

      if (spkId && typeof this.ctx.setSinkId === 'function') {
        try {
          await this.ctx.setSinkId(spkId);
        } catch (err) {
          console.warn('[Sidetone] setSinkId fallback to default:', err);
        }
      }

      this.source = this.ctx.createMediaStreamSource(this.stream);
      this.hpFilter = this.ctx.createBiquadFilter();
      this.hpFilter.type = 'highpass';
      this.hpFilter.frequency.value = this.highPass ? 80 : 10;

      this.gainNode = this.ctx.createGain();
      this.source.connect(this.hpFilter);
      this.hpFilter.connect(this.gainNode);
      this.gainNode.connect(this.ctx.destination);

      this.active = true;
      this.applyParams();
      els.sidetoneSub.textContent = this.micMuted
        ? 'Ativo (pausado — microfone mudo)'
        : 'Ativo • Baixa latência';
    } catch (err) {
      console.error('[Sidetone] Failed to start:', err);
      this.stop();
      els.sidetoneSub.textContent = 'Erro ao iniciar microfone';
    }
  }

  applyParams() {
    if (!this.active || !this.ctx || !this.gainNode || !this.hpFilter) return;
    const targetGain = this.micMuted ? 0 : Math.max(0, Math.min(2.0, this.gainPercent / 100));
    this.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.015);
    this.hpFilter.frequency.setTargetAtTime(this.highPass ? 80 : 10, this.ctx.currentTime, 0.02);
    els.sidetoneSub.textContent = this.micMuted
      ? 'Ativo (pausado — microfone mudo)'
      : 'Ativo • Baixa latência';
  }

  setMicMuted(muted) {
    if (this.micMuted === muted) return;
    this.micMuted = muted;
    if (this.active) this.applyParams();
  }

  stop() {
    this.active = false;
    try { if (this.source) this.source.disconnect(); } catch {}
    try { if (this.hpFilter) this.hpFilter.disconnect(); } catch {}
    try { if (this.gainNode) this.gainNode.disconnect(); } catch {}
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.hpFilter = null;
    this.gainNode = null;
    els.sidetoneSub.textContent = 'Desativado';
  }
}

const sidetone = new SidetoneEngine();

// --- UI Helpers ---
function updateSliderFill(slider, value, max = 100) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  slider.style.background = `linear-gradient(90deg, #60cdff 0%, #60cdff ${pct}%, rgba(255,255,255,0.16) ${pct}%, rgba(255,255,255,0.16) 100%)`;
}

function getBatteryColor(battery, state) {
  if (state === 3) return '#60cdff';
  if (battery <= 20) return '#ff7b89';
  if (battery <= 45) return '#fce100';
  return '#6ccb5f';
}

function formatStateLabel(state, connected) {
  if (!connected) return 'Desconectado';
  switch (state) {
    case 3: return 'Carregando';
    case 4: return 'Carga completa';
    case 26: return 'Em espera';
    default: return 'Em uso';
  }
}

function renderPeripheral(cardEl, pctEl, stateEl, barEl, data) {
  if (!cardEl || !pctEl || !stateEl || !barEl) return;
  const p = data || {};
  const present = !!p.present;
  const connected = !!p.connected;
  const sleeping = !!p.sleeping;
  const charging = !!p.charging;

  cardEl.classList.toggle('sleeping', !connected || sleeping);

  if (connected) {
    const bat = Math.max(0, Math.min(100, p.battery || 0));
    const col = getBatteryColor(bat, charging ? 3 : 2);
    pctEl.textContent = `${bat}%`;
    barEl.style.width = `${bat}%`;
    barEl.style.background = col;
    if (charging) {
      stateEl.textContent = 'Carregando';
    } else if (sleeping) {
      stateEl.textContent = 'Em espera';
    } else {
      stateEl.textContent = p.voltageMv > 0 ? `2.4 GHz • ${(p.voltageMv / 1000).toFixed(2)}V` : '2.4 GHz';
    }
    cardEl.title = p.vidPid ? `VID:PID ${p.vidPid}` : '';
  } else {
    pctEl.textContent = '--%';
    barEl.style.width = '0%';
    stateEl.textContent = present ? 'Em espera' : 'Offline';
    cardEl.title = p.vidPid ? `VID:PID ${p.vidPid}` : '';
  }
}

function renderStatus(st) {
  currentState = { ...currentState, ...st };

  const online = !!st.connected && st.batteryState !== 26;
  const standby = !!st.connected && st.batteryState === 26;

  els.connPill.classList.remove('online', 'standby', 'offline');
  if (online) {
    els.connPill.classList.add('online');
    els.connText.textContent = '2.4 GHz';
  } else if (standby) {
    els.connPill.classList.add('standby');
    els.connText.textContent = 'Em espera';
  } else {
    els.connPill.classList.add('offline');
    els.connText.textContent = st.donglePresent ? 'Headset desligado' : 'Desconectado';
  }

  if (online) {
    const bat = Math.max(0, Math.min(100, st.battery || 0));
    const col = getBatteryColor(bat, st.batteryState);
    els.batteryPercent.textContent = `${bat}%`;
    els.batteryStateTag.textContent = formatStateLabel(st.batteryState, true);
    els.batFill.style.width = `${bat}%`;
    els.batFill.style.background = col;
    els.batteryBar.style.width = `${bat}%`;
    els.batteryBar.style.background = col;
  } else {
    els.batteryPercent.textContent = '--%';
    els.batteryStateTag.textContent = formatStateLabel(st.batteryState, st.connected);
    els.batFill.style.width = '0%';
    els.batteryBar.style.width = '0%';
  }

  const fwParts = [];
  if (st.fwDongle) fwParts.push(`Dongle ${st.fwDongle}`);
  if (st.fwHeadset) fwParts.push(`Fone ${st.fwHeadset}`);
  els.fwInfo.textContent = fwParts.length ? fwParts.join(' • ') : 'Receptor 2.4 GHz (VID 291D)';

  renderPeripheral(els.mouseCard, els.mousePct, els.mouseState, els.mouseBar, st.mouse);
  renderPeripheral(els.kbCard, els.kbPct, els.kbState, els.kbBar, st.keyboard);

  // Speaker
  if (!draggingSpeaker && typeof st.speakerVolume === 'number') {
    els.speakerSlider.value = st.speakerVolume;
    updateSliderFill(els.speakerSlider, st.speakerVolume, 100);
    els.speakerVal.textContent = st.speakerMuted ? 'Mudo' : `${st.speakerVolume}%`;
  }
  els.btnSpeakerMute.classList.toggle('muted', !!st.speakerMuted);

  // Mic
  if (!draggingMic && typeof st.micVolume === 'number') {
    els.micSlider.value = st.micVolume;
    updateSliderFill(els.micSlider, st.micVolume, 100);
    els.micVal.textContent = st.micMuted ? 'Mudo' : `${st.micVolume}%`;
  }
  els.btnMicMute.classList.toggle('muted', !!st.micMuted);
  sidetone.setMicMuted(!!st.micMuted);

  // Hardware EQ buttons
  els.eqButtons.forEach((btn) => {
    const mode = Number(btn.dataset.eq);
    btn.classList.toggle('active', online && st.eqMode === mode);
    btn.disabled = !online;
  });
}

function renderSettings(cfg) {
  currentSettings = { ...currentSettings, ...cfg };

  els.sidetoneToggle.checked = !!currentSettings.sidetoneEnabled;
  els.sidetoneSlider.value = currentSettings.sidetoneGain;
  els.sidetoneVal.textContent = `${currentSettings.sidetoneGain}%`;
  updateSliderFill(els.sidetoneSlider, currentSettings.sidetoneGain, 150);
  els.sidetoneHpToggle.checked = !!currentSettings.sidetoneHighPass;
  els.sidetoneControls.classList.toggle('dimmed', !currentSettings.sidetoneEnabled);

  els.autoStartToggle.checked = !!currentSettings.autoStart;

  els.matButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mat === currentSettings.backdropMaterial);
  });

  // Sync live Sidetone WebAudio engine
  if (currentSettings.sidetoneEnabled) {
    sidetone.start(currentSettings.sidetoneGain, currentSettings.sidetoneHighPass);
  } else {
    sidetone.stop();
  }
}

// --- Event Listeners ---
els.btnHide.addEventListener('click', () => window.mchoseApi.minimizeToTray());
els.btnClose.addEventListener('click', () => window.mchoseApi.minimizeToTray());

els.btnRefresh.addEventListener('click', async () => {
  const st = await window.mchoseApi.getStatus(true);
  if (st) renderStatus(st);
});

async function copyDiagOnCardClick(cardEl, stateEl) {
  try {
    const res = await window.mchoseApi.getDiag();
    const text = JSON.stringify(res && res.diag ? res.diag : res, null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    }
    const prev = stateEl.textContent;
    stateEl.textContent = 'Diag copiado!';
    setTimeout(() => { if (stateEl.textContent === 'Diag copiado!') stateEl.textContent = prev; }, 1800);
  } catch {}
}

if (els.mouseCard) {
  els.mouseCard.style.cursor = 'pointer';
  els.mouseCard.addEventListener('click', () => {
    if (!currentState.mouse || !currentState.mouse.connected) {
      copyDiagOnCardClick(els.mouseCard, els.mouseState);
    }
  });
}

// Speaker volume & mute
els.speakerSlider.addEventListener('pointerdown', () => { draggingSpeaker = true; });
els.speakerSlider.addEventListener('pointerup', () => { draggingSpeaker = false; });
els.speakerSlider.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  updateSliderFill(els.speakerSlider, val, 100);
  els.speakerVal.textContent = `${val}%`;
  window.mchoseApi.setSpeakerVolume(val);
  if (currentState.speakerMuted) {
    currentState.speakerMuted = false;
    els.btnSpeakerMute.classList.remove('muted');
    window.mchoseApi.setSpeakerMute(false);
  }
});

els.btnSpeakerMute.addEventListener('click', async () => {
  const next = !currentState.speakerMuted;
  currentState.speakerMuted = next;
  els.btnSpeakerMute.classList.toggle('muted', next);
  els.speakerVal.textContent = next ? 'Mudo' : `${els.speakerSlider.value}%`;
  await window.mchoseApi.setSpeakerMute(next);
});

// Mic volume & mute
els.micSlider.addEventListener('pointerdown', () => { draggingMic = true; });
els.micSlider.addEventListener('pointerup', () => { draggingMic = false; });
els.micSlider.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  updateSliderFill(els.micSlider, val, 100);
  els.micVal.textContent = `${val}%`;
  window.mchoseApi.setMicVolume(val);
  if (currentState.micMuted) {
    currentState.micMuted = false;
    els.btnMicMute.classList.remove('muted');
    sidetone.setMicMuted(false);
    window.mchoseApi.setMicMute(false);
  }
});

els.btnMicMute.addEventListener('click', async () => {
  const next = !currentState.micMuted;
  currentState.micMuted = next;
  els.btnMicMute.classList.toggle('muted', next);
  els.micVal.textContent = next ? 'Mudo' : `${els.micSlider.value}%`;
  sidetone.setMicMuted(next);
  await window.mchoseApi.setMicMute(next);
});

// Sidetone
els.sidetoneToggle.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ sidetoneEnabled: e.target.checked });
});

els.sidetoneSlider.addEventListener('input', (e) => {
  const val = Number(e.target.value);
  els.sidetoneVal.textContent = `${val}%`;
  updateSliderFill(els.sidetoneSlider, val, 150);
  sidetone.gainPercent = val;
  sidetone.applyParams();
});

els.sidetoneSlider.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ sidetoneGain: Number(e.target.value) });
});

els.sidetoneHpToggle.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ sidetoneHighPass: e.target.checked });
});

// Hardware EQ
els.eqButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mode = Number(btn.dataset.eq);
    els.eqButtons.forEach((b) => b.classList.toggle('active', b === btn));
    const res = await window.mchoseApi.setEq(mode);
    if (res && res.ok) {
      currentState.eqMode = res.eqMode;
    }
  });
});

// Backdrop Material
els.matButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    window.mchoseApi.updateSettings({ backdropMaterial: btn.dataset.mat });
  });
});

// AutoStart
els.autoStartToggle.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ autoStart: e.target.checked });
});

// Fast VU meter + Windows volume sync loop (only while window is visible)
let meterTimer = null;
function startMeterLoop() {
  if (meterTimer) return;
  meterTimer = setInterval(async () => {
    if (document.hidden) return;
    const m = await window.mchoseApi.getMeter();
    if (m && m.ok) {
      const peakPct = Math.min(100, Math.round((m.micPeak || 0) * 140));
      els.micVuFill.style.width = m.micMuted ? '0%' : `${peakPct}%`;

      if (!draggingSpeaker && typeof m.speakerVolume === 'number') {
        els.speakerSlider.value = m.speakerVolume;
        updateSliderFill(els.speakerSlider, m.speakerVolume, 100);
        els.speakerVal.textContent = m.speakerMuted ? 'Mudo' : `${m.speakerVolume}%`;
        els.btnSpeakerMute.classList.toggle('muted', !!m.speakerMuted);
        currentState.speakerMuted = !!m.speakerMuted;
      }
      if (!draggingMic && typeof m.micVolume === 'number') {
        els.micSlider.value = m.micVolume;
        updateSliderFill(els.micSlider, m.micVolume, 100);
        els.micVal.textContent = m.micMuted ? 'Mudo' : `${m.micVolume}%`;
        els.btnMicMute.classList.toggle('muted', !!m.micMuted);
        currentState.micMuted = !!m.micMuted;
        sidetone.setMicMuted(!!m.micMuted);
      }
    }
  }, 85);
}

function renderUpdateState(u) {
  if (!els.updateBanner || !u) return;
  const st = u.status || 'idle';
  els.updateBanner.classList.remove('error');
  els.btnCheckUpdate.classList.toggle('has-update', st === 'available' || st === 'downloading');

  if (st === 'idle') {
    els.updateBanner.classList.add('hidden');
    return;
  }

  if (st === 'checking') {
    els.updateBanner.classList.remove('hidden');
    els.updateText.textContent = 'Verificando atualizações...';
    els.updateProgressWrap.classList.add('hidden');
    els.btnInstallUpdate.disabled = true;
    els.btnInstallUpdate.textContent = '...';
    return;
  }

  if (st === 'up-to-date') {
    els.updateBanner.classList.remove('hidden');
    els.updateText.textContent = u.message || `Atualizado (v${u.currentVersion})`;
    els.updateProgressWrap.classList.add('hidden');
    els.btnInstallUpdate.style.display = 'none';
    setTimeout(() => {
      if (els.btnInstallUpdate.style.display === 'none') {
        els.updateBanner.classList.add('hidden');
        els.btnInstallUpdate.style.display = '';
      }
    }, 3500);
    return;
  }

  if (st === 'available') {
    els.updateBanner.classList.remove('hidden');
    els.updateText.textContent = `Nova versão v${u.latestVersion} disponível`;
    els.updateProgressWrap.classList.add('hidden');
    els.btnInstallUpdate.style.display = '';
    els.btnInstallUpdate.disabled = false;
    els.btnInstallUpdate.textContent = u.assetUrl ? 'Atualizar agora' : 'Baixar';
    return;
  }

  if (st === 'downloading') {
    els.updateBanner.classList.remove('hidden');
    els.updateText.textContent = `Baixando v${u.latestVersion}... ${u.progress || 0}%`;
    els.updateProgressWrap.classList.remove('hidden');
    els.updateProgressBar.style.width = `${u.progress || 0}%`;
    els.btnInstallUpdate.style.display = '';
    els.btnInstallUpdate.disabled = true;
    els.btnInstallUpdate.textContent = `${u.progress || 0}%`;
    return;
  }

  if (st === 'downloaded') {
    els.updateBanner.classList.remove('hidden');
    els.updateText.textContent = 'Abrindo instalador...';
    els.updateProgressWrap.classList.remove('hidden');
    els.updateProgressBar.style.width = '100%';
    els.btnInstallUpdate.disabled = true;
    els.btnInstallUpdate.textContent = 'Instalando';
    return;
  }

  if (st === 'error') {
    els.updateBanner.classList.remove('hidden');
    els.updateBanner.classList.add('error');
    els.updateText.textContent = u.message || 'Erro ao verificar atualização';
    els.updateProgressWrap.classList.add('hidden');
    els.btnInstallUpdate.style.display = '';
    els.btnInstallUpdate.disabled = false;
    els.btnInstallUpdate.textContent = 'Tentar de novo';
  }
}

if (els.btnCheckUpdate) {
  els.btnCheckUpdate.addEventListener('click', () => {
    window.mchoseApi.checkForUpdates();
  });
}

if (els.btnInstallUpdate) {
  els.btnInstallUpdate.addEventListener('click', () => {
    if (els.btnInstallUpdate.textContent === 'Tentar de novo') {
      window.mchoseApi.checkForUpdates();
    } else {
      window.mchoseApi.installUpdate();
    }
  });
}

// Bootstrap
async function init() {
  window.mchoseApi.onStatusUpdate((st) => renderStatus(st));
  window.mchoseApi.onSettingsUpdate((cfg) => renderSettings(cfg));
  window.mchoseApi.onUpdateState((u) => renderUpdateState(u));

  const [cfg, st, upd] = await Promise.all([
    window.mchoseApi.getSettings(),
    window.mchoseApi.getStatus(),
    window.mchoseApi.getUpdateState()
  ]);
  if (cfg) renderSettings(cfg);
  if (st) renderStatus(st);
  if (upd) renderUpdateState(upd);
  startMeterLoop();
}

init();

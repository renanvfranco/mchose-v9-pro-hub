const els = {
  batPct: document.getElementById('popBatPct'),
  batState: document.getElementById('popBatState'),
  batBar: document.getElementById('popBatBar'),
  mouseChip: document.getElementById('popMouseChip'),
  mousePct: document.getElementById('popMousePct'),
  mouseBar: document.getElementById('popMouseBar'),
  kbChip: document.getElementById('popKbChip'),
  kbPct: document.getElementById('popKbPct'),
  kbBar: document.getElementById('popKbBar'),
  openMain: document.getElementById('popOpenMain'),
  quit: document.getElementById('popQuit'),

  spkMute: document.getElementById('popSpkMute'),
  spkSlider: document.getElementById('popSpkSlider'),
  spkVal: document.getElementById('popSpkVal'),

  micMute: document.getElementById('popMicMute'),
  micSlider: document.getElementById('popMicSlider'),
  micVal: document.getElementById('popMicVal'),

  stToggle: document.getElementById('popStToggle'),
  stSlider: document.getElementById('popStSlider'),
  stVal: document.getElementById('popStVal'),

  eqPills: Array.from(document.querySelectorAll('.eq-pill'))
};

let state = {};
let cfg = { sidetoneEnabled: false, sidetoneGain: 75 };
let dragSpk = false;
let dragMic = false;

function fillSlider(slider, val, max = 100) {
  const pct = Math.max(0, Math.min(100, (val / max) * 100));
  slider.style.background = `linear-gradient(90deg, #60cdff 0%, #60cdff ${pct}%, rgba(255,255,255,0.16) ${pct}%, rgba(255,255,255,0.16) 100%)`;
}

function batColor(bat, st) {
  if (st === 3) return '#60cdff';
  if (bat <= 20) return '#ff7b89';
  if (bat <= 45) return '#fce100';
  return '#6ccb5f';
}

function stateLabel(st, connected) {
  if (!connected) return 'Desconectado';
  switch (st) {
    case 3: return 'Carregando';
    case 4: return 'Carga completa';
    case 26: return 'Em espera';
    default: return 'Em uso • 2.4 GHz';
  }
}

function renderMiniChip(chipEl, pctEl, barEl, data) {
  if (!chipEl || !pctEl || !barEl) return;
  const p = data || {};
  const connected = !!p.connected;
  const sleeping = !!p.sleeping;
  chipEl.classList.toggle('sleeping', !connected || sleeping);
  if (connected) {
    const bat = Math.max(0, Math.min(100, p.battery || 0));
    pctEl.textContent = p.charging ? `${bat}%⚡` : `${bat}%`;
    barEl.style.width = `${bat}%`;
    barEl.style.background = batColor(bat, p.charging ? 3 : 2);
    chipEl.title = p.charging ? 'Carregando' : (sleeping ? 'Em espera' : '2.4 GHz');
  } else {
    pctEl.textContent = '--%';
    barEl.style.width = '0%';
    chipEl.title = p.present ? 'Em espera' : 'Offline';
  }
}

function renderStatus(s) {
  state = { ...state, ...s };
  const online = !!s.connected && s.batteryState !== 26;

  if (online) {
    const bat = Math.max(0, Math.min(100, s.battery || 0));
    const col = batColor(bat, s.batteryState);
    els.batPct.textContent = `${bat}%`;
    els.batState.textContent = stateLabel(s.batteryState, true);
    els.batBar.style.width = `${bat}%`;
    els.batBar.style.background = col;
  } else {
    els.batPct.textContent = '--%';
    els.batState.textContent = stateLabel(s.batteryState, s.connected);
    els.batBar.style.width = '0%';
  }

  renderMiniChip(els.mouseChip, els.mousePct, els.mouseBar, s.mouse);
  renderMiniChip(els.kbChip, els.kbPct, els.kbBar, s.keyboard);

  if (!dragSpk && typeof s.speakerVolume === 'number') {
    els.spkSlider.value = s.speakerVolume;
    fillSlider(els.spkSlider, s.speakerVolume, 100);
    els.spkVal.textContent = s.speakerMuted ? 'Mudo' : `${s.speakerVolume}%`;
  }
  els.spkMute.classList.toggle('muted', !!s.speakerMuted);

  if (!dragMic && typeof s.micVolume === 'number') {
    els.micSlider.value = s.micVolume;
    fillSlider(els.micSlider, s.micVolume, 100);
    els.micVal.textContent = s.micMuted ? 'Mudo' : `${s.micVolume}%`;
  }
  els.micMute.classList.toggle('muted', !!s.micMuted);

  els.eqPills.forEach((btn) => {
    const mode = Number(btn.dataset.eq);
    btn.classList.toggle('active', online && s.eqMode === mode);
    btn.disabled = !online;
  });
}

function renderSettings(c) {
  cfg = { ...cfg, ...c };
  els.stToggle.checked = !!cfg.sidetoneEnabled;
  els.stSlider.value = cfg.sidetoneGain;
  els.stVal.textContent = `${cfg.sidetoneGain}%`;
  fillSlider(els.stSlider, cfg.sidetoneGain, 150);
  els.stSlider.classList.toggle('dimmed', !cfg.sidetoneEnabled);
}

// Actions
els.openMain.addEventListener('click', () => window.mchoseApi.openMainWindow());
els.quit.addEventListener('click', () => window.mchoseApi.quitApp());

els.spkSlider.addEventListener('pointerdown', () => { dragSpk = true; });
els.spkSlider.addEventListener('pointerup', () => { dragSpk = false; });
els.spkSlider.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  fillSlider(els.spkSlider, v, 100);
  els.spkVal.textContent = `${v}%`;
  window.mchoseApi.setSpeakerVolume(v);
  if (state.speakerMuted) {
    state.speakerMuted = false;
    els.spkMute.classList.remove('muted');
    window.mchoseApi.setSpeakerMute(false);
  }
});

els.spkMute.addEventListener('click', async () => {
  const next = !state.speakerMuted;
  state.speakerMuted = next;
  els.spkMute.classList.toggle('muted', next);
  els.spkVal.textContent = next ? 'Mudo' : `${els.spkSlider.value}%`;
  await window.mchoseApi.setSpeakerMute(next);
});

els.micSlider.addEventListener('pointerdown', () => { dragMic = true; });
els.micSlider.addEventListener('pointerup', () => { dragMic = false; });
els.micSlider.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  fillSlider(els.micSlider, v, 100);
  els.micVal.textContent = `${v}%`;
  window.mchoseApi.setMicVolume(v);
  if (state.micMuted) {
    state.micMuted = false;
    els.micMute.classList.remove('muted');
    window.mchoseApi.setMicMute(false);
  }
});

els.micMute.addEventListener('click', async () => {
  const next = !state.micMuted;
  state.micMuted = next;
  els.micMute.classList.toggle('muted', next);
  els.micVal.textContent = next ? 'Mudo' : `${els.micSlider.value}%`;
  await window.mchoseApi.setMicMute(next);
});

els.stToggle.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ sidetoneEnabled: e.target.checked });
});

els.stSlider.addEventListener('input', (e) => {
  const v = Number(e.target.value);
  els.stVal.textContent = `${v}%`;
  fillSlider(els.stSlider, v, 150);
  window.mchoseApi.updateSettings({ sidetoneGain: v });
});

els.eqPills.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mode = Number(btn.dataset.eq);
    els.eqPills.forEach((b) => b.classList.toggle('active', b === btn));
    await window.mchoseApi.setEq(mode);
  });
});

async function init() {
  window.mchoseApi.onStatusUpdate((s) => renderStatus(s));
  window.mchoseApi.onSettingsUpdate((c) => renderSettings(c));
  const [c, s] = await Promise.all([
    window.mchoseApi.getSettings(),
    window.mchoseApi.getStatus()
  ]);
  if (c) renderSettings(c);
  if (s) renderStatus(s);
}

init();

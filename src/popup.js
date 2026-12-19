const POP_META = {
  headset: { name: 'MCHOSE', img: '../assets/device-mchose-v9-pro.jpg' },
  mouse: { name: 'Lamzu', img: '../assets/device-lamzu-atlantis.jpg' },
  keyboard: { name: 'TH80 Pro', img: '../assets/device-th80-pro.jpg' }
};

const els = {
  deviceGrid: document.getElementById('popDeviceGrid'),
  wVolume: document.getElementById('popWidgetVolume'),
  wMic: document.getElementById('popWidgetMic'),
  wSidetone: document.getElementById('popWidgetSidetone'),
  wEq: document.getElementById('popWidgetEq'),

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
let cfg = {
  sidetoneEnabled: false,
  sidetoneGain: 75,
  deviceOrder: ['headset', 'mouse', 'keyboard'],
  widgets: { volume: true, mic: true, sidetone: true, eq: true }
};
let dragSpk = false;
let dragMic = false;
const popTileEls = {};

function fillSlider(slider, val, max = 100) {
  const pct = Math.max(0, Math.min(100, (val / max) * 100));
  slider.style.background = `linear-gradient(90deg, #4cc2ff 0%, #4cc2ff ${pct}%, rgba(255,255,255,0.2) ${pct}%, rgba(255,255,255,0.2) 100%)`;
}

function batColor(bat, charging) {
  if (charging) return '#4cc2ff';
  if (bat <= 20) return '#ff7b89';
  if (bat <= 45) return '#fce100';
  return '#6ccb5f';
}

function applyPopOrder(order) {
  const safe = Array.isArray(order) && order.length === 3 ? order : ['headset', 'mouse', 'keyboard'];
  safe.forEach((id) => {
    if (!POP_META[id]) return;
    if (!popTileEls[id]) {
      const tile = document.createElement('div');
      tile.className = 'pop-tile';
      tile.innerHTML = `
        <img src="${POP_META[id].img}" alt="${POP_META[id].name}" />
        <div class="pop-tile-pct">--%</div>
        <div class="pop-tile-name">${POP_META[id].name}</div>
        <div class="pop-tile-bar"><div class="pop-tile-bar-fill"></div></div>
      `;
      popTileEls[id] = tile;
    }
    els.deviceGrid.appendChild(popTileEls[id]);
  });
}

function getSnap(id, s) {
  if (id === 'headset') {
    const online = !!s.connected && s.batteryState !== 26;
    return {
      connected: !!s.connected,
      sleeping: !!s.connected && s.batteryState === 26,
      charging: s.batteryState === 3,
      battery: online ? Math.max(0, Math.min(100, s.battery || 0)) : 0
    };
  }
  const p = (id === 'mouse' ? s.mouse : s.keyboard) || {};
  return {
    connected: !!p.connected,
    sleeping: !!p.sleeping || (!!p.present && !p.connected),
    charging: !!p.charging,
    battery: p.connected ? Math.max(0, Math.min(100, p.battery || 0)) : 0
  };
}

function renderStatus(s) {
  state = { ...state, ...s };
  ['headset', 'mouse', 'keyboard'].forEach((id) => {
    const tile = popTileEls[id];
    if (!tile) return;
    const snap = getSnap(id, state);
    tile.classList.toggle('charging', snap.charging);
    tile.classList.toggle('sleeping', !snap.connected || snap.sleeping);
    const pctEl = tile.querySelector('.pop-tile-pct');
    const barEl = tile.querySelector('.pop-tile-bar-fill');
    if (snap.connected) {
      pctEl.textContent = snap.charging ? `${snap.battery}%⚡` : `${snap.battery}%`;
      barEl.style.width = `${snap.battery}%`;
      barEl.style.background = batColor(snap.battery, snap.charging);
    } else {
      pctEl.textContent = '--%';
      barEl.style.width = '0%';
    }
  });

  const hsOnline = !!s.connected && s.batteryState !== 26;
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
    btn.classList.toggle('active', hsOnline && s.eqMode === mode);
    btn.disabled = !hsOnline;
  });
}

function renderSettings(c) {
  cfg = {
    ...cfg,
    ...c,
    deviceOrder: Array.isArray(c.deviceOrder) ? c.deviceOrder : cfg.deviceOrder,
    widgets: { ...cfg.widgets, ...(c.widgets || {}) }
  };

  applyPopOrder(cfg.deviceOrder);
  els.wVolume.classList.toggle('hidden', cfg.widgets.volume === false);
  els.wMic.classList.toggle('hidden', cfg.widgets.mic === false);
  els.wSidetone.classList.toggle('hidden', cfg.widgets.sidetone === false);
  els.wEq.classList.toggle('hidden', cfg.widgets.eq === false);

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

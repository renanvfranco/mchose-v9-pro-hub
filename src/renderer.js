// RMZ-hub v1.2.0 — Windows 11 Quick Settings UI + Drag & Drop + Pinnable Widgets + Low-Latency Sidetone

const DEVICE_META = {
  headset: {
    id: 'headset',
    name: 'MCHOSE V9 Pro',
    role: 'Headset',
    img: '../assets/device-mchose-v9-pro.jpg'
  },
  mouse: {
    id: 'mouse',
    name: 'Lamzu Atlantis',
    role: 'Mouse',
    img: '../assets/device-lamzu-atlantis.jpg'
  },
  keyboard: {
    id: 'keyboard',
    name: 'Epomaker TH80 Pro',
    role: 'Teclado',
    img: '../assets/device-th80-pro.jpg'
  }
};

const els = {
  deviceGrid: document.getElementById('deviceGrid'),
  widgetsDivider: document.getElementById('widgetsDivider'),
  widgetsEmpty: document.getElementById('widgetsEmpty'),

  widgetVolume: document.getElementById('widgetVolume'),
  widgetMic: document.getElementById('widgetMic'),
  widgetSidetone: document.getElementById('widgetSidetone'),
  widgetEq: document.getElementById('widgetEq'),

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
  trayButtons: Array.from(document.querySelectorAll('.tray-dev-btn')),
  unpinButtons: Array.from(document.querySelectorAll('.widget-unpin')),

  wToggleVolume: document.getElementById('wToggleVolume'),
  wToggleMic: document.getElementById('wToggleMic'),
  wToggleSidetone: document.getElementById('wToggleSidetone'),
  wToggleEq: document.getElementById('wToggleEq'),
  orderList: document.getElementById('orderList'),

  settingsDrawer: document.getElementById('settingsDrawer'),
  btnOpenSettings: document.getElementById('btnOpenSettings'),
  btnCloseDrawer: document.getElementById('btnCloseDrawer'),
  autoStartToggle: document.getElementById('autoStartToggle'),
  btnRefresh: document.getElementById('btnRefresh'),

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
  autoStart: false,
  deviceOrder: ['headset', 'mouse', 'keyboard'],
  trayDevice: 'headset',
  widgets: {
    volume: true,
    mic: true,
    sidetone: true,
    eq: true
  }
};

let draggingSpeaker = false;
let draggingMic = false;
let draggedDeviceId = null;
const tileEls = {};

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
    const mic = devices.find((d) => d.kind === 'audioinput' && d.label.toLowerCase().includes('mchose'));
    const spk = devices.find((d) => d.kind === 'audiooutput' && d.label.toLowerCase().includes('mchose'));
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
        try { await this.ctx.setSinkId(spkId); } catch {}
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
    } catch (err) {
      console.error('[Sidetone] Failed to start:', err);
      this.stop();
      if (els.sidetoneSub) els.sidetoneSub.textContent = 'Erro no microfone';
    }
  }

  applyParams() {
    if (!this.active || !this.ctx || !this.gainNode || !this.hpFilter) return;
    const targetGain = this.micMuted ? 0 : Math.max(0, Math.min(2.0, this.gainPercent / 100));
    this.gainNode.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.015);
    this.hpFilter.frequency.setTargetAtTime(this.highPass ? 80 : 10, this.ctx.currentTime, 0.02);
    if (els.sidetoneSub) {
      els.sidetoneSub.textContent = this.micMuted ? 'Pausado (mudo)' : 'Ativo • Baixa latência';
    }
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
    if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.hpFilter = null;
    this.gainNode = null;
    if (els.sidetoneSub) els.sidetoneSub.textContent = 'Desativado';
  }
}

const sidetone = new SidetoneEngine();

// --- Helpers ---
function updateSliderFill(slider, value, max = 100) {
  if (!slider) return;
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  slider.style.background = `linear-gradient(90deg, #4cc2ff 0%, #4cc2ff ${pct}%, rgba(255,255,255,0.2) ${pct}%, rgba(255,255,255,0.2) 100%)`;
}

function getBatteryColor(battery, charging) {
  if (charging) return '#4cc2ff';
  if (battery <= 20) return '#ff7b89';
  if (battery <= 45) return '#fce100';
  return '#6ccb5f';
}

function getDeviceSnapshot(id, st) {
  if (id === 'headset') {
    const online = !!st.connected && st.batteryState !== 26;
    const sleeping = !!st.connected && st.batteryState === 26;
    const charging = st.batteryState === 3;
    const full = st.batteryState === 4;
    const fw = [st.fwDongle, st.fwHeadset].filter(Boolean).join(' • ');
    return {
      present: !!st.donglePresent,
      connected: !!st.connected,
      online,
      sleeping,
      charging,
      battery: online ? Math.max(0, Math.min(100, st.battery || 0)) : 0,
      badge: charging ? 'Carregando' : (full ? '100%' : (online ? '2.4 GHz' : (sleeping ? 'Espera' : 'Offline'))),
      sub: online ? (fw || 'Headset • 2.4 GHz') : (st.donglePresent ? 'Headset desligado' : 'Desconectado')
    };
  }

  const p = (id === 'mouse' ? st.mouse : st.keyboard) || {};
  const online = !!p.connected && !p.sleeping;
  const subParts = [DEVICE_META[id].role];
  if (p.voltageMv > 0 && online) subParts.push(`${(p.voltageMv / 1000).toFixed(2)}V`);
  else if (p.vidPid) subParts.push(p.vidPid);
  return {
    present: !!p.present,
    connected: !!p.connected,
    online,
    sleeping: !!p.sleeping || (!!p.present && !p.connected),
    charging: !!p.charging,
    battery: p.connected ? Math.max(0, Math.min(100, p.battery || 0)) : 0,
    badge: p.charging ? 'Carregando' : (online ? '2.4 GHz' : (p.present ? 'Espera' : 'Offline')),
    sub: subParts.join(' • ')
  };
}

// --- Build & Reorder Device Tiles ---
function createDeviceTile(id) {
  const meta = DEVICE_META[id];
  const tile = document.createElement('article');
  tile.className = 'device-tile offline';
  tile.dataset.device = id;
  tile.draggable = true;

  tile.innerHTML = `
    <div class="tile-photo-box">
      <img src="${meta.img}" alt="${meta.name}" />
      <div class="tile-badge"><span class="tile-dot"></span><span class="badge-text">Buscando</span></div>
      <div class="tile-pct-pill">--%</div>
      <div class="tile-bar"><div class="tile-bar-fill"></div></div>
    </div>
    <div class="tile-caption">
      <div class="tile-name">${meta.name}</div>
      <div class="tile-sub">${meta.role}</div>
    </div>
  `;

  tile.addEventListener('dragstart', (e) => {
    draggedDeviceId = id;
    tile.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', id); } catch {}
  });

  tile.addEventListener('dragend', () => {
    draggedDeviceId = null;
    tile.classList.remove('dragging');
    Object.values(tileEls).forEach((el) => el.classList.remove('drag-over'));
  });

  tile.addEventListener('dragover', (e) => {
    e.preventDefault();
    if (draggedDeviceId && draggedDeviceId !== id) {
      tile.classList.add('drag-over');
    }
  });

  tile.addEventListener('dragleave', () => {
    tile.classList.remove('drag-over');
  });

  tile.addEventListener('drop', (e) => {
    e.preventDefault();
    tile.classList.remove('drag-over');
    const src = draggedDeviceId || (e.dataTransfer ? e.dataTransfer.getData('text/plain') : '');
    if (!src || src === id) return;

    const order = [...(currentSettings.deviceOrder || ['headset', 'mouse', 'keyboard'])];
    const fromIdx = order.indexOf(src);
    const toIdx = order.indexOf(id);
    if (fromIdx < 0 || toIdx < 0) return;

    order.splice(fromIdx, 1);
    order.splice(toIdx, 0, src);
    currentSettings.deviceOrder = order;
    applyDeviceOrder(order);
    renderOrderList(order);
    window.mchoseApi.updateSettings({ deviceOrder: order });
  });

  // Click offline mouse/keyboard card to copy diagnostics to clipboard
  if (id === 'mouse' || id === 'keyboard') {
    tile.addEventListener('click', async () => {
      const snap = getDeviceSnapshot(id, currentState);
      if (snap.connected) return;
      try {
        const res = await window.mchoseApi.getDiag();
        const text = JSON.stringify(res && res.diag ? res.diag : res, null, 2);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
        }
        const badgeText = tile.querySelector('.badge-text');
        if (badgeText) {
          const prev = badgeText.textContent;
          badgeText.textContent = 'Diag copiado!';
          setTimeout(() => { if (badgeText.textContent === 'Diag copiado!') badgeText.textContent = prev; }, 1600);
        }
      } catch {}
    });
  }

  return tile;
}

function applyDeviceOrder(order) {
  const safeOrder = Array.isArray(order) && order.length === 3
    ? order
    : ['headset', 'mouse', 'keyboard'];

  safeOrder.forEach((id) => {
    if (!DEVICE_META[id]) return;
    if (!tileEls[id]) {
      tileEls[id] = createDeviceTile(id);
    }
    els.deviceGrid.appendChild(tileEls[id]);
  });
}

function renderOrderList(order) {
  if (!els.orderList) return;
  els.orderList.innerHTML = '';
  order.forEach((id, idx) => {
    const row = document.createElement('div');
    row.className = 'order-item';
    row.innerHTML = `
      <span>${idx + 1}. ${DEVICE_META[id].name}</span>
      <div class="order-btns">
        <button class="order-btn" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>←</button>
        <button class="order-btn" data-dir="1" ${idx === order.length - 1 ? 'disabled' : ''}>→</button>
      </div>
    `;
    row.querySelectorAll('.order-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = Number(btn.dataset.dir);
        const next = [...order];
        const target = idx + dir;
        if (target < 0 || target >= next.length) return;
        const tmp = next[idx];
        next[idx] = next[target];
        next[target] = tmp;
        currentSettings.deviceOrder = next;
        applyDeviceOrder(next);
        renderOrderList(next);
        window.mchoseApi.updateSettings({ deviceOrder: next });
      });
    });
    els.orderList.appendChild(row);
  });
}

function renderTiles(st) {
  ['headset', 'mouse', 'keyboard'].forEach((id) => {
    const tile = tileEls[id];
    if (!tile) return;
    const snap = getDeviceSnapshot(id, st);

    tile.classList.remove('online', 'charging', 'sleeping', 'offline');
    if (snap.charging) tile.classList.add('charging');
    else if (snap.online) tile.classList.add('online');
    else if (snap.sleeping) tile.classList.add('sleeping');
    else tile.classList.add('offline');

    const badgeEl = tile.querySelector('.tile-badge');
    badgeEl.classList.remove('online', 'charging');
    if (snap.charging) badgeEl.classList.add('charging');
    else if (snap.online) badgeEl.classList.add('online');
    tile.querySelector('.badge-text').textContent = snap.badge;

    const pctEl = tile.querySelector('.tile-pct-pill');
    const barEl = tile.querySelector('.tile-bar-fill');
    if (snap.connected && (snap.online || snap.sleeping)) {
      pctEl.textContent = `${snap.battery}%`;
      barEl.style.width = `${snap.battery}%`;
      barEl.style.background = getBatteryColor(snap.battery, snap.charging);
    } else {
      pctEl.textContent = '--%';
      barEl.style.width = '0%';
    }

    tile.querySelector('.tile-sub').textContent = snap.sub;
  });
}

function renderStatus(st) {
  currentState = { ...currentState, ...st };
  renderTiles(currentState);

  const hsOnline = !!st.connected && st.batteryState !== 26;

  if (!draggingSpeaker && typeof st.speakerVolume === 'number') {
    els.speakerSlider.value = st.speakerVolume;
    updateSliderFill(els.speakerSlider, st.speakerVolume, 100);
    els.speakerVal.textContent = st.speakerMuted ? 'Mudo' : `${st.speakerVolume}%`;
  }
  els.btnSpeakerMute.classList.toggle('muted', !!st.speakerMuted);

  if (!draggingMic && typeof st.micVolume === 'number') {
    els.micSlider.value = st.micVolume;
    updateSliderFill(els.micSlider, st.micVolume, 100);
    els.micVal.textContent = st.micMuted ? 'Mudo' : `${st.micVolume}%`;
  }
  els.btnMicMute.classList.toggle('muted', !!st.micMuted);
  sidetone.setMicMuted(!!st.micMuted);

  els.eqButtons.forEach((btn) => {
    const mode = Number(btn.dataset.eq);
    btn.classList.toggle('active', hsOnline && st.eqMode === mode);
    btn.disabled = !hsOnline;
  });
}

function applyWidgetVisibility(w) {
  const map = [
    ['volume', els.widgetVolume, els.wToggleVolume],
    ['mic', els.widgetMic, els.wToggleMic],
    ['sidetone', els.widgetSidetone, els.wToggleSidetone],
    ['eq', els.widgetEq, els.wToggleEq]
  ];
  let visibleCount = 0;
  map.forEach(([key, el, toggle]) => {
    const show = w[key] !== false;
    if (el) el.classList.toggle('hidden', !show);
    if (toggle) toggle.checked = show;
    if (show) visibleCount++;
  });
  els.widgetsEmpty.classList.toggle('hidden', visibleCount > 0);
}

function renderSettings(cfg) {
  currentSettings = {
    ...currentSettings,
    ...cfg,
    deviceOrder: Array.isArray(cfg.deviceOrder) ? cfg.deviceOrder : currentSettings.deviceOrder,
    widgets: { ...currentSettings.widgets, ...(cfg.widgets || {}) }
  };

  applyDeviceOrder(currentSettings.deviceOrder);
  renderOrderList(currentSettings.deviceOrder);
  applyWidgetVisibility(currentSettings.widgets);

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

  els.trayButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tray === currentSettings.trayDevice);
  });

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

els.btnOpenSettings.addEventListener('click', () => {
  const willOpen = els.settingsDrawer.classList.contains('hidden');
  els.settingsDrawer.classList.toggle('hidden', !willOpen);
  els.btnOpenSettings.classList.toggle('active', willOpen);
});

els.btnCloseDrawer.addEventListener('click', () => {
  els.settingsDrawer.classList.add('hidden');
  els.btnOpenSettings.classList.remove('active');
});

// Widget pin/unpin buttons & drawer toggles
els.unpinButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.unpin;
    window.mchoseApi.updateSettings({ widgets: { [key]: false } });
  });
});

[
  ['volume', els.wToggleVolume],
  ['mic', els.wToggleMic],
  ['sidetone', els.wToggleSidetone],
  ['eq', els.wToggleEq]
].forEach(([key, toggle]) => {
  if (!toggle) return;
  toggle.addEventListener('change', () => {
    window.mchoseApi.updateSettings({ widgets: { [key]: toggle.checked } });
  });
});

// Speaker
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

// Mic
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
  window.mchoseApi.updateSettings({ sidetoneGain: val });
});

els.sidetoneHpToggle.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ sidetoneHighPass: e.target.checked });
});

// EQ
els.eqButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mode = Number(btn.dataset.eq);
    els.eqButtons.forEach((b) => b.classList.toggle('active', b === btn));
    await window.mchoseApi.setEq(mode);
  });
});

// Tray device picker
els.trayButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    window.mchoseApi.updateSettings({ trayDevice: btn.dataset.tray });
  });
});

// Backdrop material & autostart
els.matButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    window.mchoseApi.updateSettings({ backdropMaterial: btn.dataset.mat });
  });
});

els.autoStartToggle.addEventListener('change', (e) => {
  window.mchoseApi.updateSettings({ autoStart: e.target.checked });
});

// Auto-Updater UI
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
    els.btnInstallUpdate.style.display = '';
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

els.btnCheckUpdate.addEventListener('click', () => window.mchoseApi.checkForUpdates());
els.btnInstallUpdate.addEventListener('click', () => {
  if (els.btnInstallUpdate.textContent === 'Tentar de novo') {
    window.mchoseApi.checkForUpdates();
  } else {
    window.mchoseApi.installUpdate();
  }
});

// Live VU Meter Loop
let meterTimer = null;
function startMeterLoop() {
  if (meterTimer) clearInterval(meterTimer);
  meterTimer = setInterval(async () => {
    if (document.hidden || currentSettings.widgets.mic === false) return;
    const m = await window.mchoseApi.getMeter();
    if (m && m.ok) {
      const pct = m.micMuted ? 0 : Math.min(100, Math.round((m.micPeak || 0) * 140));
      els.micVuFill.style.width = `${pct}%`;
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

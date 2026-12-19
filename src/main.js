const { app, BrowserWindow, Tray, ipcMain, Notification, screen, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const { BridgeClient } = require('./bridgeClient');
const { createBatteryTrayIcon } = require('./trayIcon');
const { GitHubUpdater } = require('./updater');

// Ensure dark Fluent theme on Windows 11 so Mica/Acrylic uses dark tint
nativeTheme.themeSource = 'dark';

const DEFAULT_SETTINGS = {
  backdropMaterial: 'mica', // 'mica' | 'acrylic' | 'tabbed'
  sidetoneEnabled: false,
  sidetoneGain: 75, // 0..150 (%)
  sidetoneHighPass: true,
  lowBatteryNotify: true,
  autoStart: false,
  deviceOrder: ['headset', 'mouse', 'keyboard'],
  trayDevice: 'headset', // 'headset' | 'mouse' | 'keyboard'
  widgets: {
    volume: true,
    mic: true,
    sidetone: true,
    eq: true
  }
};

let mainWindow = null;
let popupWindow = null;
let tray = null;
let bridge = null;
let updater = null;
let pollTimer = null;
let updateTimer = null;
let isQuitting = false;
let lowBatteryNotified = false;
let mouseLowNotified = false;
let keyboardLowNotified = false;
let lastPopupHideAt = 0;

let settings = { ...DEFAULT_SETTINGS };
let deviceState = {
  donglePresent: false,
  connected: false,
  battery: 0,
  batteryState: 0,
  eqMode: 0,
  fwDongle: '',
  fwHeadset: '',
  speakerFound: false,
  speakerVolume: 50,
  speakerMuted: false,
  micFound: false,
  micVolume: 80,
  micMuted: false,
  micPeak: 0,
  mouse: {
    present: false,
    connected: false,
    sleeping: false,
    battery: 0,
    charging: false,
    voltageMv: 0,
    vidPid: ''
  },
  keyboard: {
    present: false,
    connected: false,
    sleeping: false,
    battery: 0,
    charging: false,
    vidPid: ''
  }
};

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function normalizeOrder(order) {
  const valid = ['headset', 'mouse', 'keyboard'];
  if (!Array.isArray(order)) return [...valid];
  const seen = order.filter((k) => valid.includes(k));
  valid.forEach((k) => { if (!seen.includes(k)) seen.push(k); });
  return seen;
}

function loadSettings() {
  try {
    const raw = fs.readFileSync(getSettingsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    settings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      deviceOrder: normalizeOrder(parsed.deviceOrder),
      widgets: { ...DEFAULT_SETTINGS.widgets, ...(parsed.widgets || {}) }
    };
  } catch {
    settings = {
      ...DEFAULT_SETTINGS,
      deviceOrder: [...DEFAULT_SETTINGS.deviceOrder],
      widgets: { ...DEFAULT_SETTINGS.widgets }
    };
  }
  try {
    const login = app.getLoginItemSettings({ args: ['--hidden'] });
    settings.autoStart = !!login.openAtLogin;
  } catch {}
}

function saveSettings() {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch (err) {
    console.error('[Settings] Failed to save:', err);
  }
}

function applyAutoStart(enabled) {
  settings.autoStart = !!enabled;
  try {
    app.setLoginItemSettings({
      openAtLogin: settings.autoStart,
      args: ['--hidden']
    });
  } catch (err) {
    console.error('[AutoStart] Error:', err);
  }
  saveSettings();
}

function applyBackdropMaterial(material) {
  const valid = ['mica', 'acrylic', 'tabbed'];
  const mat = valid.includes(material) ? material : 'mica';
  settings.backdropMaterial = mat;
  for (const win of [mainWindow, popupWindow]) {
    if (win && !win.isDestroyed()) {
      try {
        win.setBackgroundMaterial(mat);
      } catch (err) {
        console.error('[Material] setBackgroundMaterial error:', err);
      }
    }
  }
  saveSettings();
}

function formatBatteryState(state, connected) {
  if (!connected) return 'Desconectado';
  switch (state) {
    case 3: return 'Carregando';
    case 4: return 'Carga completa';
    case 26: return 'Em espera';
    default: return 'Em uso';
  }
}

function showMainWindow() {
  if (popupWindow && !popupWindow.isDestroyed() && popupWindow.isVisible()) {
    popupWindow.hide();
  }
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (!mainWindow.isVisible()) {
    mainWindow.center();
    mainWindow.show();
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }
  mainWindow.focus();
}

function showPopupNearTray() {
  if (!popupWindow || popupWindow.isDestroyed()) return;

  // Toggle if already visible or just dismissed by blur on the same click
  if (popupWindow.isVisible()) {
    popupWindow.hide();
    return;
  }
  if (Date.now() - lastPopupHideAt < 180) {
    return;
  }

  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const work = display.workArea;
  const { width, height } = popupWindow.getBounds();

  // Anchor near cursor horizontally, sitting cleanly above the taskbar
  let x = Math.round(cursor.x - width / 2);
  let y = Math.round(work.y + work.height - height - 10);

  // Clamp inside workArea
  x = Math.max(work.x + 10, Math.min(work.x + work.width - width - 10, x));
  y = Math.max(work.y + 10, Math.min(work.y + work.height - height - 10, y));

  popupWindow.setPosition(x, y, false);
  popupWindow.webContents.send('status:update', deviceState);
  popupWindow.webContents.send('settings:update', settings);
  popupWindow.show();
  popupWindow.focus();
}

function broadcastSettings() {
  for (const win of [mainWindow, popupWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('settings:update', settings);
    }
  }
  updateTray();
}

function broadcastStatus() {
  for (const win of [mainWindow, popupWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('status:update', deviceState);
    }
  }
  updateTray();
}

function formatPeripheralTooltip(p) {
  if (!p || !p.present) return 'Offline';
  if (!p.connected) return 'Em espera';
  const suffix = p.charging ? ' (Carregando)' : (p.sleeping ? ' (Em espera)' : '');
  return `${p.battery}%${suffix}`;
}

function updateTray() {
  if (!tray) return;

  let iconData = {
    connected: deviceState.connected,
    battery: deviceState.battery,
    batteryState: deviceState.batteryState
  };

  if (settings.trayDevice === 'mouse' && deviceState.mouse) {
    iconData = {
      connected: !!deviceState.mouse.connected,
      battery: deviceState.mouse.battery || 0,
      batteryState: deviceState.mouse.charging ? 3 : (deviceState.mouse.sleeping ? 26 : 2)
    };
  } else if (settings.trayDevice === 'keyboard' && deviceState.keyboard) {
    iconData = {
      connected: !!deviceState.keyboard.connected,
      battery: deviceState.keyboard.battery || 0,
      batteryState: deviceState.keyboard.charging ? 3 : (deviceState.keyboard.sleeping ? 26 : 2)
    };
  }

  const icon = createBatteryTrayIcon(iconData);
  tray.setImage(icon);

  const batText = deviceState.connected && deviceState.batteryState !== 26
    ? `${deviceState.battery}% (${formatBatteryState(deviceState.batteryState, true)})`
    : formatBatteryState(deviceState.batteryState, deviceState.connected);

  const mouseText = formatPeripheralTooltip(deviceState.mouse);
  const kbText = formatPeripheralTooltip(deviceState.keyboard);
  tray.setToolTip(`RMZ-hub\nHeadset: ${batText}\nMouse: ${mouseText}\nTeclado: ${kbText}\n(Botão direito: painel rápido | Clique: abrir app)`);
}

function checkLowBatteryNotifications() {
  if (!settings.lowBatteryNotify || !Notification.isSupported()) return;

  if (
    deviceState.connected &&
    deviceState.batteryState === 2 &&
    deviceState.battery > 0 &&
    deviceState.battery <= 20
  ) {
    if (!lowBatteryNotified) {
      lowBatteryNotified = true;
      new Notification({
        title: 'MCHOSE V9 Pro — Bateria Baixa',
        body: `Seu headset está com ${deviceState.battery}% de bateria. Conecte o cabo USB-C para carregar.`
      }).show();
    }
  } else if (deviceState.battery > 25 || deviceState.batteryState === 3) {
    lowBatteryNotified = false;
  }

  const m = deviceState.mouse;
  if (m && m.connected && !m.sleeping && !m.charging && m.battery > 0 && m.battery <= 20) {
    if (!mouseLowNotified) {
      mouseLowNotified = true;
      new Notification({
        title: 'Lamzu Atlantis — Bateria Baixa',
        body: `Seu mouse está com ${m.battery}% de bateria.`
      }).show();
    }
  } else if (m && (m.battery > 25 || m.charging)) {
    mouseLowNotified = false;
  }

  const k = deviceState.keyboard;
  if (k && k.connected && !k.sleeping && !k.charging && k.battery > 0 && k.battery <= 20) {
    if (!keyboardLowNotified) {
      keyboardLowNotified = true;
      new Notification({
        title: 'Epomaker TH80 Pro — Bateria Baixa',
        body: `Seu teclado está com ${k.battery}% de bateria.`
      }).show();
    }
  } else if (k && (k.battery > 25 || k.charging)) {
    keyboardLowNotified = false;
  }
}

async function pollDeviceStatus(force = false) {
  if (!bridge) return deviceState;
  const res = await bridge.send('status', force ? { force: true } : {});
  if (res && res.ok) {
    deviceState = {
      ...deviceState,
      ...res,
      mouse: res.mouse ? { ...deviceState.mouse, ...res.mouse } : deviceState.mouse,
      keyboard: res.keyboard ? { ...deviceState.keyboard, ...res.keyboard } : deviceState.keyboard
    };

    checkLowBatteryNotifications();
    broadcastStatus();
  }
  return deviceState;
}

function createMainWindow(startHidden) {
  mainWindow = new BrowserWindow({
    width: 540,
    height: 688,
    center: true,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    frame: false,
    show: false,
    transparent: false,
    backgroundColor: '#00000000',
    backgroundMaterial: settings.backdropMaterial || 'mica',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false // Keep WebAudio Sidetone active when hidden in tray
    }
  });

  mainWindow.webContents.session.setPermissionRequestHandler((_wc, permission, callback) => {
    if (permission === 'media' || permission === 'audioCapture') {
      return callback(true);
    }
    callback(false);
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.center();
    if (!startHidden) {
      mainWindow.show();
    }
  });

  mainWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function createPopupWindow() {
  popupWindow = new BrowserWindow({
    width: 300,
    height: 336,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    frame: false,
    show: false,
    transparent: false,
    backgroundColor: '#00000000',
    backgroundMaterial: settings.backdropMaterial || 'acrylic',
    icon: path.join(__dirname, '..', 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  popupWindow.loadFile(path.join(__dirname, 'popup.html'));

  popupWindow.on('blur', () => {
    if (popupWindow && !popupWindow.isDestroyed() && popupWindow.isVisible()) {
      lastPopupHideAt = Date.now();
      popupWindow.hide();
    }
  });

  popupWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      popupWindow.hide();
    }
  });
}

function createTray() {
  const initialIcon = createBatteryTrayIcon({
    connected: false,
    battery: 0,
    batteryState: 0
  });
  tray = new Tray(initialIcon);

  // Right-click opens compact Mica/Acrylic Toast Flyout Popup
  tray.on('right-click', () => {
    pollDeviceStatus();
    showPopupNearTray();
  });

  // Left-click / Double-click opens full centered desktop app
  tray.on('click', () => showMainWindow());
  tray.on('double-click', () => showMainWindow());

  updateTray();
}

function registerIpc() {
  ipcMain.handle('device:status', async (_e, force) => pollDeviceStatus(!!force));
  ipcMain.handle('device:diag', async () => bridge.send('diag', {}, 5000));

  ipcMain.handle('device:meter', async () => {
    const res = await bridge.send('meter');
    if (res && res.ok) {
      deviceState.speakerFound = res.speakerFound;
      deviceState.speakerVolume = res.speakerVolume;
      deviceState.speakerMuted = res.speakerMuted;
      deviceState.micFound = res.micFound;
      deviceState.micVolume = res.micVolume;
      deviceState.micMuted = res.micMuted;
      deviceState.micPeak = res.micPeak;
    }
    return res;
  });

  ipcMain.handle('device:setEq', async (_e, mode) => {
    const res = await bridge.send('setEq', { mode });
    if (res && res.ok) {
      deviceState.eqMode = res.eqMode;
      broadcastStatus();
    }
    return res;
  });

  ipcMain.handle('audio:setSpeakerVolume', async (_e, value) => {
    const res = await bridge.send('setSpeakerVolume', { value });
    if (res && res.ok) {
      deviceState.speakerVolume = value;
      broadcastStatus();
    }
    return res;
  });

  ipcMain.handle('audio:setSpeakerMute', async (_e, muted) => {
    const res = await bridge.send('setSpeakerMute', { muted });
    if (res && res.ok) {
      deviceState.speakerMuted = muted;
      broadcastStatus();
    }
    return res;
  });

  ipcMain.handle('audio:setMicVolume', async (_e, value) => {
    const res = await bridge.send('setMicVolume', { value });
    if (res && res.ok) {
      deviceState.micVolume = value;
      broadcastStatus();
    }
    return res;
  });

  ipcMain.handle('audio:setMicMute', async (_e, muted) => {
    const res = await bridge.send('setMicMute', { muted });
    if (res && res.ok) {
      deviceState.micMuted = muted;
      broadcastStatus();
    }
    return res;
  });

  ipcMain.handle('settings:get', () => settings);

  ipcMain.handle('settings:update', (_e, partial) => {
    if (typeof partial.autoStart === 'boolean') {
      applyAutoStart(partial.autoStart);
    }
    if (typeof partial.backdropMaterial === 'string') {
      applyBackdropMaterial(partial.backdropMaterial);
    }
    const nextWidgets = partial.widgets
      ? { ...settings.widgets, ...partial.widgets }
      : settings.widgets;
    const nextOrder = partial.deviceOrder
      ? normalizeOrder(partial.deviceOrder)
      : settings.deviceOrder;

    settings = {
      ...settings,
      ...partial,
      widgets: nextWidgets,
      deviceOrder: nextOrder
    };
    saveSettings();
    broadcastSettings();
    return settings;
  });

  ipcMain.handle('update:getState', () => (updater ? updater.getState() : { status: 'idle', currentVersion: app.getVersion() }));
  ipcMain.handle('update:check', async () => (updater ? updater.checkForUpdates({ silent: false }) : null));
  ipcMain.handle('update:install', async () => (updater ? updater.downloadAndInstall() : null));

  ipcMain.on('window:hide', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
  });

  ipcMain.on('window:openMain', () => {
    showMainWindow();
  });

  ipcMain.on('popup:hide', () => {
    if (popupWindow && !popupWindow.isDestroyed()) popupWindow.hide();
  });

  ipcMain.on('app:quit', () => {
    isQuitting = true;
    app.quit();
  });
}

function broadcastUpdateState(st) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update:state', st);
  }
}

// Single-instance lock
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.renan.rmz-hub');
    loadSettings();

    bridge = new BridgeClient(app);
    bridge.start();

    updater = new GitHubUpdater({
      currentVersion: app.getVersion(),
      onStateChange: (st) => {
        broadcastUpdateState(st);
        if (st.status === 'available' && Notification.isSupported()) {
          new Notification({
            title: 'RMZ-hub — Atualização disponível',
            body: `Versão v${st.latestVersion} pronta para instalar. Abra o RMZ-hub para atualizar.`
          }).show();
        }
      },
      onBeforeInstall: () => {
        isQuitting = true;
        if (pollTimer) clearInterval(pollTimer);
        if (updateTimer) clearInterval(updateTimer);
        if (bridge) bridge.dispose();
        setTimeout(() => app.quit(), 400);
      }
    });

    const startHidden = process.argv.includes('--hidden');
    registerIpc();
    createMainWindow(startHidden);
    createPopupWindow();
    createTray();

    await pollDeviceStatus();
    pollTimer = setInterval(() => {
      pollDeviceStatus();
    }, 5000);

    // Check for updates 8s after launch and every 4 hours
    setTimeout(() => {
      if (updater) updater.checkForUpdates({ silent: true });
    }, 8000);
    updateTimer = setInterval(() => {
      if (updater) updater.checkForUpdates({ silent: true });
    }, 4 * 60 * 60 * 1000);
  });

  app.on('before-quit', () => {
    isQuitting = true;
    if (pollTimer) clearInterval(pollTimer);
    if (updateTimer) clearInterval(updateTimer);
    if (bridge) bridge.dispose();
  });

  app.on('window-all-closed', (e) => {
    e.preventDefault();
  });
}

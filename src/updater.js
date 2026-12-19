const https = require('https');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { shell } = require('electron');

const REPO_OWNER = 'renanvfranco';
const REPO_NAME = 'mchose-v9-pro-hub';
const RELEASES_API = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/latest`;

function parseSemver(v) {
  const clean = String(v || '').trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(remote, current) {
  const r = parseSemver(remote);
  const c = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (r[i] > c[i]) return true;
    if (r[i] < c[i]) return false;
  }
  return false;
}

function httpGetJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          'User-Agent': 'RMZ-hub-Updater',
          Accept: 'application/vnd.github+json'
        },
        timeout: timeoutMs
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return httpGetJson(res.headers.location, timeoutMs).then(resolve, reject);
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          if (res.statusCode === 404) {
            return resolve(null);
          }
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new Error(`HTTP ${res.statusCode}`));
          }
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Timeout'));
    });
    req.on('error', reject);
  });
}

function downloadFile(url, destPath, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Muitos redirecionamentos'));

    const req = https.get(
      url,
      {
        headers: { 'User-Agent': 'RMZ-hub-Updater' },
        timeout: 30000
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return downloadFile(res.headers.location, destPath, onProgress, redirects + 1).then(resolve, reject);
        }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          return reject(new Error(`Falha no download (HTTP ${res.statusCode})`));
        }

        const total = parseInt(res.headers['content-length'] || '0', 10);
        let received = 0;
        const out = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          received += chunk.length;
          if (total > 0 && typeof onProgress === 'function') {
            onProgress(Math.min(100, Math.round((received / total) * 100)));
          }
        });

        res.pipe(out);
        out.on('finish', () => {
          out.close(() => resolve(destPath));
        });
        out.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );

    req.on('timeout', () => req.destroy(new Error('Tempo esgotado no download')));
    req.on('error', reject);
  });
}

class GitHubUpdater {
  constructor({ currentVersion, onStateChange, onBeforeInstall }) {
    this.currentVersion = currentVersion;
    this.onStateChange = onStateChange || (() => {});
    this.onBeforeInstall = onBeforeInstall || (() => {});
    this.state = {
      status: 'idle', // idle | checking | up-to-date | available | downloading | error
      currentVersion,
      latestVersion: '',
      releaseUrl: RELEASES_PAGE,
      assetUrl: '',
      assetName: '',
      progress: 0,
      message: ''
    };
    this.busy = false;
  }

  emit(partial) {
    this.state = { ...this.state, ...partial };
    this.onStateChange(this.state);
    return this.state;
  }

  getState() {
    return this.state;
  }

  async checkForUpdates({ silent = false } = {}) {
    if (this.busy) return this.state;
    this.busy = true;
    if (!silent) this.emit({ status: 'checking', message: 'Verificando...', progress: 0 });

    try {
      const release = await httpGetJson(RELEASES_API);
      if (!release || !release.tag_name) {
        return this.emit({
          status: 'up-to-date',
          latestVersion: this.currentVersion,
          message: `v${this.currentVersion} (sem releases publicadas)`
        });
      }

      const latest = String(release.tag_name).replace(/^v/i, '');
      const assets = Array.isArray(release.assets) ? release.assets : [];
      const exeAsset =
        assets.find((a) => /rmz-hub.*\.exe$/i.test(a.name)) ||
        assets.find((a) => /\.exe$/i.test(a.name));

      if (isNewerVersion(latest, this.currentVersion)) {
        return this.emit({
          status: 'available',
          latestVersion: latest,
          releaseUrl: release.html_url || RELEASES_PAGE,
          assetUrl: exeAsset ? exeAsset.browser_download_url : '',
          assetName: exeAsset ? exeAsset.name : '',
          progress: 0,
          message: `Nova versão v${latest} disponível`
        });
      }

      return this.emit({
        status: 'up-to-date',
        latestVersion: latest,
        releaseUrl: release.html_url || RELEASES_PAGE,
        assetUrl: '',
        assetName: '',
        progress: 0,
        message: `Atualizado (v${this.currentVersion})`
      });
    } catch (err) {
      if (!silent) {
        return this.emit({
          status: 'error',
          message: `Erro ao verificar: ${err.message}`
        });
      }
      return this.state;
    } finally {
      this.busy = false;
    }
  }

  async downloadAndInstall() {
    if (this.busy) return this.state;

    // Fallback to browser if release has no .exe asset yet
    if (!this.state.assetUrl) {
      shell.openExternal(this.state.releaseUrl || RELEASES_PAGE);
      return this.state;
    }

    this.busy = true;
    const fileName = this.state.assetName || `RMZ-hub-Setup-${this.state.latestVersion}.exe`;
    const destPath = path.join(os.tmpdir(), fileName);

    this.emit({ status: 'downloading', progress: 0, message: 'Baixando atualização...' });

    try {
      await downloadFile(this.state.assetUrl, destPath, (pct) => {
        this.emit({ status: 'downloading', progress: pct, message: `Baixando... ${pct}%` });
      });

      this.emit({ status: 'downloaded', progress: 100, message: 'Abrindo instalador...' });
      this.onBeforeInstall();

      const child = spawn(destPath, [], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      });
      child.unref();

      return this.state;
    } catch (err) {
      return this.emit({
        status: 'error',
        message: `Falha ao baixar: ${err.message}`
      });
    } finally {
      this.busy = false;
    }
  }
}

module.exports = { GitHubUpdater, RELEASES_PAGE };

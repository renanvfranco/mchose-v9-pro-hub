const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

class BridgeClient {
  constructor(app) {
    this.app = app;
    this.proc = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = '';
    this.disposed = false;
  }

  getExePath() {
    if (this.app.isPackaged) {
      return path.join(process.resourcesPath, 'bridge', 'MchoseBridge.exe');
    }
    return path.join(__dirname, '..', 'bridge', 'MchoseBridge.exe');
  }

  start() {
    if (this.proc || this.disposed) return;
    const exePath = this.getExePath();
    if (!fs.existsSync(exePath)) {
      console.error('[Bridge] Executable not found:', exePath);
      return;
    }

    this.proc = spawn(exePath, [], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => {
      this.buffer += chunk;
      let idx;
      while ((idx = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, idx).trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          const entry = this.pending.get(msg.id);
          if (entry) {
            clearTimeout(entry.timer);
            this.pending.delete(msg.id);
            entry.resolve(msg);
          }
        } catch (err) {
          console.error('[Bridge] JSON parse error:', err, line);
        }
      }
    });

    this.proc.stderr.on('data', (d) => {
      console.error('[Bridge stderr]', d.toString());
    });

    this.proc.on('exit', () => {
      this.proc = null;
      for (const [, entry] of this.pending) {
        clearTimeout(entry.timer);
        entry.reject(new Error('Bridge process exited'));
      }
      this.pending.clear();
      if (!this.disposed) {
        setTimeout(() => this.start(), 1500);
      }
    });
  }

  send(cmd, payload = {}, timeoutMs = 3000) {
    if (!this.proc) this.start();
    if (!this.proc || !this.proc.stdin.writable) {
      return Promise.resolve({ ok: false, error: 'Bridge unavailable' });
    }

    const id = this.nextId++;
    const req = JSON.stringify({ id, cmd, ...payload }) + '\n';

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: 'Timeout' });
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      try {
        this.proc.stdin.write(req);
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve({ ok: false, error: err.message });
      }
    });
  }

  dispose() {
    this.disposed = true;
    if (this.proc) {
      try {
        this.proc.stdin.write(JSON.stringify({ id: 0, cmd: 'quit' }) + '\n');
      } catch {}
      setTimeout(() => {
        if (this.proc) {
          try { this.proc.kill(); } catch {}
        }
      }, 300);
    }
  }
}

module.exports = { BridgeClient };

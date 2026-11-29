#!/usr/bin/env node
/**
 * Verificación remota VPS Contabo (NH panel worker).
 * Uso: VPS_HOST=75.119.130.152 VPS_PASS=… node scripts/vps-nh-panel-check.mjs
 *      o VPS_SSH_KEY=~/.ssh/id_ed25519
 * No imprime secretos.
 */
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { Client } from 'ssh2';

const host = process.env.VPS_HOST || '75.119.130.152';
const user = process.env.VPS_USER || 'root';
const password = process.env.VPS_PASS || '';
const keyPath = (process.env.VPS_SSH_KEY || '').replace(/^~/, homedir());

const cmds = [
  ["TZ", "TZ=Europe/Madrid date '+%F %H:%M:%S %Z'"],
  ['WORKER', 'test -f /opt/captador/workers/nh-panel-dispatch.mjs && wc -l /opt/captador/workers/nh-panel-dispatch.mjs || echo MISSING'],
  ['ENV_FLAGS', "grep -E '^(NH_PANEL_DISPATCH_DRY_RUN|NH_PANEL_DISPATCH_ENABLED|NH_WORKER_INTERNAL_TOKEN)=' /opt/captador/.env 2>/dev/null | sed 's/=.*/=***/' || echo no_env"],
  ['CRON', 'cat /etc/cron.d/nh-panel-dispatch 2>/dev/null | head -5 || echo no_cron'],
  ['DOCKER', "docker ps --format '{{.Names}}\t{{.Status}}' 2>/dev/null | head -8"],
  ['LOG', 'tail -8 /var/log/nh-panel-dispatch.log 2>/dev/null || echo no_log'],
];

function run(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', (d) => {
        out += d;
      });
      stream.stderr.on('data', (d) => {
        out += d;
      });
      stream.on('close', () => resolve(out.trim()));
    });
  });
}

function connect() {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    conn
      .on('ready', () => resolve(conn))
      .on('error', reject);
    const opts = { host, port: 22, username: user, readyTimeout: 20000 };
    if (keyPath && existsSync(keyPath)) {
      opts.privateKey = readFileSync(keyPath);
    } else if (password) {
      opts.password = password;
    } else {
      reject(new Error('Falta VPS_PASS o VPS_SSH_KEY'));
      return;
    }
    conn.connect(opts);
  });
}

async function main() {
  const conn = await connect();
  try {
    for (const [label, cmd] of cmds) {
      const out = await run(conn, cmd);
      console.log(`\n=== ${label} ===\n${out.slice(0, 2000)}`);
    }
  } finally {
    conn.end();
  }
}

main().catch((e) => {
  console.error(e.message || e);
  process.exit(1);
});
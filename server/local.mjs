// Starts the server on this computer, for tests. Settings such as QUIET_MS can be changed for a run.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export async function startServer(port, vars = {}) {
  const extra = Object.entries({ LOCAL: '1', ...vars }).flatMap(([k, v]) => ['--var', `${k}:${v}`]);
  const child = spawn(
    process.execPath,
    ['node_modules/wrangler/bin/wrangler.js', 'dev', '--config', '../wrangler.jsonc', '--port', port, '--inspector-port', '0', '--ip', '127.0.0.1', '--persist-to', `.wrangler/test-${port}`, ...extra],
    { cwd: fileURLToPath(new URL('.', import.meta.url)), env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let said = '';
  for (const out of [child.stdout, child.stderr]) out.on('data', (text) => (said = (said + text).slice(-4000)));
  for (let i = 0; i < 150; i++) {
    if (await fetch(`http://127.0.0.1:${port}`).then((r) => r.ok, () => false)) return { url: `ws://127.0.0.1:${port}`, stop: () => child.kill() };
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error(`The game server did not start. Run "npm ci" in server/ first.\n${said}`);
}

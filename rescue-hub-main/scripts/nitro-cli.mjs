import { spawn } from 'node:child_process';
import path from 'node:path';

const action = process.argv[2] ?? 'preview';
const isWindows = process.platform === 'win32';
const nodeDir = path.dirname(process.execPath);
const localBinDir = path.resolve(process.cwd(), 'node_modules', '.bin');
const binaryName = isWindows ? 'nitro.cmd' : 'nitro';
const binaryPath = path.join(localBinDir, binaryName);

const env = {
  ...process.env,
  PATH: [localBinDir, process.env.PATH, nodeDir, 'C:\\Program Files\\nodejs'].filter(Boolean).join(path.delimiter),
};

const args =
  action === 'deploy'
    ? ['deploy', '--preset', 'cloudflare-module']
    : ['preview', '--host', '0.0.0.0', '--port', '4173'];

const child = spawn(binaryPath, args, {
  stdio: 'inherit',
  env,
  shell: isWindows,
  windowsHide: true,
});

child.on('error', (error) => {
  console.error('Nitro launch failed:', error);
  process.exit(1);
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

import console from 'node:console';
import process from 'node:process';
import { spawn, spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const npmBin = isWindows ? 'npm.cmd' : 'npm';

// Ensure @bloodbank/shared exports are built before starting server and client.
const sharedBuild = spawnSync(npmBin, ['run', 'build', '--workspace=@bloodbank/shared'], {
  stdio: 'inherit',
  shell: isWindows,
});

if (sharedBuild.status !== 0) {
  process.exit(sharedBuild.status ?? 1);
}

const serverProc = spawn(npmBin, ['run', 'dev', '--workspace=@bloodbank/server'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  shell: isWindows,
});

const clientProc = spawn(npmBin, ['run', 'dev', '--workspace=@bloodbank/client'], {
  stdio: ['ignore', 'inherit', 'inherit'],
  shell: isWindows,
});

const children = [serverProc, clientProc];
let shuttingDown = false;

function stopAll(exitCode = 0) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed && child.exitCode === null) {
      if (isWindows && child.pid) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        child.kill('SIGTERM');
      }
    }
  }
  process.exit(exitCode);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

for (const child of children) {
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`Dev process exited with code ${code ?? 0}; stopping remaining processes.`);
      stopAll(code ?? 0);
    }
  });
}

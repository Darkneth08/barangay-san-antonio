const { spawn } = require('child_process');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const nodeCommand = process.execPath;
const clearExpoCache = process.argv.includes('--clear');

const children = [];
let shuttingDown = false;

function runProcess(label, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    stdio: 'inherit',
    env: process.env,
  });

  child.on('error', (error) => {
    console.error(`[${label}] failed to start: ${error.message}`);
    shutdown(1);
  });

  child.on('exit', (code, signal) => {
    if (shuttingDown) {
      return;
    }

    if (code !== 0) {
      console.error(`[${label}] exited with code ${code}${signal ? ` (${signal})` : ''}`);
      shutdown(typeof code === 'number' ? code : 1);
      return;
    }

    console.log(`[${label}] exited successfully.`);
    shutdown(0);
  });

  children.push(child);
  return child;
}

function stopChild(child) {
  if (!child || child.killed) {
    return;
  }

  try {
    child.kill('SIGINT');
  } catch (error) {
    try {
      child.kill();
    } catch (_) {
      // Ignore follow-up kill failures during shutdown.
    }
  }
}

function shutdown(exitCode) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  for (const child of children) {
    stopChild(child);
  }

  setTimeout(() => process.exit(exitCode), 150);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

console.log('Starting website server and mobile app from the project root.');
console.log(`Project root: ${projectRoot}`);

runProcess('web', nodeCommand, ['server.js'], projectRoot);

const expoArgs = ['scripts/startExpo.js'];
if (clearExpoCache) {
  expoArgs.push('--clear');
}

runProcess('mobile', nodeCommand, expoArgs, projectRoot);

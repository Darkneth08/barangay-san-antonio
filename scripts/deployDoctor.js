const { existsSync } = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const mobileRoot = path.join(projectRoot, 'mobile-app');
const isWin = process.platform === 'win32';

function runCommand(command, args) {
  const finalArgs = Array.isArray(args) ? args : ['--version'];

  if (isWin && command !== process.execPath) {
    return spawnSync('cmd.exe', ['/d', '/s', '/c', command, ...finalArgs], {
      stdio: 'pipe',
      encoding: 'utf8',
    });
  }

  return spawnSync(command, finalArgs, {
    stdio: 'pipe',
    encoding: 'utf8',
  });
}

function checkCommand(command, args) {
  const result = runCommand(command, args);

  if (result.error || result.status !== 0) {
    return {
      ok: false,
      output: (result.error && result.error.message) || result.stderr || result.stdout || '',
    };
  }

  return {
    ok: true,
    output: (result.stdout || '').trim(),
  };
}

function printStatus(label, ok, detail) {
  const statusLabel = ok ? '[OK]' : '[MISSING]';
  console.log(statusLabel + ' ' + label);
  if (detail) {
    console.log('      ' + detail);
  }
}

console.log('Deployment readiness check');
console.log('Project: ' + projectRoot);
console.log('');

const nodeCheck = { ok: true, output: process.version };
const npmCheck = process.env.npm_execpath ? { ok: true, output: 'available through npm runner' } : checkCommand('npm', ['--version']);
const dockerCheck = checkCommand('docker', ['--version']);
const easCheck = checkCommand('npx', ['eas-cli', '--version']);

printStatus('Node.js', nodeCheck.ok, nodeCheck.output);
printStatus('npm', npmCheck.ok, npmCheck.output);
printStatus(
  'Docker Desktop / docker CLI',
  dockerCheck.ok,
  dockerCheck.ok ? dockerCheck.output : 'Install Docker Desktop or use Render instead of local Docker.'
);
printStatus(
  'Expo EAS CLI',
  easCheck.ok,
  easCheck.ok ? easCheck.output : 'EAS installs on demand when you run login/build commands.'
);
printStatus(
  'Web env file',
  existsSync(path.join(projectRoot, '.env')),
  existsSync(path.join(projectRoot, '.env')) ? '.env found' : 'Create .env from .env.example before production deploy.'
);
printStatus(
  'Mobile env file',
  existsSync(path.join(mobileRoot, '.env')),
  existsSync(path.join(mobileRoot, '.env')) ? 'mobile-app/.env found' : 'Create mobile-app/.env from mobile-app/.env.example for store builds.'
);

console.log('');
console.log('Important notes');
console.log('- Docker errors like "docker is not recognized" mean Docker Desktop is not installed locally.');
console.log('- Expo / EAS login uses your Expo account, not the app superadmin account.');
console.log('- Play Store publishing requires a Google Play Developer account.');
console.log('- App Store publishing requires an Apple Developer account.');
console.log('- Actual store deployment cannot be completed without your credentials and store metadata.');

console.log('');
console.log('Useful commands');
console.log('- Root deployment check: npm run deploy:doctor');
console.log('- Root Android build: npm run mobile:eas:build:android');
console.log('- Root iOS build: npm run mobile:eas:build:ios');
console.log('- Mobile folder login: npm run eas:login');
console.log('- Mobile folder Android build: npm run mobile:eas:build:android');
console.log('- Mobile folder iOS build: npm run mobile:eas:build:ios');


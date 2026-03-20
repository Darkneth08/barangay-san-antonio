const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const mobileRoot = path.join(projectRoot, 'mobile-app');
const expoCliPath = path.join(mobileRoot, 'node_modules', 'expo', 'bin', 'cli');
const clearExpoCache = process.argv.includes('--clear');

if (!fs.existsSync(expoCliPath)) {
  console.error('Expo CLI was not found in mobile-app/node_modules.');
  console.error('Run "npm run mobile:install" from the project root first.');
  process.exit(1);
}

process.chdir(mobileRoot);
process.env.EXPO_NO_DOCTOR = process.env.EXPO_NO_DOCTOR || '1';

const args = [expoCliPath, 'start'];
if (clearExpoCache) {
  args.push('--clear');
}

require('child_process').spawn(process.execPath, args, {
  cwd: mobileRoot,
  stdio: 'inherit',
  env: process.env
}).on('exit', (code) => {
  process.exit(typeof code === 'number' ? code : 0);
}).on('error', (error) => {
  console.error(`Expo launcher failed: ${error.message}`);
  process.exit(1);
});

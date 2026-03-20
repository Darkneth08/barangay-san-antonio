const { spawnSync } = require('child_process');

const mode = process.argv[2];

function fail(message, exitCode = 1) {
  console.error(message);
  process.exit(exitCode);
}

function checkDockerInstalled() {
  const result = spawnSync('docker', ['--version'], {
    stdio: 'pipe',
    encoding: 'utf8',
  });

  if (result.error || result.status !== 0) {
    fail(
      [
        'Docker is not installed or is not available in PATH.',
        '',
        'Fix one of these:',
        '1. Install Docker Desktop, then run this command again.',
        '2. Skip local Docker and deploy the web app with Render using render.yaml.',
        '',
        'If you want the hosted path, read DEPLOYMENT.md and use the Render section.',
      ].join('\n')
    );
  }
}

function runDocker(args) {
  const result = spawnSync('docker', args, {
    stdio: 'inherit',
    encoding: 'utf8',
  });

  if (result.error) {
    fail(`Docker failed: ${result.error.message}`);
  }

  process.exit(result.status || 0);
}

checkDockerInstalled();

if (mode === 'build') {
  runDocker(['build', '-t', 'barangay-san-antonio-web', '.']);
}

if (mode === 'run') {
  runDocker(['run', '--rm', '-p', '3000:3000', '--env-file', '.env', 'barangay-san-antonio-web']);
}

fail('Usage: node scripts/runDocker.js <build|run>');

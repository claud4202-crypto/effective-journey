#!/usr/bin/env node
/**
 * Build an Aurora .apk via the Capacitor-generated Gradle project.
 *
 *   npm run build:apk             → assembleDebug
 *   npm run build:apk -- --release → assembleRelease (unsigned)
 *
 * The script ensures the web bundle and Android project both exist before
 * invoking Gradle. Output is copied next to the script for easy attachment.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const androidDir = path.join(root, 'android');
const release = process.argv.includes('--release');

function run(cmd, args, opts = {}) {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, ...opts });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} exited with code ${res.status}`);
  }
}

if (!fs.existsSync(androidDir)) {
  console.log('Android project missing — running init…');
  run('node', [path.join('scripts', 'init.cjs')]);
}

// Always sync the latest web bundle before building.
run('npx', ['--yes', 'cap', 'sync', 'android']);

const gradleTask = release ? ':app:assembleRelease' : ':app:assembleDebug';
run('./gradlew', [gradleTask, '--no-daemon'], { cwd: androidDir });

const apkDir = release
  ? path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'release')
  : path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug');
const apkName = release ? 'app-release-unsigned.apk' : 'app-debug.apk';
const src = path.join(apkDir, apkName);
if (!fs.existsSync(src)) {
  console.error(`APK not found at ${src}`);
  process.exit(1);
}

const outDir = path.join(root, 'release');
fs.mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 10);
const dst = path.join(
  outDir,
  release ? `Aurora-${stamp}-release-unsigned.apk` : `Aurora-${stamp}-debug.apk`,
);
fs.copyFileSync(src, dst);
console.log(`\nAPK copied to ${dst}`);

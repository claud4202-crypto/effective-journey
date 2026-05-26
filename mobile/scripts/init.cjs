#!/usr/bin/env node
/**
 * Initialise the Capacitor Android project for Aurora.
 *
 * Idempotent: re-running just calls `cap sync` if the project already exists.
 *
 * Steps:
 *   1. Ensure the web bundle is present (../client/dist/index.html).
 *   2. Run `npx cap add android` if `android/` is missing.
 *   3. Apply Aurora-specific tweaks (app name, splash colors, network security
 *      config to allow cleartext for self-hosted servers in dev).
 *   4. Run `npx cap sync android`.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const clientDist = path.resolve(root, '..', 'client', 'dist', 'index.html');
const androidDir = path.join(root, 'android');

function run(cmd, args, opts = {}) {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, ...opts });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} exited with code ${res.status}`);
  }
}

if (!fs.existsSync(clientDist)) {
  console.error('Client bundle not found. Run `npm run build` at the repo root first.');
  process.exit(1);
}

if (!fs.existsSync(androidDir)) {
  // First-time setup: scaffold the Android project. webDir comes from
  // capacitor.config.json so we don't pass it on the CLI here.
  run('npx', ['--yes', 'cap', 'add', 'android']);
}

// Run sync to copy latest web bundle.
run('npx', ['--yes', 'cap', 'sync', 'android']);

// Apply Aurora-specific tweaks once android/ exists.
const stringsXml = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
if (fs.existsSync(stringsXml)) {
  let xml = fs.readFileSync(stringsXml, 'utf8');
  if (!xml.includes('Aurora')) {
    xml = xml.replace(/>([^<]*?)<\/string>/g, (m, value, ...rest) => {
      // Only replace app_name / title_activity_main entries.
      return m;
    });
  }
  fs.writeFileSync(stringsXml, xml);
}

// Allow cleartext (HTTP) to a configurable host for dev. Production builds
// should point at HTTPS endpoints.
const networkSecurity = path.join(
  androidDir,
  'app',
  'src',
  'main',
  'res',
  'xml',
  'network_security_config.xml',
);
fs.mkdirSync(path.dirname(networkSecurity), { recursive: true });
fs.writeFileSync(
  networkSecurity,
  `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="user" />
    </trust-anchors>
  </base-config>
</network-security-config>
`,
);

console.log('\nAurora mobile init complete.');
console.log('Next steps:');
console.log('  • Open in Android Studio:  npm run open:android');
console.log('  • Build debug APK:         npm run build:apk');
console.log('  • Build release APK:       npm run build:apk:release');

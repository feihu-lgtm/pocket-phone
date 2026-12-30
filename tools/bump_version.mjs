// One-command version sync across manifest.json, package.json, and src/config.js.
// Usage: npm run version:bump -- 1.2.105
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const nextVersion = process.argv[2]?.trim();
if (!nextVersion || !/^\d+\.\d+\.\d+$/.test(nextVersion)) {
    console.error('Usage: node tools/bump_version.mjs <major.minor.patch>');
    process.exit(1);
}

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

for (const filename of ['manifest.json', 'package.json']) {
    const full = join(root, filename);
    const data = JSON.parse(readFileSync(full, 'utf8'));
    data.version = nextVersion;
    writeFileSync(full, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

const configPath = join(root, 'src', 'config.js');
const configSource = readFileSync(configPath, 'utf8');
const updated = configSource.replace(/export const VERSION = '[^']+';/, `export const VERSION = '${nextVersion}';`);
if (updated === configSource && !configSource.includes(`export const VERSION = '${nextVersion}';`)) {
    console.error('Failed to locate VERSION constant in src/config.js');
    process.exit(1);
}
writeFileSync(configPath, updated, 'utf8');
console.log(`Synced version to ${nextVersion} in manifest.json, package.json, and src/config.js.`);

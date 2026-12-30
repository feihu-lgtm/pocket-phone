// One-command SillyTavern extension static hygiene check.
// Verifies manifest.json contract, version lockstep, and clean ES module imports.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const errors = [];
const warnings = [];

const manifestPath = join(root, 'manifest.json');
const pkgPath = join(root, 'package.json');
const configPath = join(root, 'src', 'config.js');

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const configSource = readFileSync(configPath, 'utf8');
const configVersion = /export const VERSION = '([^']+)'/.exec(configSource)?.[1] ?? null;

const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
for (const field of ['display_name', 'js', 'author', 'version']) {
    if (typeof manifest[field] !== 'string' || !manifest[field].trim()) {
        errors.push(`manifest.${field} must be a non-empty string`);
    }
}
if (typeof manifest.version === 'string' && !SEMVER.test(manifest.version)) {
    errors.push(`manifest.version is not valid semver: ${manifest.version}`);
}
if (manifest.version !== pkg.version || manifest.version !== configVersion) {
    errors.push(`version mismatch: manifest=${manifest.version}, package=${pkg.version}, config=${configVersion}`);
}
if ('requires' in manifest || 'optional' in manifest) {
    warnings.push('manifest contains deprecated Extras fields (requires/optional)');
}

if (typeof manifest.js === 'string') {
    if (/[?#]/.test(manifest.js) || !['.js', '.mjs'].includes(extname(manifest.js).toLowerCase())) {
        errors.push(`manifest.js must be a clean relative .js/.mjs path without query strings: ${manifest.js}`);
    } else {
        const entry = resolve(root, manifest.js);
        if (!entry.startsWith(root + sep) || !existsSync(entry) || !statSync(entry).isFile()) {
            errors.push(`manifest.js does not point to an existing file inside extension root: ${manifest.js}`);
        }
    }
}

const moduleFiles = [
    'index.js',
    ...readdirSync(join(root, 'src')).filter(n => n.endsWith('.js')).map(n => 'src/' + n),
];
const importRx = /(?:from|import)\s*\(?['"](\.[^'"?#]+)(\?[^'"]*)?['"]/g;
for (const file of moduleFiles) {
    const source = readFileSync(join(root, file), 'utf8');
    const base = dirname(file);
    for (const match of source.matchAll(importRx)) {
        const relPath = match[1];
        const query = match[2] || '';
        if (!relPath.endsWith('.js')) continue;
        if (query) errors.push(`${file} uses a manual query string in static import: ${relPath}${query}`);
        const target = normalize(join(base, relPath));
        if (!existsSync(join(root, target))) errors.push(`${file} imports missing module: ${relPath}`);
    }
}

const report = {
    ok: errors.length === 0,
    version: manifest.version,
    checkedModules: moduleFiles.length,
    warnings,
    errors,
};
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);

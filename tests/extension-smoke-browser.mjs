// Real Chromium SillyTavern extension smoke QA.
// Loads the actual manifest.json entrypoint under single-user and multi-user ST paths,
// verifies jQuery + APP_READY boot, host module resolution, enable/disable cleanup,
// chat/group event hygiene, and Shadow DOM UI rendering with zero console/page/404 errors.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const { chromium } = createRequire(
    process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
        ? process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES + '/'
        : import.meta.url,
)('playwright');

const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));

function hostHtml(extBasePath) {
    return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body>
<div id="extensions_settings2"></div>
<script>
window.jQuery = fn => {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => fn(), { once: true });
    else queueMicrotask(() => fn());
};
const handlers = {};
const eventNames = [
    'APP_READY', 'CHAT_CHANGED', 'CHAT_LOADED', 'CHAT_RENAMED',
    'MESSAGE_SENT', 'MESSAGE_RECEIVED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED',
    'MESSAGE_DELETED', 'MESSAGE_SWIPED', 'MESSAGE_SWIPE_DELETED',
    'GENERATION_STARTED', 'GENERATION_AFTER_COMMANDS', 'GENERATION_ENDED', 'GENERATION_STOPPED',
    'GENERATE_AFTER_DATA', 'CHAT_COMPLETION_PROMPT_READY', 'CHAT_COMPLETION_SETTINGS_READY',
    'GROUP_MEMBER_DRAFTED', 'GROUP_WRAPPER_FINISHED',
    'OAI_PRESET_CHANGED_BEFORE', 'OAI_PRESET_CHANGED_AFTER',
];
const ctx = {
    chatId: 'smoke-chat-1',
    name1: 'Sam',
    name2: 'Alex',
    characterId: 0,
    characters: [{ name: 'Alex', avatar: 'alex.png' }],
    mainApi: 'openai',
    onlineStatus: 'connected',
    extensionSettings: {},
    chat: [{ name: 'Alex', is_user: false, mes: '<!-- SDC-start | date=2026-04-10 | weekday=周五 | time=09:30 -->你好，今天天气不错。' }],
    chatMetadata: {},
    extensionPrompts: {},
    saveSettingsDebounced() { window.__settingsSaves = (window.__settingsSaves || 0) + 1; },
    async saveMetadata() { window.__metadataSaves = (window.__metadataSaves || 0) + 1; },
    setExtensionPrompt(key, value) { ctx.extensionPrompts[key] = value; },
    getRequestHeaders() { return { 'Content-Type': 'application/json' }; },
    event_types: Object.fromEntries(eventNames.map(n => [n, n])),
    eventSource: {
        on(type, fn) { (handlers[type] ||= []).push(fn); },
        once(type, fn) {
            const wrapped = (...args) => { this.removeListener(type, wrapped); return fn(...args); };
            this.on(type, wrapped);
        },
        removeListener(type, fn) { handlers[type] = (handlers[type] || []).filter(f => f !== fn); },
        async emit(type, ...args) { for (const fn of [...(handlers[type] || [])]) await fn(...args); },
    },
};
window.SillyTavern = { getContext: () => ctx };
window.__listenerCounts = () => Object.fromEntries(Object.entries(handlers).map(([k, v]) => [k, v.length]).filter(([, n]) => n > 0));
window.__totalListeners = () => Object.values(handlers).reduce((s, list) => s + list.length, 0);
window.__fireAppReady = () => ctx.eventSource.emit('APP_READY');
</script>
<script type="module" src="${extBasePath}/${manifest.js}"></script>
</body>
</html>`;
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
};

const missing404s = [];
const server = createServer(async (req, res) => {
    try {
        const pathname = new URL(req.url, 'http://localhost').pathname;
        if (pathname === '/favicon.ico') {
            res.writeHead(204).end();
            return;
        }
        if (pathname === '/single-user') {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(hostHtml('/scripts/extensions/third-party/pocket-phone'));
            return;
        }
        if (pathname === '/multi-user') {
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(hostHtml('/scripts/extensions/third-party/alice/pocket-phone'));
            return;
        }
        if (pathname === '/script.js') {
            res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
            res.end('export function isGenerating() { return false; }');
            return;
        }
        if (pathname === '/scripts/openai.js') {
            res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
            res.end('export const promptManager = { messages: { collection: [] } };');
            return;
        }
        const stripped = pathname
            .replace(/^\/scripts\/extensions\/third-party\/alice\/pocket-phone\//, '')
            .replace(/^\/scripts\/extensions\/third-party\/pocket-phone\//, '');
        const filePath = resolve(root, stripped);
        if (!filePath.startsWith(root + sep)) {
            res.writeHead(403).end();
            return;
        }
        const body = await readFile(filePath);
        res.setHeader('Content-Type', MIME[extname(filePath)] || 'application/octet-stream');
        res.end(body);
    } catch {
        missing404s.push(req.url);
        res.writeHead(404).end();
    }
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
});

const pageErrors = [];
const consoleErrors = [];
const externalRequests = [];

try {
    for (const route of ['/single-user', '/multi-user']) {
        const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
        page.on('pageerror', e => pageErrors.push(`${route}: ${e.message}`));
        page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(`${route}: ${msg.text()}`); });
        page.on('request', req => {
            if (!req.url().startsWith(origin) && !req.url().startsWith('data:')) externalRequests.push(req.url());
        });

        await page.goto(origin + route);
        await page.waitForFunction(() => window.__listenerCounts().APP_READY === 1);
        await page.evaluate(() => window.__fireAppReady());
        await page.locator('#personal-pocket-phone-extension-settings').waitFor();
        await page.locator('.pp-launcher').waitFor();

        // APP_READY must be single-shot (cleaned up after firing).
        const afterReady = await page.evaluate(() => window.__listenerCounts());
        assert.equal(afterReady.APP_READY, undefined, `${route}: APP_READY listener should auto-remove after boot`);
        assert.equal(await page.locator('#personal-pocket-phone-extension-settings').count(), 1, `${route}: single settings drawer`);

        // Open phone and verify core apps + clock render cleanly.
        await page.locator('.pp-launcher').click();
        await page.locator('.pp-phone').waitFor({ state: 'visible' });
        assert.equal(await page.locator('.pp-big-time').innerText(), '09:30', `${route}: SDC clock rendered`);

        for (const app of ['calendar', 'weather', 'assets', 'settings']) {
            await page.locator(`[data-app="${app}"]`).click();
            await page.locator('[data-action="home"]').click();
        }

        // Toggle master enable switch OFF -> verify bridges release all hooks & drawer stays unique.
        const listenersEnabled = await page.evaluate(() => window.__totalListeners());
        assert.ok(listenersEnabled > 10, `${route}: expected active host listeners while enabled`);
        await page.locator('#personal-pocket-phone-extension-settings [data-pp-enabled]').uncheck();
        const listenersDisabled = await page.evaluate(() => window.__totalListeners());
        assert.ok(listenersDisabled < listenersEnabled, `${route}: disabling extension must detach story/memory hooks`);
        assert.equal(await page.locator('#personal-pocket-phone-extension-settings').count(), 1, `${route}: drawer not duplicated on disable`);

        // Re-enable -> hooks restore without doubling.
        await page.locator('#personal-pocket-phone-extension-settings [data-pp-enabled]').check();
        const listenersReenabled = await page.evaluate(() => window.__totalListeners());
        assert.equal(listenersReenabled, listenersEnabled, `${route}: re-enabling must restore exact listener count without leaks`);
        assert.equal(await page.locator('#personal-pocket-phone-extension-settings').count(), 1, `${route}: drawer not duplicated on re-enable`);

        // Simulate CHAT_LOADED & GROUP_MEMBER_DRAFTED -> prompts cleared cleanly.
        await page.evaluate(async () => {
            const c = window.SillyTavern.getContext();
            c.extensionPrompts.durian_phone_daily = 'stale';
            await c.eventSource.emit('CHAT_LOADED');
            await c.eventSource.emit('GROUP_MEMBER_DRAFTED');
        });
        const clearedPrompt = await page.evaluate(() => window.SillyTavern.getContext().extensionPrompts.durian_phone_daily);
        assert.equal(clearedPrompt, '', `${route}: CHAT_LOADED/GROUP_MEMBER_DRAFTED should clear stale prompts`);

        await page.close();
    }

    assert.deepEqual(missing404s, [], 'no 404 requests across single-user and multi-user ST paths');
    assert.deepEqual(pageErrors, [], 'zero uncaught page errors');
    assert.deepEqual(consoleErrors, [], 'zero console errors');
    assert.deepEqual(externalRequests, [], 'zero unexpected external requests');
    console.log('PASS extension-smoke-browser: single-user & multi-user ST boot, jQuery+APP_READY single-shot, host module resolution, enable/disable zero-leak, CHAT_LOADED/GROUP_MEMBER_DRAFTED cleanup, Shadow DOM UI.');
} finally {
    await browser.close();
    server.close();
}

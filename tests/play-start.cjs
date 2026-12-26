// 実験場のURLをローカルで再現し、通信をすべてブラウザー内で受け止める。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFile } = require('node:fs/promises');
const { resolve } = require('node:path');
const { chromium, webkit } = require('playwright');
const root = resolve(__dirname, '..');
const site = 'https://chameleonjp.com/100m_hashigo/';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' 実験場からの起動、開始数、オフライン復帰', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ locale: 'en', viewport: { width: 320, height: 568 } });
    page.setDefaultTimeout(6000);
    let online = true, imports = 0;
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/chameleonjp_lab/play-start.js') {
        imports++;
        if (!online) return route.abort();
        return route.fulfill({contentType:'text/javascript', body:
          'export function recordPlayStart(slug, info) { window.calls.push({slug,...info}); return true; }'});
      }
      if (!url.pathname.startsWith('/100m_hashigo/')) return route.abort();
      const file = url.pathname.slice('/100m_hashigo/'.length) || 'index.html';
      if (file !== 'js/main.js') return route.fulfill({ path: resolve(root, file) });
      const source = await readFile(resolve(root, file), 'utf8');
      const body = source.replace("ren = renderer($('view'));", "ren = {capabilities:{isWebGL2:false}};")
        .replace('if (!fail && !Home.failed) init().catch', `Home.ready(); $('poster').remove();
          window.endGame = () => { state = 'over'; $('hud').hidden = true; $('over').hidden = false; };
          if (false) init().catch`);
      return route.fulfill({body,contentType:'text/javascript'});
    });
    await page.addInitScript(() => { window.calls = []; });
    const calls = () => page.evaluate(() => window.calls);
    await page.goto(site.replace('chameleonjp.com', 'example.test'));
    await page.click('#start');
    assert.equal(imports, 0);
    await page.goto(site + '?lang=pt-BR');
    assert.equal(await page.inputValue('#locale'), 'pt');
    assert.equal(await page.getAttribute('#lab', 'href'), 'https://chameleonjp.com/chameleonjp_lab/?lang=pt-BR');
    assert.deepEqual(await calls(), []);
    await page.click('#start');
    await page.evaluate(() => document.getElementById('start').click());
    await page.click('#bpause');
    await page.click('#bpause');
    await page.click('#bpause');
    await page.click('#quit');
    assert.equal((await calls()).length, 1);
    await page.click('#start');
    await page.evaluate(() => window.endGame());
    await page.click('#again');
    await page.evaluate(() => dispatchEvent(new Event('online')));
    const rows = await calls();
    assert.equal(rows.length, 3);
    assert.equal(new Set(rows.map(r => r.id)).size, 3);
    for (const row of rows) {
      assert.equal(row.slug, '100m_hashigo');
      assert.match(row.id, /^[0-9a-f-]{36}$/);
      assert.ok(Number.isSafeInteger(row.startedAt));
      assert.deepEqual(Object.keys(row).sort(), ['id', 'slug', 'startedAt']);
    }
    online = false;
    await page.goto(site + '?lang=ja');
    await page.click('#start');
    const receipt = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('ladder50.play.')));
    const pending = await receipt();
    assert.equal(pending.length, 1);
    online = true;
    await page.reload();
    await page.waitForFunction(() => window.calls.length === 1);
    assert.equal('ladder50.play.' + (await calls())[0].id, pending[0]);
    assert.deepEqual(await receipt(), []);
    assert.deepEqual(errors, []);
  });
}

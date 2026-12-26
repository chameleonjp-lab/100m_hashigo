// 3Dの準備が終わる前のホーム、言語切替と読み込みエラーを検査する。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium, webkit } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' ホームと翻訳', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ locale: 'zh-TW', isMobile: true, hasTouch: true, viewport: { width: 375, height: 667 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let offline = false;
    await page.route('**/*.js', route => {
      const url = route.request().url();
      if (/\/(messages|home|share)\.js$/.test(url)) return route.continue();
      if (offline && url.endsWith('/js/main.js')) return route.abort();
      return route.fulfill({ contentType: 'text/javascript', body: '' });
    });
    await page.goto(base);
    assert.equal(await page.inputValue('#locale'), 'zh-Hant');
    assert.ok(await page.isVisible('#loading'));
    assert.ok(!await page.isVisible('#start'));
    assert.ok(await page.evaluate(() => document.querySelector('#poster img').naturalWidth > 0));
    assert.ok(!await page.locator('#bskin').count());
    const languages = await page.evaluate(() => Object.keys(messages));
    assert.equal(languages.length, 16);
    const values = await page.evaluate(() => {
      const bar = document.querySelector('#progress');
      const values = [bar.value];
      for (const n of [55, 72, 68, 95]) {
        Home.progress('scene', n);
        values.push(bar.value);
      }
      return values;
    });
    assert.deepEqual(values, [30,55,72,72,95]);

    for (const lang of languages) {
      await page.selectOption('#locale', lang);
      const status = await page.evaluate(() => {
        const $ = id => document.getElementById(id);
        const dict = messages[Home.locale];
        return {
          lang: document.documentElement.lang,
          missing: Object.keys(messages.ja).filter(k => !dict[k]),
          translated: document.title === dict.title && $('settingsTitle').textContent === dict.settings &&
            $('phase').textContent === dict.scene && $('quit').textContent === dict.back,
          percent: $('progress').value
        };
      });
      assert.deepEqual(status, { lang, missing: [], translated: true, percent: 95 });
    }
    await page.evaluate(() => Home.ready());
    assert.ok(!await page.isVisible('#loading'));
    for (const [width, height] of [[320,480],[568,320],[768,1024],[1280,720]]) {
      await page.setViewportSize({ width, height });
      const bad = await page.evaluate(() => {
        const $ = id => document.getElementById(id);
        return Object.keys(messages).filter(code => {
          $('locale').value = code;
          $('locale').dispatchEvent(new Event('change'));
          const a = $('start').getBoundingClientRect(), b = $('settingsButton').getBoundingClientRect();
          return a.height < 44 || b.height < 44 || Math.abs(a.y - b.y) > 3 || b.right > innerWidth ||
            b.bottom > innerHeight || $('title').scrollWidth > innerWidth;
        });
      });
      assert.deepEqual(bad, [], width + '×' + height + ' ' + bad.join(','));
    }
    await page.selectOption('#locale', 'ja');
    offline = true;
    await page.reload();
    assert.equal(await page.inputValue('#locale'), 'ja');
    assert.ok(await page.isVisible('#retry'));
    assert.ok(!await page.isVisible('#start'));
    await page.selectOption('#locale', 'en');
    assert.equal(await page.textContent('#retry'), 'Retry');
    assert.deepEqual(errors, []);
  });
}

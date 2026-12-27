// 3D の切り替えを手動で成功・失敗させ、適用前後の表示と保存を検査する。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium, webkit } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' 画質の選択・決定・キャンセル', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ locale: 'ja', isMobile: true, hasTouch: true, viewport: { width: 360, height: 584 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*.js', route => /\/(messages|home|quality)\.js$/.test(route.request().url())
      ? route.continue() : route.fulfill({ contentType: 'text/javascript', body: '' }));
    async function init(touchy, hdr, saved = 'auto') {
      await page.goto(base);
      await page.evaluate(({ touchy, hdr, saved }) => {
        Object.defineProperty(navigator, 'hardwareConcurrency', { value: 8 });
        window.writes = [];
        window.builds = [];
        const mem = { get: () => saved, set: (key, value) => writes.push([key, value]) };
        window.quality = setupQuality(mem, hdr, touchy, lite => new Promise((resolve, reject) => {
          builds.push(lite);
          window.succeed = resolve;
          window.fail = reject;
        }));
        settings.append(prefs);
        settings.showModal();
      }, { touchy, hdr, saved });
      await page.click('#bqual');
    }
    const choose = value => page.check('input[value=' + value + ']');
    const status = () => page.evaluate(() => [quality.lite, qualityValue.textContent, qualityNow.textContent, writes, builds]);
    await init(true, true);
    const initial = await status();
    assert.equal(initial[0], true);
    assert.match(initial[1], /低画質.*自動/);
    assert.equal(initial[2], initial[1]);
    await choose('low');
    await choose('high');
    assert.deepEqual(await status(), initial);
    await page.click('#cancelQuality');
    assert.deepEqual(await status(), initial);
    await page.click('#bqual');
    assert.ok(await page.isChecked('input[value=auto]'));
    await choose('high');
    await page.keyboard.press('Escape');
    assert.ok(!await page.isVisible('#qualityDialog'));
    assert.ok(await page.isVisible('#settings'));
    await page.click('#bqual');
    assert.ok(await page.isChecked('input[value=auto]'));
    await choose('low');
    await page.click('#applyQuality');
    const low = [true, '低画質', '低画質', [['quality', 'low']], []];
    assert.deepEqual(await status(), low);
    await page.click('#bqual');
    await page.click('#applyQuality');
    assert.deepEqual(await status(), low);

    await page.click('#bqual');
    await choose('high');
    await page.click('#applyQuality');
    await page.keyboard.press('Escape');
    assert.ok(await page.isVisible('#qualityDialog'));
    assert.ok(await page.isDisabled('#applyQuality'));
    await page.evaluate(() => { applyQuality.click(); fail(new Error('offline')); });
    assert.deepEqual(await status(), [...low.slice(0, 4), [false]]);
    assert.ok(await page.isVisible('#qualityStatus'));
    assert.ok(await page.isEnabled('#applyQuality'));
    await page.click('#applyQuality');
    await page.evaluate(() => succeed());
    assert.deepEqual(await status(), [false, '高画質', '高画質', [['quality', 'low'], ['quality', 'high']], [false, false]]);
    assert.ok(!await page.isVisible('#qualityDialog'));

    await init(false, false, 'high');
    assert.ok(await page.isDisabled('input[value=high]'));
    assert.ok(await page.isVisible('#qualityLimit'));
    assert.ok(await page.isChecked('input[value=auto]'));
    assert.deepEqual(await status(), initial);
    await init(false, true, 'corrupt');
    assert.match(await page.textContent('#qualityNow'), /高画質.*自動/);
    await choose('low');
    await page.click('#applyQuality');
    await page.evaluate(() => succeed());
    assert.deepEqual(await status(), [...low.slice(0, 4), [true]]);
    await page.click('#bqual');
    for (const [width, height] of [[320,480],[568,320],[768,1024],[1280,720]]) {
      await page.setViewportSize({ width, height });
      const bad = await page.evaluate(() => Object.keys(messages).filter(lang => {
        locale.value = lang;
        locale.dispatchEvent(new Event('change'));
        const r = applyQuality.getBoundingClientRect();
        return qualityNow.textContent !== messages[lang].low || autoValue.textContent !== messages[lang].high ||
          qualityDialog.scrollWidth > qualityDialog.clientWidth || r.height < 44 || r.right > innerWidth || r.bottom > innerHeight;
      }));
      assert.deepEqual(bad, [], width + '×' + height + ' ' + bad.join(','));
    }
    assert.deepEqual(errors, []);
  });
}

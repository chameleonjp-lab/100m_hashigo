const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium, webkit } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' VR非対応、拒否、接続変更、全言語の設定と連打', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ locale:'ja', viewport:{width:1080,height:660} });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*.js', r => /\/(messages|home|vr)\.js$/.test(r.request().url())
      ? r.continue() : r.fulfill({contentType:'text/javascript',body:''}));
    await page.goto(base);
    assert.ok(await page.isHidden('#vrPlay'));
    await page.evaluate(() => {
      Home.ready();
      const sim = { renderer:{ xr:{}, shadowMap:{}, setAnimationLoop(){} }, state:'title', sound(){}, restore(){} };
      const mem = {get: (key, fallback) => window.savedFall ?? fallback};
      const api = value => Object.defineProperty(navigator,'xr',{value,configurable:true});
      api(undefined);
      setupVR(sim,mem);
      window.system = new EventTarget();
      window.calls = 0;
      system.isSessionSupported = async () => { throw new Error('blocked'); };
      system.requestSession = () => {
        calls++;
        return new Promise((resolve,reject) => { window.deny = reject; });
      };
      api(system);
      setupVR(sim,mem);
      window.change = support => {
        system.isSessionSupported = type => type === 'immersive-vr' ? support : false;
        system.dispatchEvent(new Event('devicechange'));
      };
    });
    assert.ok(await page.isHidden('#vrPlay'));
    await page.evaluate(() => {
      change(new Promise(resolve => {window.complete = resolve;}));
      change(false);
      complete(true);
    });
    assert.ok(await page.isHidden('#vrPlay'));
    await page.evaluate(() => change(true));
    for (const [saved, expected] of [[null,'full'], ['soft','soft'], ['skip','skip'], ['full','full'], ['invalid','full']]) {
      await page.evaluate(value => { window.savedFall = value; }, saved);
      await page.click('#vrPlay');
      assert.equal(await page.inputValue('#vrSettings :checked'), expected);
      await page.check('#vrSettings [value=soft]');
      await page.click('#vrCancel');
      await page.click('#vrPlay');
      assert.equal(await page.inputValue('#vrSettings :checked'), expected);
      await page.click('#vrCancel');
    }
    for (const [width,height] of [[320,480],[568,320],[1080,660]]) {
      await page.setViewportSize({width,height});
      const bad = await page.evaluate(() => {
        const $ = id => document.getElementById(id);
        return Object.keys(messages).filter(code => {
          $('locale').value = code;
          $('locale').dispatchEvent(new Event('change'));
          const button = $('vrPlay'), dialog = $('vrSettings');
          const clipped = $('title').scrollWidth > innerWidth || button.getBoundingClientRect().right > innerWidth + 1;
          button.click();
          const invalid = !dialog.open || dialog.scrollWidth > dialog.clientWidth ||
            button.textContent.trim() !== messages[code].vrPlay ||
            [...dialog.querySelectorAll('label')].some(l => !l.textContent.trim());
          dialog.close();
          return clipped || invalid;
        });
      });
      assert.deepEqual(bad, [], width + '×' + height);
    }
    await page.selectOption('#locale','ja');
    await page.click('#vrPlay');
    await page.evaluate(() => change(Promise.reject(new Error('unavailable'))));
    assert.ok(await page.isHidden('#vrSettings'));
    await page.evaluate(() => change(true));
    await page.click('#vrPlay');
    await page.evaluate(() => {
      const enter = document.getElementById('vrEnter');
      enter.click();
      enter.click();
      deny(new DOMException('denied','NotAllowedError'));
    });
    assert.equal(await page.evaluate(() => calls), 1);
    assert.ok(await page.isVisible('#vrStatus'));
    assert.ok(await page.isEnabled('#vrCancel'));
    await page.click('#vrCancel');
    assert.ok(await page.isEnabled('#start'));
    assert.deepEqual(errors, []);
  });
}

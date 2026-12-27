// 3D を使わず、一時停止の案内を全言語・両方の入力方式で検査する。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium, webkit } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' 一時停止中の再開案内', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    for (const touch of [true, false]) {
      const page = await browser.newPage({ locale: 'ja', hasTouch: touch, isMobile: touch });
      await page.route('**/*.js', route => /\/(messages|home)\.js$/.test(route.request().url())
        ? route.continue() : route.fulfill({ contentType: 'text/javascript', body: '' }));
      await page.goto(base);
      await page.evaluate(touch => {
        const $ = id => document.getElementById(id);
        $('title').hidden = true;
        $('hud').hidden = $('set').hidden = false;
        $('bflip').hidden = !touch;
        $('time').firstChild.data = '1088.8';
        $('time').classList.add('long');
      }, touch);
      assert.equal(await page.innerText('#resumeHint'), touch ? '画面をタップして再開' : 'クリックで再開');
      for (const [width, height] of [[320,480], [320,568], [375,561], [390,644], [568,320], [768,1024], [1280,720]]) {
        await page.setViewportSize({ width, height });
        const bad = await page.evaluate(touch => {
          const $ = id => document.getElementById(id);
          return Object.keys(messages).filter(lang => {
            $('locale').value = lang;
            $('locale').dispatchEvent(new Event('change'));
            const dict = messages[lang], hint = $('resumeHint'), title = $('pauseStatus').firstElementChild;
            $('bview').textContent = dict.view0;
            $('bsound').textContent = dict.soundOn;
            if ($('time').getBoundingClientRect().right > $('menu').getBoundingClientRect().left) return true;
            if (title.innerText !== dict.paused || hint.innerText !== (touch ? dict.resumeTouch : dict.resumePC)) return true;
            for (const falling of [true, false]) {
              $('hud').classList.toggle('fall', falling);
              const box = id => $(id).getBoundingClientRect();
              const text = box('pauseStatus'), line = box('resumeHint');
              if (text.left < 0 || text.right > innerWidth || text.top < box(falling ? 'fallbox' : 'wind').bottom ||
                line.top < title.getBoundingClientRect().bottom || line.bottom > box('set').top ||
                document.elementFromPoint(innerWidth / 2, line.top + line.height / 2) !== $('view')) return true;
            }
            return false;
          });
        }, touch);
        assert.deepEqual(bad, [], width + '×' + height + ' ' + bad.join(','));
      }
      await page.close();
    }
  });
}

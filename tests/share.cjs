// ローカルの静的サーバーに対して実行。共有先には送信しない。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium, webkit } = require('playwright');
const game = 'https://chameleonjp.com/100m_hashigo/';
const base = process.argv[2] || 'http://127.0.0.1:3100/';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' 記録の共有と画面サイズ', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ locale: 'ja-JP', hasTouch: true, isMobile: true, viewport: { width: 375, height: 650 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // 3Dの描画とは独立に、実際のHTML/CSSと共有処理をテストする。
    await page.route('**/*.js', r => ['home.js', 'messages.js', 'share.js'].some(name => r.request().url().endsWith('/js/' + name))
      ? r.continue() : r.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto(base);
    const meta = key => page.locator(`meta[property="${key}"],meta[name="${key}"]`).getAttribute('content');
    assert.equal(await meta('og:url'), game);
    assert.equal(await meta('twitter:image'), await meta('og:image'));
    assert.equal(await meta('twitter:card'), 'summary_large_image');
    await page.evaluate(() => {
      const drawText = CanvasRenderingContext2D.prototype.fillText;
      window.labels = [];
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        labels.push(text);
        drawText.call(this, text, ...args);
      };
      window.el = id => document.getElementById(id);
      el('title').hidden = true;
      el('over').hidden = false;
      el('ot').textContent = '自己最高を更新';
      el('ob').textContent = '前の最高 111.2m　5.6秒';
      window.score = (h, t) => {
        el('oh').classList.toggle('long', +h >= 1000);
        el('oh').querySelector('b').textContent = h;
        el('os').querySelector('b').textContent = t;
        ResultShare.prepare(() => {});
      };
      score('123.4', '11.7');
      Object.defineProperties(navigator, {
        share: { writable: true, value: async data => { window.shared = data; } },
        canShare: { writable: true, value: data => data.files[0] instanceof File }
      });
    });
    await page.click('#share');
    const text = await page.inputValue('#postText');
    assert.ok(await page.evaluate(() => labels.includes('#100mのはしご')));
    assert.ok(text.endsWith('123.4m、11.7秒！\n#100mのはしご\n' + game));
    assert.equal(new URL(await page.getAttribute('#intent', 'href')).searchParams.get('text'), text);
    assert.deepEqual(await page.evaluate(() => [shared.text, shared.files[0].type, shared.files[0].size > 1000]),
      [text, 'image/png', true]);

    for (const failure of ['AbortError', 'NotAllowedError', 'noShare', 'textOnly', 'throws']) {
      await page.evaluate(f => {
        navigator.share = f === 'noShare' ? undefined : async () => { throw new DOMException('test', f); };
        navigator.canShare = data => {
          if (f === 'throws') throw new Error();
          return f !== 'textOnly' || !!data.text;
        };
        if (f === 'textOnly') navigator.share = async () => { window.dropped = true; };
      }, failure);
      await page.click('#share');
      assert.equal(await page.isVisible('#sharing'), failure !== 'AbortError', failure);
      if (failure !== 'AbortError') await page.click('#closeShare');
    }
    assert.ok(!await page.evaluate(() => window.dropped));
    await page.click('#options');
    await page.waitForFunction(() => el('card').naturalWidth === 1200 && el('card').naturalHeight === 630);
    for (const [width, height] of [[568,320],[740,390],[375,650]]) {
      await page.setViewportSize({ width, height });
      const bottom = await page.evaluate(() => el("intent").getBoundingClientRect().bottom);
      assert.ok(bottom <= height, width + "×" + height + " 投稿ボタン位置 " + bottom);
    }
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.click('#copyText');
    assert.equal(await page.evaluate(() => el('postText').selectionEnd), text.length);
    await page.click('#closeShare');

    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = callback => { window.deferred = callback; };
      score('333.3', '111.1');
      const old = window.deferred;
      score('1000.1', '450.1');
      old(new Blob(['late']));
      if (!el('share').disabled || !el('card').hidden) throw Error('古い画像が残っている');
      window.deferred(null);
    });
    await page.click('#share');
    assert.ok(!await page.isVisible('#save'));
    assert.match(await page.inputValue('#postText'), /1000\.1m/);
    await page.click('#closeShare');

    for (const [width, height] of [[320,480],[360,640],[390,844],[568,320],[640,360],[720,360],
      [844,390],[768,1024],[1024,768],[1024,1024],[1280,720],[1920,1080]]) {
      await page.setViewportSize({ width, height });
      const clipped = await page.evaluate(() => ['oh','os','ob','again','share','back','options'].filter(id => {
        const e = el(id), r = e.getBoundingClientRect();
        return r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < 0 || e.scrollWidth > e.clientWidth + 1;
      }));
      assert.deepEqual(clipped, [], width + '×' + height);
    }
    assert.deepEqual(errors, []);
  });
}

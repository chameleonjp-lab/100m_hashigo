// 結果の3D描画、共有画像の生成、落下スキップと再挑戦を組み合わせて検査する。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

test('Chromium 結果ごとに一度だけ鳴り、再挑戦・ホームで停止する', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: 'ja', isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = fn => {
      if (fn.name !== 'frame') return raf(fn);
      window.stepFrame = () => fn(performance.now());
    };
  });
  await page.goto(base);
  await page.waitForFunction(() => window.__game || !document.getElementById('err').hidden);
  for (let i = 0; i < 6 && await page.isDisabled('#start'); i++) await page.evaluate(() => stepFrame());
  await page.tap('#start');
  await page.evaluate(() => {
    window.cues = [];
    const play = __game.snd.fanfare;
    __game.snd.fanfare = height => {
      cues.push(height);
      const stop = play(height);
      return () => { cues.push('stop'); stop(); };
    };
    const sim = __game.sim;
    sim.p.L = 999.999999;
    sim.tune();
    sim.startTopple('test', { x: 1, z: 0 });
    sim.release();
  });
  const cues = () => page.evaluate(() => window.cues);
  assert.deepEqual(await cues(), []);
  await page.touchscreen.tap(150, 300);
  await page.waitForFunction(() => __game.state === 'over' && document.getElementById('card').naturalWidth === 1200);
  await page.evaluate(() => { __game.finish(); stepFrame(); });
  assert.equal(await page.textContent('#oh b'), '1000.0');
  assert.deepEqual(await cues(), [1000]);
  await page.tap('#again');
  assert.deepEqual(await cues(), [1000, 'stop']);

  // 最高記録を下回った回も、その回の高さを使う。
  await page.evaluate(() => __game.finish());
  assert.deepEqual(await cues(), [1000, 'stop', 100]);
  await page.tap('#back');
  assert.deepEqual(await cues(), [1000, 'stop', 100, 'stop']);
  await page.tap('#settingsButton');
  await page.tap('#homeSound');
  await page.tap('#closeSettings');
  await page.tap('#start');
  await page.evaluate(() => __game.finish());
  assert.equal(await page.isVisible('#over'), true);
  assert.deepEqual(await cues(), [1000, 'stop', 100, 'stop']);
  assert.deepEqual(errors, []);
});

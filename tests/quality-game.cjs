// 実際のゲームで画質変更前後の進行と入力を比較する。WebGL 2 と高画質に対応した環境が必要。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

test('Chromium 画質変更とプレイの継続', async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ locale: 'ja', isMobile: true, hasTouch: true, viewport: { width: 360, height: 584 } });
  page.setDefaultTimeout(180000);
  let navigations = 0;
  const errors = [];
  page.on('framenavigated', () => navigations++);
  page.on('pageerror', e => errors.push(e.message));
  // 遅いソフトウェア描画でも同じタイミングで一時停止できるよう、ゲームだけをコマ送りにする。
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = fn => {
      if (fn.name !== 'frame') return raf(fn);
      window.stepFrame = () => fn(performance.now());
    };
  });
  await page.goto(base);
  await page.waitForFunction(() => window.__game || !document.getElementById('err').hidden);
  assert.ok(await page.evaluate(() => !!window.__game));
  const step = () => page.evaluate(() => stepFrame());
  for (let i = 0; i < 5 && await page.isDisabled('#start'); i++) await step();
  assert.ok(await page.isEnabled('#start'));
  assert.ok(!await page.evaluate(() => !!__game.world.gfx));

  await page.click('#settingsButton');
  await page.click('#bqual');
  await page.evaluate(() => { window.initialRenderer = __game.ren; });
  await page.check('input[value=high]');
  await page.check('input[value=low]');
  assert.equal(await page.evaluate(() => localStorage.getItem('ladder50.quality')), null);
  await page.click('#applyQuality');
  assert.ok(await page.evaluate(() => initialRenderer === __game.ren));
  await page.click('#closeSettings');
  await page.click('#start');
  await step();
  await page.click('#bpause');
  assert.equal(await page.innerText('#resumeHint'), '画面をタップして再開');
  await page.evaluate(() => {
    window.round = __game.sim;
    window.score = [round.p.L, round.t];
  });
  // ボタン操作・ドラッグ・画質ダイアログの外側へのタップでは再開しない。
  const paused = async () => assert.equal(await page.evaluate(() => __game.state), 'pause');
  await page.tap('#bshake');
  await paused();
  await page.mouse.move(50, 100);
  await page.mouse.down();
  await page.mouse.move(150, 100);
  await page.mouse.move(50, 100);
  await page.mouse.up();
  await paused();
  await page.tap('#bqual');
  await page.touchscreen.tap(25, 80);
  await paused();
  await page.keyboard.press('Escape');
  await paused();
  await page.mouse.click(50, 100);
  assert.equal(await page.evaluate(() => __game.state), 'play');
  await page.tap('#bpause');
  await paused();

  for (const value of ['high', 'auto']) {
    await page.click('#bqual');
    await page.check('input[value=' + value + ']');
    await page.click('#applyQuality');
    await page.waitForFunction(() => !document.getElementById('applyQuality').disabled);
    assert.ok(!await page.isVisible('#qualityDialog'), await page.textContent('#qualityStatus'));
    await step();
    await step();
    assert.ok(await page.evaluate(() => __game.sim === round && __game.state === 'pause' &&
      round.p.L === score[0] && round.t === score[1] && __game.ren.domElement === document.getElementById('view')));
    assert.equal(await page.evaluate(() => !!__game.world.gfx), value === 'high');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ladder50.quality'))), value);
  }

  // 画質変更でキャンバスが入れ替わった後も、背景タップで同じプレイに戻れる。
  const hint = await page.locator('#resumeHint').boundingBox();
  await page.touchscreen.tap(hint.x + hint.width / 2, hint.y + hint.height / 2);
  assert.ok(!await page.isVisible('#pauseStatus'));
  assert.ok(await page.evaluate(() => __game.state === 'play' && __game.sim === round &&
    round.p.L === score[0] && round.t === score[1] && document.getElementById('set').hidden));
  const session = await page.context().newCDPSession(page);
  for (const [type, x] of [['touchStart', 120], ['touchMove', 200]]) {
    await session.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 350 }] });
  }
  await step();
  assert.ok(await page.evaluate(() => round.input.x !== 0 && round.t > score[1]));
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.evaluate(() => __game.finish());
  await page.waitForFunction(() => !document.getElementById('share').disabled && document.getElementById('card').naturalWidth === 1200);
  assert.equal(navigations, 1);
  assert.deepEqual(errors, []);
});

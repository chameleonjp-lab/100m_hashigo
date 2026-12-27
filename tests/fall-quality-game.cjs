// 実際のWebGL描画で落下中の処理を数える。ローカルのゲームだけを使う。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium, devices } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

for (const quality of ['low', 'high']) {
  test('Chromium スマホでの長い落下と着地前の復帰 ' + quality, async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ ...devices['Pixel 5'], locale:'ja', viewport:{ width:320, height:568 }, deviceScaleFactor:1 });
    page.setDefaultTimeout(240000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(value => {
      localStorage.setItem('ladder50.quality', JSON.stringify(value));
      const raf = window.requestAnimationFrame;
      window.requestAnimationFrame = fn => {
        if (fn.name !== 'frame') return raf(fn);
        window.frameAt = fn;
      };
    }, quality);
    await page.goto(base);
    await page.waitForFunction(() => window.__game || !document.getElementById('err').hidden);
    const info = await page.evaluate(() => {
      const $ = id => document.getElementById(id);
      let now = performance.now();
      for (let i = 0; i < 6 && $('start').disabled; i++) frameAt(now += 16);
      $('start').click();
      frameAt(now += 16);
      const {sim, ren} = __game;
      sim.p.L = 800;
      sim.tune();
      frameAt(now += 16); // カメラにも落下開始時の800mを反映する。
      sim.startTopple('test', {x:1,z:0});
      frameAt(now += 16);
      sim.release();
      let passes = 0;
      const render = ren.render.bind(ren);
      ren.render = (...args) => { passes++; return render(...args); };
      function frame(ms) {
        passes = 0;
        frameAt(now += ms);
        return passes;
      }
      const initial = frame(100);
      const startDistance = Number($('fh').textContent);
      for (let i = 0; i < 9; i++) frame(100);
      const light = frame(16);
      const highDistance = Number($('fh').textContent);
      $('bpause').click();
      const paused = frame(100);
      $('bpause').click();
      for (let i = 0; i < 500 && sim.phase === 'drop' && sim.body.y > 190; i++) sim.advance(.1);
      const restored = frame(16);
      return {
        initial, light, paused, restored, startDistance, highDistance, lowDistance:Number($('fh').textContent),
        phase:sim.phase, sameRenderer:ren === __game.ren, high:!!__game.world.gfx,
        quality:JSON.parse(localStorage.getItem('ladder50.quality'))
      };
    });
    t.diagnostic(JSON.stringify(info));
    assert.equal(info.high, quality === 'high');
    assert.equal(info.quality, quality);
    assert.equal(info.phase, 'drop');
    assert.ok(info.startDistance > 600 && info.highDistance > 600 && info.lowDistance > 0 && info.lowDistance <= 200);
    assert.ok(info.light < info.initial);
    assert.equal(info.light, info.paused);
    assert.equal(info.initial, info.restored);
    assert.ok(info.sameRenderer);
    assert.deepEqual(errors, []);
  });
}

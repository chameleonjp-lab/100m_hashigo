// スピーカーやサーバーを使わず、各ブラウザのWeb Audioで実際の波形を検査する。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { resolve } = require('node:path');
const { chromium, webkit } = require('playwright');

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' 100mごとの選曲、音量、余韻、キャンセル', async t => {
    const browser = await engine.launch({ executablePath: process.env[engine.name().toUpperCase() + '_EXECUTABLE_PATH'] });
    t.after(() => browser.close());
    const page = await browser.newPage();
    for (const file of ['band', 'fanfare', 'sound']) {
      await page.addScriptTag({ path: resolve(__dirname, '../js/audio/' + file + '.js') });
    }
    for (let rank = 1; rank <= 10; rank++) {
      const levels = await page.evaluate(h => [h - .1, h, h + 99.9].map(Fanfare.level), rank * 100);
      assert.deepEqual(levels, [rank - 1, rank, rank]);
    }
    assert.equal(await page.evaluate(() => Fanfare.level(2000)), 10);

    const render = (height, cancel = false) => page.evaluate(async ({height, cancel}) => {
      const rate = 44100, ac = new OfflineAudioContext(2, rate * 6, rate);
      const mix = ac.createDynamicsCompressor();
      mix.threshold.value = -14;
      mix.ratio.value = 6;
      mix.attack.value = .003;
      mix.release.value = .18;
      mix.connect(ac.destination);
      const sound = Snd.build(ac, mix);
      const stop = sound.fanfare(height);
      if (cancel) stop();
      const audio = await ac.startRendering();
      let last = 0, peak = 0;
      for (let ch = 0; ch < 2; ch++) {
        const data = audio.getChannelData(ch);
        for (let k = 0; k < data.length; k++) {
          peak = Math.max(peak, Math.abs(data[k]));
          if (Math.abs(data[k]) > .001) last = Math.max(last, k);
        }
      }
      return { seconds: last / rate, peak };
    }, {height, cancel});
    let previous = 0;
    for (let h = 100; h <= 1000; h += 100) {
      const {seconds, peak} = await render(h);
      assert.ok(peak > .1 && peak < 1, h + 'm peak ' + peak);
      assert.ok(seconds > previous + .1 && seconds < 5.6, h + 'm duration ' + seconds);
      previous = seconds;
    }
    assert.equal((await render(1000, true)).peak, 0);
  });
}

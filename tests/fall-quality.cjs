const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const monitor = vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/quality.js'), 'utf8') + '\nmonitorPhoneFall');
const iphone = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148 Twitter' };

test('スマホの600m以上だけで有効。タッチPCやタブレットには適用しない', () => {
  for (const device of [iphone, { userAgentData:{mobile:true} }, { userAgent:'Android 14 Mobile Safari' }]) {
    assert.equal(monitor(device, 599.99), null);
    assert.equal(typeof monitor(device, 600), 'function');
    assert.equal(typeof monitor(device, 599.9999999996874), 'function');
  }
  for (const userAgent of ['Windows NT 10.0; Win64; x64', 'Macintosh', 'iPad Mobile', 'Android 14 Tablet']) {
    assert.equal(monitor({userAgent, maxTouchPoints:5}, 1200), null);
  }
});

test('通常速度、省電力30fps、25fps、単発の遅延では切り替えない', () => {
  for (const fps of [25, 30, 60, 120]) {
    const update = monitor(iphone, 1050);
    for (let i = 0; i < 4 * fps; i++) {
      assert.equal(update(540, fps >= 30 && i === 3 ? .1 : 1 / fps), false);
    }
  }
});

test('継続して遅ければ軽量化。停止中は計測を進めず残り200mで復帰', () => {
  const update = monitor(iphone, 600);
  for (let i = 0; i < 14; i++) assert.equal(update(500, .05), false);
  for (let i = 0; i < 90; i++) assert.equal(update(500, 0), false);
  for (let i = 0; i < 4; i++) update(470, .05);
  assert.equal(update(450, 0), true);
  for (let i = 0; i < 120; i++) assert.equal(update(200.1, 1 / 60), true);
  assert.equal(update(200, .05), false);
  for (let i = 0; i < 30; i++) assert.equal(update(202, .1), false);
  assert.equal(update(0, .1), false);
  assert.equal(monitor(iphone, 760)(730, .05), false);
});

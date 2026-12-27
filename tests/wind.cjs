// 描画・通信を使わず、ゲーム本編の物理計算を検査する。
const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../js/core/physics.js');

function windAt(height) {
  const sim = new LadderSim('custom', {}, 5000);
  sim.p.L = height;
  sim.t = (height - 100) / sim.p.grow;
  sim.rand = () => .5; // 振幅のばらつきを中央値にそろえる
  sim.nextGust = 0;
  sim.windStep(0);
  return { mean: sim.mean, gust: sim.gusts[0].a };
}

test('序盤の助走と100mごとの風の強まり。境目は手前20mで滑らかにつなぐ', () => {
  assert.ok(windAt(120).gust < windAt(180).gust);
  for (let height = 200; height <= 1300; height += 100) {
    const before = windAt(height - 20), middle = windAt(height - 10), after = windAt(height);
    for (const key of ['mean', 'gust']) {
      assert.ok(before[key] < middle[key] && middle[key] < after[key]);
      assert.ok(Math.abs(middle[key] - (before[key] + after[key]) / 2) < 1e-9);
    }
    assert.deepEqual(windAt(height + 80), after);
  }
});

test('突風と乱流が重なっても400mで風速が急増しない', () => {
  const sim = new LadderSim('custom', {}, 1);
  sim.p.L = 400;
  sim.t = 150;
  sim.rand = () => .999999;
  sim.windStep(0);
  const { t0, d, a } = sim.gusts[0];
  sim.t = t0 + d / 2;
  sim.turb = 10;
  sim.windStep(0);
  assert.ok(sim.windNow > 2 && sim.windNow < 2.5);
  assert.equal(sim.gusts[0].a, a);
  assert.ok(sim.gustAt(t0 + d) < 1e-8);
});

test('操作なしでは転倒し、玉を中心へ戻せば1,000mを越えて続けられる', () => {
  const idle = new LadderSim('custom', {}, 5000);
  for (let i = 0; i < 60 * 150 && idle.phase === 'hold'; i++) idle.advance(1 / 60);
  assert.notEqual(idle.phase, 'hold');

  const sim = new LadderSim('custom', {}, 5000);
  // 毎秒10回、150ms前の玉の位置に反応。スワイプと同じ入力上限と平滑化を使う。
  const history = [];
  let x = 0, z = 0;
  for (let frame = 0; frame < 60 * 451 && sim.phase === 'hold'; frame++) {
    history.push([sim.ball.x / sim.safeX, sim.ball.z / sim.safeZ]);
    if (frame >= 9) {
      const [bx, bz] = history.shift();
      if ((frame - 9) % 6 === 0) {
        const scale = Math.min(3.2, 2 / Math.hypot(bx, bz));
        x = -scale * bx;
        z = -scale * bz;
      }
    }
    sim.input.x += (x - sim.input.x) * .5;
    sim.input.z += (z - sim.input.z) * .5;
    sim.advance(1 / 60);
  }
  assert.equal(sim.phase, 'hold', '到達高度 ' + sim.p.L);
  assert.ok(Math.abs(sim.p.L - 1002) < .01);
});

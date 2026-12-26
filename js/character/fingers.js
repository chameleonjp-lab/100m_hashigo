// 手の骨と関節。骨の長さは変えず、関節の角度だけで動かす。
// 右手の座標: はしごの支柱の中心が原点。x=外側, y=上(親指側), z=手前(手首側)。左手は x を反転して使う。
(root => {
  const HX = .0125, HZ = .035, SKIN = .0066; // 支柱の半分の大きさと、骨の中心が支柱に近づける距離
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => (t = clamp(t, 0, 1), t * t * (3 - 2 * t));
  // 骨の長さ m。Buryanov & Kotiuk (2010) 表I、大人66人のX線写真の平均。len はつけ根側・中・先の節
  const D = [
    { n: '人差し指', mc: .06812, len: [.03978, .02238, .01582], head: [.0310, .0310, -.0290], base: [.0360, .0140], share: .25 },
    { n: '中指',     mc: .06460, len: [.04463, .02633, .01740], head: [.0325, .0105, -.0315], base: [.0390, .0040], share: .35 },
    { n: '薬指',     mc: .05800, len: [.04137, .02565, .01730], head: [.0315, -.0105, -.0265], base: [.0380, -.0060], share: .25 },
    { n: '小指',     mc: .05369, len: [.03274, .01811, .01596], head: [.0285, -.0300, -.0185], base: [.0350, -.0150], share: .14 },
  ];
  const LIM = [[-.35, 1.50], [0, 1.70], [-.10, 1.25]]; // つけ根・第2関節・第1関節の動く範囲 (約86°, 97°, 72°)
  for (const f of D) {
    const dx = f.base[0] - f.head[0], dy = f.base[1] - f.head[1]; f.cmc = [f.base[0], f.base[1], f.head[2] + Math.sqrt(f.mc ** 2 - dx * dx - dy * dy)];
    f.a0 = Math.atan2(dx, f.cmc[2] - f.head[2]);
  }
  const boxDist = (x, z) => { const r = .005, a = Math.abs(x) - HX + r, b = Math.abs(z) - HZ + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)) - r; };
  function chain(f, q, spread, cup = 0) { // 角度から関節の位置を順に求める
    const P = [[f.head[0] - cup, f.head[1], f.head[2]]]; let a = f.a0;
    for (let i = 0; i < 3; i++) { a += q[i]; const c = Math.cos(spread), p = P[i]; P.push([p[0] - Math.sin(a) * f.len[i] * c, p[1] + Math.sin(spread) * f.len[i], p[2] - Math.cos(a) * f.len[i] * c]); }
    return P;
  }
  // つけ根から順に、骨が支柱に触れるまで曲げる。触れた角度が「握った形」になる
  function closeOn(f, dz = 0) { // dz: 手を傾けて握ったとき、その指の高さで支柱がずれて見える量
    const q = [LIM[0][0], 0, 0];
    for (let j = 0; j < 3; j++) {
      for (; q[j] < LIM[j][1]; q[j] += .004) { const P = chain(f, q, 0), a = P[j], b = P[j + 1]; let hit = false; for (let k = j ? .35 : .2; k <= 1.001; k += .05) if (boxDist(mix(a[0], b[0], k), mix(a[2], b[2], k) - dz) < SKIN) { hit = true; break; } if (hit) { q[j] -= .004; break; } }
    }
    return q;
  }
  // 手の傾き(ラジアン)ごとに、握った形を求めておく。ひじが下にあるほど、指は支柱を斜めに巻く
  const T0 = -.30, TS = .10, TN = 9;
  D.forEach(f => { f.grip = closeOn(f); f.tab = Array.from({ length: TN }, (_, i) => closeOn(f, -f.head[1] * Math.tan(T0 + i * TS))); });
  const gripAt = (f, th) => { const x = clamp((th - T0) / TS, 0, TN - 1.001), i = Math.floor(x), t = x - i; return f.tab[i].map((v, j) => mix(v, f.tab[i + 1][j], t)); };
  const tiltX = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return [d[0], d[1] * c + d[2] * s, d[2] * c - d[1] * s]; };

  // 親指: 手首側の関節・つけ根・第1関節。骨の向きを球面上で補間するので長さは変わらない
  const TH = { len: [.04622, .03157, .02167], cmc: [.0295, .0190, .0470],
    grip: [[-.30, .93, .20], [-.62, .72, -.30], [-.62, .55, -.56]], pre: [[-.12, .90, -.12], [-.35, .85, -.38], [-.42, .78, -.45]], open: [[.05, .76, -.58], [-.06, .72, -.66], [-.08, .64, -.74]] };
  const norm = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
  for (const k of ['grip', 'pre', 'open']) TH[k] = TH[k].map(norm);
  const slerp = (a, b, t) => { const c = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1), o = Math.acos(c); if (o < 1e-4) return a; const s = Math.sin(o), p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s; return a.map((v, i) => v * p + b[i] * q); };

  // 手首の8つの骨
  const CARPAL = [['大菱形骨', 0.0320, .0185, 0.0480], ['小菱形骨', 0.0365, .0085, 0.0475], ['有頭骨', 0.0390, -.0015, 0.0490], ['有鉤骨', 0.0355, -.0125, 0.0450], ['舟状骨', 0.0365, .0110, 0.0605], ['月状骨', 0.0395, .0005, 0.0635], ['三角骨', 0.0370, -.0100, 0.0590], ['豆状骨', 0.0305, -.0135, 0.0550]];
  const WRIST = [.0395, -.0005, .0750];

  class Hand { // 関節ごとに、ばねと減衰で動く
    constructor(seed) { this.q = D.map(f => f.grip.slice()); this.v = D.map(() => [0, 0, 0]); this.sp = [0, 0, 0, 0]; this.th = [1, 1, 1]; this.tv = [0, 0, 0]; this.t = 0; this.seed = seed; this.fid = { i: -1, t: 0, next: 2 + seed * 1.7 }; this.offT = 9; this.tilt = 0; }
    // h: 物理側の手の状態 {on, sq=強く握る度合い, S=残りの握力, slip=滑り, re=つかみ直しの進み}
    step(h, dt) {
      this.t += dt; const t = this.t, F = this.fid; this.offT = h.on ? 0 : this.offT + dt;
      // 軽く握っているときは、ときどき指を1本ずつ浮かせて握り直す
      if (h.on && h.sq < .3 && h.slip < .02) { if (t > F.next) { F.i = Math.floor(Math.abs(Math.sin(t * 91.7 + this.seed * 13)) * 4) % 4; F.t = .42; F.next = t + 2.5 + 4 * Math.abs(Math.sin(t * 37.1 + this.seed)); } } else F.t = 0;
      F.t = Math.max(0, F.t - dt);
      const n = Math.max(1, Math.ceil(dt / .006)), s = dt / n, reach = h.re > 0;
      for (let k = 0; k < n; k++) {
        D.forEach((f, i) => {
          const q = this.q[i], v = this.v[i], late = i * .10, C = gripAt(f, this.tilt), lift = F.i === i && F.t > 0 ? Math.sin(F.t / .42 * Math.PI) : 0;
          const flail = Math.sin(t * (5.1 + i * .6) + i * 1.3 + this.seed) * .16;
          // 手が離れているときの形: つかみに行くときは少し丸め、振り回されるときは開く
          const O = reach ? [.12, .42, .29] : [-.06 + flail * .8, .17 + flail * .6, (.17 + flail * .6) * .7];
          let T0, T1, T2;
          if (h.on) {
            const peel = h.slip * [.5, .75, 1, 1.25][i], sq = h.sq;
            const g0 = 1, g1 = ease((1 - Math.abs(C[0] - q[0]) / Math.max(.05, Math.abs(C[0] - O[0]))) * 1.6 - .4 - late), g2 = ease((1 - Math.abs(C[1] - q[1]) / Math.max(.05, Math.abs(C[1] - O[1]))) * 1.6 - .4);
            T0 = mix(O[0], C[0], g0) + sq * .025 - lift * .26 - peel * .10; T1 = mix(O[1], C[1], g1) + sq * .03 - lift * .20 - peel * .30; T2 = mix(O[2], C[2], g2) - sq * .05 - lift * .14 - peel * .38; // 強く握ると、先の関節はわずかに反る
          } else { T0 = O[0]; T1 = O[1]; T2 = O[2]; }
          const shake = h.on ? (h.sq * (1 - h.S) * .030 + h.slip * .022) * Math.sin(t * 6.283 * (8.6 + i * .7) + i * 2.1) : 0, w = h.on ? 30 - i * 1.5 : 17;
          [T0, T1 + shake, T2 + shake].forEach((T, j) => { v[j] += (w * w * (T - q[j]) - 1.75 * w * v[j]) * s; q[j] += v[j] * s;
            const top = h.on ? Math.min(LIM[j][1], C[j] + [.03, .035, .01][j]) : LIM[j][1]; if (q[j] > top) { q[j] = top; if (v[j] > 0) v[j] *= -.1; } if (q[j] < LIM[j][0]) { q[j] = LIM[j][0]; v[j] = 0; } });
          this.sp[i] += (((h.on ? 0 : [.25, .07, -.11, -.29][i] * (reach ? .7 : 1)) + (h.on ? [-.10, -.03, .03, .10][i] : 0)) - this.sp[i]) * Math.min(1, s * 14);
        });
        // 親指は4本の指より少し遅れて、根元から閉じる
        const lead = clamp((this.q[1][1] - .3) / Math.max(.05, D[1].grip[1] - .3), 0, 1);
        [0, 1, 2].forEach(j => { const T = h.on ? (j ? Math.min(1, this.th[j - 1] * 1.2 - .15) * 1 : ease(lead * 1.4)) - h.slip * [.05, .12, .25][j] : reach ? .45 : .08 + .08 * Math.sin(t * 5 + j), w = 24; this.tv[j] += (w * w * (Math.min(1, T) - this.th[j]) - 1.8 * w * this.tv[j]) * s; this.th[j] = clamp(this.th[j] + this.tv[j] * s, 0, 1); });
      }
    }
    pose(h) { // 全関節の位置(右手の座標)
      const out = {}, cup = [0, 0, .0012, .0028];
      D.forEach((f, i) => { const P = chain(f, this.q[i], this.sp[i], cup[i] * h.sq); out[f.n] = [f.cmc, ...P]; });
      const p = [TH.cmc]; TH.len.forEach((l, j) => { const k = this.th[j], d = k < .5 ? slerp(TH.open[j], TH.pre[j], k * 2) : slerp(TH.pre[j], tiltX(TH.grip[j], this.tilt * [.5, .9, 1][j]), k * 2 - 1), a = p[j]; p.push([a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l]); }); out['親指'] = p;
      return out;
    }
  }
  Object.assign(root, { Fingers: { Hand, D, CARPAL, WRIST, LIM, chain, boxDist, SKIN, TH } });
})(globalThis);

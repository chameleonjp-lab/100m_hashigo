// 100mのはしごの物理計算。描画には一切触れない。単位は m, kg, s, N, rad。
// 座標: x=右, z=手前(人が立っている側)。u[i] は高さ i*H の節が真上の線から横にずれた距離。
(root => {
  const G = 9.81, RHO = 1.225;

  const BASE = {
    L: 100, N: 10,          // はじめの高さと分割数
    grow: 2,                // 伸びる速さ m/s。限界はない
    Lk: 185,                // この高さを超えたら、自分の重さで折れないよう、はしごを太くしていく m
    mu: 2.88,              // はしごの重さ kg/m
    EI: 4.5e7,              // 曲げにくさ N·m²
    beta: 0.012,           // 曲げ変形の減衰(剛性比例) s
    push: 1,               // はしごが風に押される力の割合(遊びやすさのための調整)
    thin: 0,               // 高くなるほど、風に押される割合を減らす強さ(0 なら減らさない)
    cdaX: 0.09, cdaZ: 0.07,// 風を受ける面積×抗力係数 m²/m (横風, 前後の風)
    manX: 0.45, manZ: 0.6, // 人の 面積×抗力係数 m²
    mass: 75,              // 人の体重
    leanX: 0.55, leanBack: 0.45, leanFwd: 0.32, twoX: 0.40, twoBack: 0.29, // 重心を動かせる範囲 m(two は両手両足のままで届く範囲)
    armH: 1.2,             // 足場から手までの高さ m
    pushMax: 260,          // 手足で体を動かす力の上限 N
    reflex: 0.12,          // 操作から筋肉が動くまでの遅れ s
    grip: 487,             // 片手の最大握力 N
    cdaFeet: 0.18,         // 足から落ちるときの 面積×抗力係数 m²(横向きのときは manZ)
    footX: 0.55, footZ: 0.45, // 足の半幅 m(横、前後)。地面には固定しない
    soilT: 0.05,              // 足の下の土が揺れを吸う時間 s
    fric: 0.55,               // 足のゴムと草地の滑りにくさ
    palm: 0.35,               // 手のひらで支柱を押さえたときの、すべり出しにくさ(両面の摩擦の合計)
  };

  const MODES = {
    custom: {
      name: '自分の条件', foot: [70 / 200, 70 / 240], soft: .93, fade: .15, tau: 90, sense: .75, assist: .70,
      p: { mass: 60, grow: 2, push: 1, thin: 1 },
      wind: .65, gust: .8, climb: { windStep: .04, gustStep: .11 }
    },
    easy: { name: '練習',   foot: [0.90, 0.75], soft: 0.90, fade: 0.05, wind: 0.20, gust: 0.4, sense: 0.70 },
    std:  { name: '標準',   foot: [0.60, 0.50], soft: 0.87, fade: 0.08, wind: 0.25, gust: 0.5, sense: 0.45 },
    free: { name: '細い足', foot: [0.40, 0.34], soft: 0.85, fade: 0.10, wind: 0.25, gust: 0.6, sense: 0.25 },
  };

  // --- 小さな線形計算 ---
  function chol(A) { // 正定値なら下三角、そうでなければ null
    const n = A.length, l = A.map(r => r.slice());
    for (let j = 0; j < n; j++) {
      for (let i = j; i < n; i++) {
        let s = l[i][j];
        for (let k = 0; k < j; k++) s -= l[i][k] * l[j][k];
        if (i === j) { if (s <= 0) return null; l[j][j] = Math.sqrt(s); }
        else l[i][j] = s / l[j][j];
      }
    }
    return l;
  }
  function solve(l, b) {
    const n = b.length, y = b.slice();
    for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) y[i] -= l[i][k] * y[k]; y[i] /= l[i][i]; }
    for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) y[i] -= l[k][i] * y[k]; y[i] /= l[i][i]; }
    return y;
  }

  // 曲げ＋重力の剛性行列 (節 1..N)
  function stiffness(p, Kb) {
    const n = p.N, h = p.L / n, K = Array.from({ length: n }, () => Array(n).fill(0));
    const row = i => { const r = Array(n + 1).fill(0); r[i] = 1 / h; r[i - 1] = -1 / h; return r; }; // 傾き φ_i
    const add = (r, k) => { for (let a = 1; a <= n; a++) for (let b = 1; b <= n; b++) K[a - 1][b - 1] += k * r[a] * r[b]; };
    add(row(1), Kb ? 1 / (1 / Kb + h / (2 * p.EI)) : 0);
    for (let i = 1; i < n; i++) { const a = row(i), b = row(i + 1); add(b.map((v, j) => v - a[j]), p.EI / h); }
    for (let i = 1; i <= n; i++) add(row(i), -axial(p, i) * h);
    return K;
  }
  const axial = (p, i) => (p.mass + p.mu * (p.L - (i - 0.5) * p.L / p.N)) * G;
  const nodeMass = (p, i) => p.mu * p.L / p.N * (i === p.N ? 0.5 : 1) + (i === p.N ? p.mass : 0);

  // 土台の支えがこの値を下回ると、はしごは自力では立っていられない
  function criticalKb(p) {
    if (!chol(stiffness(p, 1e12))) return Infinity;
    let lo = 1e3, hi = 1e9;
    for (let i = 0; i < 60; i++) { const m = Math.sqrt(lo * hi); chol(stiffness(p, m)) ? hi = m : lo = m; }
    return hi;
  }

  // いちばん遅い揺れ(=倒れ方)の形と、倒れる速さ λ [1/s]
  function slowMode(p, Kb) {
    const K = stiffness(p, Kb), n = p.N, s = 1.5;
    const A = K.map((r, i) => r.map((v, j) => v + (i === j ? s * nodeMass(p, i + 1) : 0)));
    const l = chol(A); if (!l) return null;
    let x = Array.from({ length: n }, (_, i) => (i + 1) / n), lam = 0;
    for (let it = 0; it < 80; it++) {
      const y = solve(l, x.map((v, i) => v * nodeMass(p, i + 1)));
      const top = y[n - 1]; lam = 1 / top * x[n - 1] - s; x = y.map(v => v / top);
    }
    const M = x.reduce((a, v, i) => a + v * v * nodeMass(p, i + 1), 0);
    const h = p.L / n;
    return { shape: x, w2: lam, M, phi1: x[0] / h, phiN: (x[n - 1] - x[n - 2]) / h };
  }

  function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const RIM = 1.62; // メーターのいちばん外の赤い線。白い輪(戻せる範囲)の何倍か

  class LadderSim {
    constructor(modeKey = 'std', over = {}, seed = Date.now()) {
      const mode = this.mode = { ...MODES[modeKey], ...over };
      const p = this.p = { ...BASE, ...MODES[modeKey]?.p, ...over.p };
      this.rand = rng(seed);
      if (mode.foot) [p.footX, p.footZ] = mode.foot;
      this.tune();
      const m = this.slow;
      const n = p.N + 1;
      this.u = [new Float64Array(n), new Float64Array(n)];
      this.v = [new Float64Array(n), new Float64Array(n)];
      this.f = new Float64Array(n);
      this.b = [0, 0]; this.bv = [0, 0]; this.bt = [0, 0];   // 体の重心のずれ
      this.as = [0, 0]; this.push = [0, 0]; this.hang = 0;                    // hang: 手足を離している側(-1 左, 1 右, 0 なし)
      this.input = { x: 0, z: 0 };                           // 重心を動かしたい向き。z>0 が手前(後ろ)
      this.hands = [0, 1].map(() => ({ on: true, S: 1, load: 0, cap: BASE.grip, slip: 0, re: 0, sq: .35 }));
      this.t = 0; this.phase = 'hold'; this.cause = '';
      this.ball = { x: 0, z: 0 };                            // メーターの玉の位置(m)
      this.turb = 0; this.dir = this.rand() * 6.283; this.dirV = 0;
      this.gusts = []; this.nextGust = 5 + this.rand() * 4; this.windNow = 0;
      this.maxDev = 0; this.acc = 0;
      // はじめは完全な静止ではなく、わずかに揺れている
      const a = this.rand() * 6.283, e = 0.02;
      for (let i = 1; i < n; i++) { const s = m.shape[i - 1]; this.u[0][i] = Math.cos(a) * e * s; this.u[1][i] = Math.sin(a) * e * s; }
    }

    // 今の長さに合わせて、倒れ方と戻せる範囲を計算し直す
    tune() {
      const p = this.p, mode = this.mode; this.h = p.L / p.N; this.tunedL = p.L; this.EI0 ??= p.EI; p.EI = this.EI0 * Math.max(1, (p.L / p.Lk) ** 3);
      // 草地は足の下で沈むので、まっすぐ立つのに必要な硬さ(Kc)に少し足りない。重くなると締まるが、だんだん追いつかない
      this.Kc = criticalKb(p); const up = p.L - BASE.L, sf = mode.soft || 0.87;
      this.Kb = this.Kc * (mode.tau ? sf - mode.fade * (1 - Math.exp(-up / mode.tau)) : Math.max(0.3, sf - (mode.fade || 0) * up / 50)); // tau があれば、だんだんゆるやかに下がる(急に無理にならないように)
      // 地面は足を押し返すだけで、引き止めはしない。支えの上限は、重さ×足の半幅
      const W = (p.mass + p.mu * p.L) * G;
      this.limX = W * p.footX; this.limZ = W * p.footZ;
      const m = this.slow = slowMode(p, this.Kb), m0 = slowMode(p, 0); // 足が着いている間と、片側が浮いた後
      this.lambda = Math.sqrt(Math.max(1e-6, -m.w2));
      const auth = (q, b) => p.mass * b * (G * q.phiN + q.w2); // 体重の移動ぶんから、はしごを逆に押すぶんを引く
      this.share = p.mass / m.M;                              // 合わせた重心のうち、体が動かせる割合
      const reach = (b, lim) => { const d = -m.w2 * m.M, d0 = -m0.w2 * m0.M; return Math.max(0.05, Math.min(6, d > 0 ? auth(m, b) / d : 9, d0 > 0 ? (auth(m0, b) + lim * m0.phi1) / d0 : 9)); };
      this.wt = m.shape.map((v, i) => v * nodeMass(p, i + 1) / m.M); // 倒れていく動きだけを取り出す重み(しなりの揺れは打ち消し合う)
      this.safeX = reach(p.leanX, this.limX);
      this.safeZ = reach((p.leanBack + p.leanFwd) / 2, this.limZ);
      this.fail = 1.8; // 白い輪(safe)の何倍で倒れ始めるか(玉が先に赤い線へ届くので、ふつうは使わない)
    }

    gustAt(t) { let g = 0; for (const q of this.gusts) { const k = (t - q.t0) / q.d; if (k > 0 && k < 1) g += q.a * 0.5 * (1 - Math.cos(6.2832 * k)); } return g; }

    // 100mごとに一段上がる。境目の手前20mで徐々に次の強さへ移る。
    windLevel() {
      const climbed = Math.max(0, this.p.L - BASE.L);
      return Math.floor(climbed / 100) + Math.max(0, (climbed % 100 - 80) / 20);
    }

    windStep(dt) {
      const m = this.mode, t = this.t, r = this.rand;
      const level = m.climb ? this.windLevel() : 0;
      // ホームのデモなど、高さで調整しないモードは従来の時間変化を使う。
      const step = t / 20;
      const mean = m.wind + (m.climb ? level * m.climb.windStep :
        0.1 * Math.max(0, Math.floor(step) + Math.min(1, (step % 1) * 10) - 1));
      this.mean = mean;
      this.turb += -this.turb * dt / 4 + 0.22 * mean * Math.sqrt(2 * dt / 4) * gauss(r);
      this.dirV += (-this.dirV * 0.5) * dt + 0.10 * Math.sqrt(dt) * gauss(r);
      this.dir += this.dirV * dt;
      if (t > this.nextGust) {
        const d = 2.5 + r() * 3.5;
        // 開始40秒で半分から通常の強さへ。その後は発生時の高さで振幅を決め、途中では変えない。
        const a = m.climb
          ? (m.gust * Math.min(1, .5 + t / 80) + level * m.climb.gustStep) * (.85 + .3 * r())
          : m.gust * (.55 + .6 * r());
        this.gusts.push({ t0: t + 0.6, d, a });
        this.gusts = this.gusts.filter(q => q.t0 + q.d > t);
        this.nextGust = t + d + 3 + r() * 7;
        this.dirV += (r() - 0.5) * 0.7;
      }
      // 突風と重なっても急に難しくならないよう、乱流の上振れを平均風速の45%までに抑える。
      const turbulence = m.climb ? Math.min(this.turb, .45 * mean) : this.turb;
      this.windNow = Math.max(0, mean + turbulence + this.gustAt(t));
    }

    // 経過した実時間だけ進める
    advance(dt) {
      this.acc = Math.min(0.1, this.acc + dt);
      const H = 1 / 1000; let c = 0;
      while (this.acc >= H) {
        this.acc -= H;
        if (c++ % 8 === 0) { this.windStep(0.008); if (this.phase === 'hold') this.handStep(0.008); }
        if (!this.rod) this.step(H); // 人が落ちたあとも、はしごは揺れ続ける
        if (this.phase !== 'hold') this.fallStep(H);
      }
    }

    step(dt) {
      const p = this.p, n = p.N, h = this.h, EIh = p.EI / h;
      const I = this.input, len = Math.max(1, Math.hypot(I.x, I.z));
      // 入力は「重心を動かしたい向き」。人は無意識にも少し立て直すので、その分(sense)を足してから、体を寄せる量に直す
      const g = this.goal(), q = [g.x, g.z];
      const se = this.mode.sense ?? 0.45, lim = v => Math.max(-1, Math.min(1, v)), ix = lim(I.x / len - se * q[0] / this.safeX), iz = lim(I.z / len - se * q[1] / this.safeZ);
      const tx = ix * p.leanX, tz = iz * (iz > 0 ? p.leanBack : p.leanFwd);
      const tgt = [tx, tz], k = Math.min(1, dt / p.reflex);
      // ふんばり: 体の重さだけでは戻りが遅すぎるので、動かした距離(input、最大2)に比例して、はしごごと押し戻す(遊びやすさのための調整)
      const ka = Math.min(1, dt / 0.09), A = this.mode.assist || 0, l0 = Math.max(0.12, this.lambda), sh = this.slow.shape;
      this.as[0] += (I.x - this.as[0]) * ka; this.as[1] += (I.z - this.as[1]) * ka; // 真ん中へ戻す向きにはそのまま、外へ押し出す向きには弱く効かせる。戻した勢いで、反対側の赤い線まで飛ばないように
      const ease = (i, n) => i * n > 0 ? Math.max(this.mode.out ?? 0.15, 1 - 1.6 * Math.abs(n)) : 1, aid = [A * l0 * this.safeX * this.as[0] * ease(this.as[0], this.ball.x / this.safeX), A * l0 * this.safeZ * this.as[1] * ease(this.as[1], this.ball.z / this.safeZ)];
      // 足が受ける支え。片側の足が浮くと、それ以上は支えられない
      const k0 = 1 / (1 / this.Kb + h / (2 * p.EI));
      const base = [0, 1].map(a => k0 * (this.u[a][1] + p.soilT * this.v[a][1]) / h);
      { const e = Math.hypot(base[0] / this.limX, base[1] / this.limZ); if (e > 1) { base[0] /= e; base[1] /= e; } this.lift = Math.min(1, e); }
      const wd = [Math.cos(this.dir), Math.sin(this.dir)];
      for (let a = 0; a < 2; a++) {
        const u = this.u[a], v = this.v[a], f = this.f; f.fill(0);
        // 体: ばねと減衰で目標位置へ動かす。押した分だけ、はしごは逆に押される
        this.bt[a] += Math.max(-1.1 * dt, Math.min(1.1 * dt, (tgt[a] - this.bt[a]) * k)); // 急に動いて反動を出さないよう、寄せる速さに上限をつける
        let F = p.mass * 30 * (this.bt[a] - this.b[a]) - p.mass * 9.5 * this.bv[a];
        const Fm = p.pushMax; F = Math.max(-Fm, Math.min(Fm, F)); this.push[a] = F;
        // 曲げ・重力・減衰
        let Mprev = base[a];
        for (let i = 1; i <= n; i++) {
          const s = (u[i] - u[i - 1]) / h, sv = (v[i] - v[i - 1]) / h;
          const M = i < n ? EIh * ((u[i + 1] - u[i]) / h - s + p.beta * ((v[i + 1] - v[i]) / h - sv)) : p.mass * G * this.b[a];
          const T = M - Mprev + axial(p, i) * h * s;
          f[i] += T / h; f[i - 1] -= T / h; Mprev = M;
        }
        // 風(はしごとの相対速度で計算するので、空気の抵抗による減衰も入る)
        const cda = a ? p.cdaZ : p.cdaX, pushK = p.push * (BASE.L / p.L) ** p.thin;
        for (let i = 1; i <= n; i++) {
          const W = this.windNow * Math.pow(i * h / 100, 1 / 7), rel = W * wd[a] - v[i], sp = Math.hypot(W * wd[0] - this.v[0][i], W * wd[1] - this.v[1][i]);
          f[i] += pushK * 0.5 * RHO * cda * h * (i === n ? 0.5 : 1) * sp * rel;
        }
        const rb = this.windNow * wd[a] - v[n] - this.bv[a];
        const Fw = 0.5 * RHO * (a ? p.manZ : p.manX) * this.windNow * rb;
        f[n] -= F;
        // 体の加速度は、はしごの先端の加速度を差し引いた相対値
        const topA = f[n] / (p.mu * h * 0.5);
        for (let i = 1; i <= n; i++) v[i] += f[i] / (p.mu * h * (i === n ? 0.5 : 1)) * dt + aid[a] * sh[i - 1] * dt;
        this.bv[a] += ((F + Fw) / p.mass - topA) * dt;
        for (let i = 1; i <= n; i++) u[i] += v[i] * dt;
        this.b[a] += this.bv[a] * dt;
      }
      if (this.phase !== 'hold') return;
      this.t += dt;
      if (p.grow) { p.L += p.grow * dt; this.h = p.L / n; if (p.L - this.tunedL > 0.5) this.tune(); }
      const c = this.com(), dev = Math.hypot(c.x / this.safeX, c.z / this.safeZ);
      if (dev > this.maxDev) this.maxDev = dev;
      if (!Number.isFinite(dev)) throw new Error('計算が発散しました');
      // メーターの玉。画面の動きがなめらかになるよう、行き着く所(goal)を少し遅れて追う。いちばん外の赤い線(RIM)に触れたら、その向きへ落下が始まる
      { const l = Math.max(0.12, this.lambda), o = { x: c.x + c.vx / l, z: c.z + c.vz / l }, k = Math.min(1, dt * 14), B = this.ball; B.x += (o.x - B.x) * k; B.z += (o.z - B.z) * k; if (Math.hypot(B.x / this.safeX, B.z / this.safeZ) >= RIM) return this.startTopple('玉が赤い線に触れ、はしごが倒れました', B); }
      if (dev > this.fail) this.startTopple('はしごの足が浮き、戻せない角度まで傾きました');
    }

    // 手足。両手両足で届く範囲を超えて体を寄せると、寄せた側の手と足を離し、反対側の片手片足で支える
    handStep(dt) {
      const p = this.p, W = p.mass * G / p.armH, back = Math.max(0, this.b[1]) * W, sway = Math.hypot(this.push[0], this.push[1]), H = this.hands;
      const e = Math.hypot(this.b[0] / p.twoX, Math.max(0, this.b[1]) / p.twoBack);
      if (!this.hang && e > 1) { this.hang = (Math.abs(this.b[0]) > 0.04 ? this.b[0] : this.bt[0] || 1) > 0 ? 1 : -1; const h = H[this.hang > 0 ? 1 : 0]; h.on = false; h.re = 0; }
      if (this.hang) { const h = H[this.hang > 0 ? 1 : 0]; if (e < 0.90) { h.re = Math.min(1, h.re + dt / 0.30); if (h.re >= 1) { h.on = true; h.re = 0; this.hang = 0; } } else h.re = Math.max(0, h.re - dt / 0.2); }
      for (let i = 0; i < 2; i++) H[i].load = H[i].on ? 22 + Math.max(0, i ? -this.b[0] : this.b[0]) * W + back / (this.hang ? 1 : 2) + sway / 2 : 0;
    }

    top() { const n = this.p.N; return { x: this.u[0][n], z: this.u[1][n], vx: this.v[0][n], vz: this.v[1][n], sx: (this.u[0][n] - this.u[0][n - 1]) / this.h, sz: (this.u[1][n] - this.u[1][n - 1]) / this.h }; }

    // 人とはしごを合わせた重心のずれ。倒れるかどうかはこの点で決まる
    com() { const k = this.share, w = this.wt, f = a => { let t = 0; for (let i = 0; i < w.length; i++) t += w[i] * a[i + 1]; return t; }; return { x: f(this.u[0]) + k * this.b[0], z: f(this.u[1]) + k * this.b[1], vx: f(this.v[0]) + k * this.bv[0], vz: f(this.v[1]) + k * this.bv[1] }; }

    // 今の速さのまま進むと重心が行き着く所。体を寄せると、寄せた向きへすぐに動き始める
    goal() { const c = this.com(), l = Math.max(0.12, this.lambda); return { x: c.x + c.vx / l, z: c.z + c.vz / l }; }

    // 危なさ: 今の速さのままなら、どこまで行くか (0=安定, 1=戻せる限界)
    danger() {
      const q = this.com(), l = Math.max(0.12, this.lambda);
      return Math.hypot((q.x + q.vx / l) / this.safeX, (q.z + q.vz / l) / this.safeZ);
    }

    // ---- 落下 ----
    // はしごが倒れる: 1本の棒。根元は地面に乗っているだけなので、滑りも浮きもする。(s,y) は根元の位置
    startTopple(cause, to) { // to: 倒れる向き(玉のある向き)。なければ、はしごの先がずれている向き
      const q = this.top(), e = to ? Math.hypot(to.x, to.z) : 0, d = Math.hypot(q.x, q.z) || 1e-6, dx = e > 1e-6 ? to.x / e : q.x / d, dz = e > 1e-6 ? to.z / e : q.z / d, th = Math.asin(Math.min(0.99, Math.max(1e-4, (q.x * dx + q.z * dz) / this.p.L)));
      this.phase = 'topple'; this.cause = cause; this.fallT = 0;
      this.rod = { dx, dz, th, th0: th, w: Math.max(0, (q.vx * dx + q.vz * dz) / this.p.L), s: 0, y: 0, vs: 0, vy: 0, acc: 0, air: false, slid: false, down: false };
    }
    // 手が離れる: 体が1つの物体として、回りながら落ちる。(x,y,z) は体の重心
    startDrop(cause) {
      const q = this.top(), b = this.b;
      this.phase = 'drop'; this.cause = cause; this.fallT = 0;
      this.body = { x: q.x + b[0] * 0.75, y: this.p.L - 0.56, z: q.z + 0.50 + b[1] * 0.5, vx: q.vx + this.bv[0], vy: this.p.grow, vz: q.vz + this.bv[1] + 0.7, ax: 1, az: 0, ph: 0, w: 0.12 + 0.15 * this.rand(), t: 0 };
      for (const h of this.hands) { h.on = false; h.re = 0; }
      this.lighten();
    }
    lighten() { this.bodyMass = this.p.mass; this.p = { ...this.p, mass: 1e-3 }; this.b = [0, 0]; this.bv = [0, 0]; this.bt = [0, 0]; this.input = { x: 0, z: 0 }; }
    // 倒れるはしごの上の点を、今の傾きに回す
    onRod(x, y, z) {
      const f = this.rod, a = f.th - f.th0, c = Math.cos(a), s = Math.sin(a), h = x * f.dx + z * f.dz, h2 = h * c + y * s, k = h2 - h;
      return [x + f.dx * (k + f.s), y * c - h * s + f.y, z + f.dz * (k + f.s)];
    }
    release() { // 振り回す力が握力を超えて、体が投げ出される
      const q = this.top(), b = this.b, f = this.rod, r = this.onRod(q.x + b[0] * 0.75, this.p.L - 0.56, q.z + 0.50 + b[1] * 0.5), out = r[0] * f.dx + r[2] * f.dz - f.s, up = r[1] - f.y;
      this.body = { x: r[0], y: r[1], z: r[2], vx: (f.vs + f.w * up) * f.dx, vy: f.vy - f.w * out, vz: (f.vs + f.w * up) * f.dz, ax: f.dz, az: -f.dx, ph: f.th - f.th0, w: f.w + .25 + .35 * this.rand(), t: 0 };
      for (const h of this.hands) { h.on = false; h.re = 0; }
      this.phase = 'drop'; if (r[1] > 3) this.cause += '。倒れる勢いで、手が離れました'; this.lighten();
    }
    static get RIM() { return RIM; }
    static ground(x, z) { if (LadderSim.terrain) return LadderSim.terrain(x, z); const s = Math.abs(z + 238 - 30 * Math.sin(x / 330 + 0.5)); return s < 54 ? -2.2 : s < 58 ? 0.02 - (58 - s) * 0.55 : 0.02; } // 川の水面は低い
    bodyAxis(B = this.body) { const s = Math.sin(B.ph); return [-B.az * s, Math.cos(B.ph), B.ax * s]; } // 足から頭への向き
    bodyStep(B, dt) {
      const m = this.bodyMass, W = this.windNow * Math.pow(Math.max(0.02, B.y / 100), 1 / 7);
      const rx = W * Math.cos(this.dir) - B.vx, ry = -B.vy, rz = W * Math.sin(this.dir) - B.vz, v = Math.hypot(rx, ry, rz), a = this.bodyAxis(B);
      const al = v > 0.01 ? Math.abs(rx * a[0] + ry * a[1] + rz * a[2]) / v : 1, cda = this.p.manZ + (this.p.cdaFeet - this.p.manZ) * al * al, k = 0.5 * RHO * cda * v;
      B.vx += k * rx / m * dt; B.vy += (k * ry / m - G) * dt; B.vz += k * rz / m * dt;
      if (B.y < 15 && LadderSim.canopy && LadderSim.canopy(B.x, B.y, B.z)) { const q = Math.exp(-2.6 * dt); B.vx *= q; B.vy *= q; B.vz *= q; B.tree = (B.tree || 0) + dt; } // 木の枝に当たって、勢いが弱まる
      B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
      const I = m * 0.16; B.w += (k * v * 0.012 - 0.9 * B.w * Math.abs(B.w)) / I * dt; B.ph += B.w * dt; B.t += dt;
      return B.y - 0.92 * Math.abs(a[1]) - 0.13 <= LadderSim.ground(B.x, B.z); // 頭か足か体が地面に届いた
    }
    // 倒れる棒を dt だけ進める。地面が根元を押す力を求め、足りなければ滑らせ、引っぱりが要るなら浮かせる
    rodStep(f, dt, held) {
      const p = this.p, L = p.L, M = p.mass + p.mu * L, l = (p.mass * L + p.mu * L * L / 2) / M, I = p.mass * (L - l) ** 2 + p.mu * L ** 3 / 12 + p.mu * L * (l - L / 2) ** 2;
      const s = Math.sin(f.th), c = Math.cos(f.th), w2 = f.w * f.w, ad = -0.5 * RHO * (p.cdaZ * L ** 4 / 4 + (held ? p.manZ * L ** 3 : 0)) * f.w * Math.abs(f.w) / (I + (f.air ? 0 : M * l * l)) * (f.air ? 0.5 : 1) * (f.air ? 1 : (I + M * l * l) / I);
      // 根元の加速度 = 係数×(F,N) + 残り。F=横向き(倒れる側が正), N=上向き
      const xx = 1 / M + l * l * c * c / I, xy = -l * l * s * c / I, yy = 1 / M + l * l * s * s / I, x0 = -l * (c * ad - s * w2), y0 = -G + l * (s * ad + c * w2);
      let F = 0, N = 0;
      if (f.y <= 1e-5 && f.vy <= 1e-4) {
        const det = xx * yy - xy * xy; F = (-x0 * yy + y0 * xy) / det; N = (-y0 * xx + x0 * xy) / det;
        if (Math.abs(f.vs) > 0.02 || Math.abs(F) > p.fric * N) { const sg = Math.abs(f.vs) > 0.02 ? -Math.sign(f.vs) : Math.sign(F); N = -y0 / (yy + xy * sg * p.fric); F = sg * p.fric * N; f.slid = true; } else f.vs = 0;
        if (!(N > 0)) { N = F = 0; }
      }
      f.air = N === 0; f.acc = (l * s * N - l * c * F) / I + ad;
      const as = xx * F + xy * N + x0, ay = xy * F + yy * N + y0;
      // 先端が体を引っぱる力: 棒の向きと、倒れる向き。体を押し上げる分は足で受けるので数えない
      const tx = as + L * (c * f.acc - s * w2), ty = ay - L * (s * f.acc + c * w2) + G;
      f.out = Math.max(0, -(tx * s + ty * c)); // 体が、はしごの先へ抜けようとする分
      f.pull = Math.hypot(Math.max(0, -(tx * s + ty * c)), Math.max(0, tx * c - ty * s));
      f.vs += as * dt; f.vy += ay * dt; f.w += f.acc * dt; f.s += f.vs * dt; f.y += f.vy * dt; f.th += f.w * dt; if (f.y < 0) { f.y = 0; if (f.vy < 0) f.vy = 0; }
      return f.y + L * c - (held ? 0.62 * Math.max(0, f.dz) * s : 0) <= 0.05 + (f.th > 1 ? Math.max(0, LadderSim.ground(f.dx * (f.s + L * s), f.dz * (f.s + L * s)) - 0.02) : 0); // 先端が地面に届いた。後ろへ倒れたときは、はしごの下にいる人の背中が先に着く
    }
    tipSpeed(f = this.rod) { const L = this.p.L; return Math.hypot(f.vs + f.w * L * Math.cos(f.th), f.vy - f.w * L * Math.sin(f.th)); }
    // このまま落ちたときに着く場所
    landing() {
      if (this.body) { if (this.phase === 'down') return [this.body.x, this.body.z]; const B = { ...this.body }; for (let i = 0; i < 400 && !this.bodyStep(B, 0.02); i++); return [B.x, B.z]; }
      if (!this.rod) return [0, 2.5];
      const f = { ...this.rod }; if (!f.down) for (let i = 0; i < 2500 && !this.rodStep(f, 0.02, true); i++); const d = f.s + this.p.L * Math.sin(f.th); return [f.dx * d, f.dz * d];
    }
    speed() { const B = this.body; return this.phase === 'down' ? this.impact : B ? Math.hypot(B.vx, B.vy, B.vz) : this.rod ? this.tipSpeed() : 0; }
    fallStep(dt) {
      const p = this.p, f = this.rod; if (this.phase !== 'down') this.fallT += dt;
      if (f && !f.down) {
        if (!this.body && this.fallT < 2) f.w += 3.9 * Math.sin(this.fallT * Math.PI / 2) / p.L * dt; // 赤い線に触れたらすぐ落ち始めるように、先端を2秒かけて秒速約5mまで押す(遊びやすさのための調整。本物はもっとゆっくり倒れ始める)
        const end = this.rodStep(f, dt, !this.body);
        if (!this.body) {
          this.pull = p.mass * f.pull;
          const cap = this.hands.reduce((a, h) => a + (h.on ? p.grip : 0), 0);
          // 支柱は縦の棒なので、先へ抜ける向きには、手のひらの摩擦でしか耐えられない。まず片手が抜け、すぐにもう片手も抜ける
          const slip = p.mass * f.out > cap * p.palm;
          if (LadderSim.water && f.th > 1) { const q = this.top(), r = this.onRod(q.x, this.p.L - 0.56, q.z + 0.5); if (r[1] < 4 && LadderSim.water(r[0], r[2])) this.release(); } // 水に落ちるときは、水面の直前で手が離れる
          if (this.body) { /* もう離れた */ } else if (f.one == null ? this.pull > cap || slip : this.fallT - f.one > .34) { if (f.one == null) { f.one = this.fallT; const h = this.hands[this.rand() < .5 ? 0 : 1]; h.on = false; h.re = 0; } else this.release(); }
        }
        if (end) { f.down = true; f.hit = this.tipSpeed(f); if (!this.body && this.phase !== 'down') { this.impact = f.hit; this.phase = 'down'; } }
      }
      if (this.body && this.phase === 'drop' && this.bodyStep(this.body, dt)) { this.impact = this.speed(); this.phase = 'down'; }
    }
  }
  function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()); }

  Object.assign(root, { LadderSim, LADDER_BASE: BASE, LADDER_MODES: MODES, ladderMath: { criticalKb, slowMode, chol, stiffness } });
})(globalThis);

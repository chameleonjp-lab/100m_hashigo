// 落下の音。息だけは本物の録音(breath.js)で、ほかは雑音と波を重ねて作る。
// 風の大きさは速さの2.6乗。バイクに乗る人の耳元で測った「速さ2倍で約15.5dB増」に合わせた。
(root => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function build(ac, out) {
    const sr = ac.sampleRate, buf = (sec, f) => { const b = ac.createBuffer(1, sr * sec, sr), d = b.getChannelData(0); f(d); return b; };
    const white = buf(5, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    const pink = buf(7, d => { let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; a = .997 * a + .03 * w; b = .97 * b + .09 * w; c = .75 * c + .25 * w; d[i] = (a * 1.7 + b + c * .8) * .55; } });
    // 風のむら。1秒に数回から十数回、強さが揺れる
    const gust = buf(9, d => { let a = 0, b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1, k = 6.283 * 11 / sr; a += (w * 38 - a) * k; b += (a - b) * k * 1.6; d[i] = clamp(b, -1, 1); } let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] /= m || 1; });
    const src = (b, rate = 1) => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * b.duration); return s; };
    const G = v => { const g = ac.createGain(); g.gain.value = v; return g; }, F = (t, f, q = .7) => { const b = ac.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; }, pan = p => { const n = ac.createStereoPanner(); n.pan.value = p; return n; };
    const sum = G(0); sum.connect(out);
    // 左右の耳で別々の風。ごうごうという低い音、ざあっという中の音、しゅうっという高い音
    const ears = [-1, 1].map(s => { const p = pan(s * .75), low = F('lowpass', 170, .9), mid = F('bandpass', 520, .55), hi = F('bandpass', 2600, .6), gl = G(1.5), gm = G(1.25), gh = G(.3), am = G(.62), dep = G(.42);
      const n = src(pink, s > 0 ? 1 : .93), w = src(white, s > 0 ? 1 : .97); n.connect(low).connect(gl).connect(am); n.connect(mid).connect(gm).connect(am); w.connect(hi).connect(gh).connect(am); src(gust, s > 0 ? 1 : .83).connect(dep).connect(am.gain); am.connect(p).connect(sum); return { mid, hi, gl, gh, dep, p }; });
    // 服がばたつく音。風を受けた布が、1秒に十数回はためく
    const flap = [[-.35, 13, 760], [.4, 17, 1050]].map(([p, f, c]) => { const n = src(white), b = F('bandpass', c, 1.1), a = G(0), v = G(0), o = ac.createOscillator(), sh = ac.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.max(0, x) ** 3; } sh.curve = cv; o.type = 'sawtooth'; o.frequency.value = f; const j = G(5); src(gust, .6).connect(j).connect(o.frequency); o.connect(sh).connect(a.gain); o.start(); n.connect(b).connect(a).connect(v).connect(pan(p)).connect(out); return { o, v, f }; });
    const env = (g, t, pts) => { g.gain.setValueAtTime(0, t); for (const [d, v] of pts) g.gain.linearRampToValueAtTime(v, t + d); };
    // 息は本物の録音を使う(breath.js)。同じ音のくり返しに聞こえないよう、切り出す所、速さ、強さを毎回変える
    const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], IDX = [-1, -1, -1, -1, 2, 4, 6, 8];
    const unpack = s => { const q = atob(s), n = q.length * 2, b = ac.createBuffer(1, n, 24000), d = b.getChannelData(0); let p = 0, i = 20; for (let k = 0; k < n; k++) { const c = q.charCodeAt(k >> 1) >> (k & 1) * 4 & 15, st = STEP[i]; let e = st >> 3; if (c & 4) e += st; if (c & 2) e += st >> 1; if (c & 1) e += st >> 2; p = clamp(c & 8 ? p - e : p + e, -32768, 32767); i = clamp(i + IDX[c & 7], 0, 88); d[k] = p / 32768; } return b; };
    const BR = {}; if (root.BREATH) for (const k in root.BREATH) BR[k] = root.BREATH[k].map(unpack);
    // 主役の録音の中の、吸う→吐くの区切り(秒)。続けて使うと、もとの人の乱れた間がそのまま出る
    const CUT = [[0, .49], [.49, 1.037], [1.03, 1.59], [1.587, 2.401], [2.395, 3.18], [0, 1.59], [1.03, 2.401], [1.587, 3.18], [.49, 1.59]], body = F('lowshelf', 330); body.gain.value = 5; body.connect(out); // 自分の息は、体の中を伝わる分だけ低い音が強く聞こえる
    let cur = null, last = -1, sg = 0;
    const hush = (t = ac.currentTime) => { if (!cur) return; cur.g.gain.cancelScheduledValues(t); cur.g.gain.setTargetAtTime(0, t, .012); cur.s.stop(t + .08); cur = null; };
    const say = (b, t, vol, rate, off = 0, len = b.duration) => { hush(t); const s = ac.createBufferSource(), g = G(0), d = len / rate; s.buffer = b; s.playbackRate.value = rate; s.connect(g).connect(body); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.setValueAtTime(vol, t + d - .035); g.gain.linearRampToValueAtTime(0, t + d); s.start(t, off); s.stop(t + d + .02); const me = cur = { s, g }; s.onended = () => { if (cur === me) cur = null; }; return d; };
    let fanfare;
    return {
      fanfare(height) {
        fanfare ||= root.Fanfare.build(ac, out, unpack, white);
        return fanfare(height);
      },
      tick(v, live, side = 0, t = ac.currentTime) { // v: 空気に対する速さ m/s
        const a = live ? Math.min(1.25, (v / 35) ** 2.57 + .05 * Math.min(1, v / 5)) : 0; sum.gain.setTargetAtTime(a * .58, t, live ? .07 : .012);
        for (const [i, e] of ears.entries()) { e.mid.frequency.setTargetAtTime(260 + v * 13, t, .1); e.hi.frequency.setTargetAtTime(1500 + v * 62, t, .1); e.gh.gain.setTargetAtTime(.10 + .30 * clamp(v / 35, 0, 1.2), t, .1); e.gl.gain.setTargetAtTime(1.5 * (1 + (i ? 1 : -1) * side * .3), t, .1); }
        for (const f of flap) { f.o.frequency.setTargetAtTime(f.f * (.45 + v / 40), t, .1); f.v.gain.setTargetAtTime(live ? .62 * clamp((v - 5) / 28, 0, 1) ** 1.6 : 0, t, live ? .1 : .012); }
      },
      // 鋭く息をのむ
      gasp(vol = .9, rate = .93, t = ac.currentTime) { return BR.gasp ? say(BR.gasp[0], t, vol, rate + Math.random() * .04) : 0; },
      // 乱れた短い息。c が大きいほど速い。鳴っている長さ(秒)を返す
      pant(vol = .5, c = 0, t = ac.currentTime) { if (!BR.pant) return 1; const n = CUT.length + BR.pant.length - 1; let k; do k = Math.floor(Math.random() * n); while (k === last); last = k; const r = .88 + .07 * c + .06 * Math.random(), v = vol * (.8 + .4 * Math.random()); return k < CUT.length ? say(BR.pant[0], t, v, r, CUT[k][0], CUT[k][1] - CUT[k][0]) : say(BR.pant[k - CUT.length + 1], t, v, r * 1.06); },
      // 着地のあとの、苦しい息
      sigh(vol = .3, t = ac.currentTime) { if (BR.sigh) say(BR.sigh[sg++ % BR.sigh.length], t, vol, .84 + Math.random() * .08); },
      hush,
      grunt(t = ac.currentTime) { hush(t); const o = ac.createOscillator(), g = G(0); o.type = 'sawtooth'; o.frequency.setValueAtTime(128, t); o.frequency.exponentialRampToValueAtTime(74, t + .2); for (const [f, q, a] of [[560, 6, 1], [980, 8, .5], [2300, 9, .12]]) { const b = F('bandpass', f, q), h = G(a); o.connect(b).connect(h).connect(g); } g.connect(out); env(g, t, [[.015, 2.2], [.09, 1.2], [.22, 0]]); o.start(t); o.stop(t + .25); },
      // 水に落ちた音。ばしゃんという打撃、体の後ろの空気がつぶれる低い音、泡の音。泡は小さいほど高く鳴る(高さは半径に反比例する)
      plunge(k = 1, n = 80, t = ac.currentTime) { hush(t);
        const noise = (b, f0, f1, q, type, pts, at = t) => { const s = ac.createBufferSource(); s.buffer = b; const f = F(type, f0, q), g = G(0), len = pts[pts.length - 1][0]; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len); s.connect(f).connect(g).connect(out); env(g, at, pts); s.start(at, Math.random() * 3); s.stop(at + len + .05); };
        const tone = (f0, f1, pts, at, type = 'sine') => { const o = ac.createOscillator(), g = G(0), len = pts[pts.length - 1][0]; o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); o.connect(g).connect(out); env(g, at, pts); o.start(at); o.stop(at + len + .03); };
        noise(white, 9000, 500, .5, 'lowpass', [[.004, 1.15 * k], [.09, .9 * k], [.6, 0]]); noise(pink, 900, 180, .5, 'lowpass', [[.03, 1.3 * k], [.5, 1.2 * k], [1.6, .7 * k], [4.2, 0]]); tone(96, 31, [[.008, .85 * k], [.25, .7 * k], [.8, 0]], t);
        tone(170, 52, [[.02, 1.0 * k], [.42, 0]], t + .50); noise(pink, 1300, 260, .8, 'bandpass', [[.04, 1.3 * k], [.7, 0]], t + .48);
        for (let i = 0; i < n; i++) { const r = .0010 + .013 * Math.random() ** 2.4, f = 3.26 / r / 2, at = t + .22 - Math.log(1 - Math.random() * .97) * 1.15, len = .03 + r * 9; tone(f, f * (1.15 + .5 * Math.random()), [[.004, (.05 + r * 26) * k], [len, 0]], at); }
      },
      // 金属がきしむ低いうなり
      groan(vol = .35, t = ac.currentTime) { const g = G(0), b = F('bandpass', 190 + Math.random() * 160, 11), b2 = F('bandpass', 540 + Math.random() * 260, 16), h = G(.5), len = .7 + Math.random() * .9; for (const f of [47, 47.9 + Math.random() * 3]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * (.78 + Math.random() * .5), t + len); o.connect(b); o.connect(b2); o.start(t); o.stop(t + len + .05); } b.connect(g); b2.connect(h).connect(g); g.connect(out); env(g, t, [[.12, vol * 2.4], [len * .7, vol * 1.6], [len, 0]]); },
    };
  }
  root.Snd = { build };
})(globalThis);

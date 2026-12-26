// 人のボーン。関節の位置を毎フレーム決めて、骨(先細りの棒)と関節(球)だけで描く。
// 皮膚と服は body.js が、ここで決めた関節の位置に合わせて重ねる。関節の名前は SKELETON.names で確認できる。
(root => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), mix = (a, b, t) => a + (b - a) * t;
  const SIDE = ['左', '右'];
  // 骨の長さ m (身長およそ170cmを想定した仮の値)
  const LEN = { upperArm: .29, foreArm: .25, thigh: .41, shin: .40, head: .19 };

  const { Hand, D: DIG, CARPAL, WRIST } = Fingers;
  const FJ = ['手のひら側の関節', 'つけ根', '第2関節', '第1関節', '先'], TJ = ['手首側の関節', 'つけ根', '第1関節', '先'], NAMES = [...DIG.map(f => f.n), '親指'];

  function reach(a, b, l1, l2, pole) { // 2本の骨で a から b へ届かせたときの、間の関節の位置
    const d = b.clone().sub(a), D = Math.min(d.length(), (l1 + l2) * .999), n = d.normalize();
    const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    const q = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
    return a.clone().addScaledVector(n, x).addScaledVector(q, h);
  }

  // 体を (bx,bz) だけ寄せた姿勢。はしごの先端を原点とした、肩の中心と骨盤の位置を返す。
  // つかんでいる手と乗せている足は動かさず、腕・背骨・脚の長さを超えない所まで寄せる。肩が止まった分は、腰を多く動かす
  // hang: 手足を離した側(-1 左, 1 右), open: 離れ具合 0〜1。残った手足を軸に、体が戸のように開く
  const PITCH = -.36, TORSO = .50, yawOf = (hang, open) => hang * open * .80;
  function posture(bx, bz, on, HALF, footY, hang = 0, open = 0) {
    bx -= hang * open * .07; bz -= open * .04; const yw = yawOf(hang, open), cs = Math.cos(yw), sn = Math.sin(yw), c1 = Math.cos(yw * .6), s1 = Math.sin(yw * .6);
    const c = V(bx * .68, -.03 - .10 * Math.hypot(bx, bz), .47 + bz), h = V(), d = V(), A = LEN.upperArm + LEN.foreArm - .012, B = LEN.thigh + LEN.shin - .012, NB = [.035, .035];
    const pull = (p, x, y, z, R) => { d.set(p.x - x, p.y - y, p.z - z); const l = d.length(); if (l > R) p.addScaledVector(d, R / l - 1); };
    const arms = () => { c.z = Math.max(.29, c.z); for (let i = 0; i < 4; i++) for (const k of [-1, 1]) if (on[(k + 1) / 2]) pull(c, k * (HALF + WRIST[0] - .20 * cs) - .035 * sn, -.125, WRIST[2] - k * .20 * sn - .035 * (1 - cs), A); }; arms();
    h.set(bx * 2 - c.x, c.y - TORSO, Math.max(.27, .465 + bz * 2 - (c.z - .47)));
    for (let i = 0; i < 12; i++) {
      d.set(h.x - c.x, h.y - c.y - NB[0], h.z - c.z - NB[1]); const l = d.length(); h.addScaledVector(d, (TORSO / l - 1) * .7); c.addScaledVector(d, -(TORSO / l - 1) * .3); // 背骨の長さ
      for (const k of [-1, 1]) if (hang !== k) pull(h, k * (.10 - .088 * c1), footY + .100 + .045, .12 + .01 - k * .088 * s1, B); arms();
    }
    return { c, h };
  }

  function build(env) {
    // 名前つきの関節と、それをつなぐ骨の表
    const J = {}, joints = [], bones = [];
    const joint = (n, r, head, pale) => { J[n] = { p: V(), r, head: !!head, pale: !!pale, i: joints.length }; joints.push(J[n]); return n; };
    const bone = (a, b, r, head) => bones.push({ a: J[a], b: J[b], r, head: !!head });
    joint('骨盤', .030); ['腰椎下', '腰椎上', '胸椎下', '胸椎上'].forEach(n => joint(n, .019)); joint('首のつけ根', .020, 1); joint('首', .015, 1); joint('頭のつけ根', .016, 1); joint('頭のてっぺん', .012, 1); joint('あご', .011, 1);
    const sp = ['骨盤', '腰椎下', '腰椎上', '胸椎下', '胸椎上', '首のつけ根', '首', '頭のつけ根', '頭のてっぺん'];
    for (let i = 1; i < sp.length; i++) bone(sp[i - 1], sp[i], i < 6 ? .021 : i < 8 ? .014 : .030, i > 4); bone('頭のつけ根', 'あご', .012, 1);
    for (const s of SIDE) {
      joint(s + '肩', .024); joint(s + 'ひじ', .020); joint(s + '手首', .0125); bone('首のつけ根', s + '肩', .013, 1); bone(s + '肩', s + 'ひじ', .021); bone(s + 'ひじ', s + '手首', .017);
      for (const c of CARPAL) { joint(s + c[0], .0074, 0, 1); }
      for (const n of NAMES) { const th = n === '親指', K = th ? TJ : FJ, R = th ? [.0066, .0068, .0060, .0046] : [.0056, .0074, .0061, .0050, .0040], k = n === '小指' ? .86 : 1;
        K.forEach((j, i) => joint(s + n + j, R[i] * k)); for (let i = 1; i < K.length; i++) bone(s + n + K[i - 1], s + n + K[i], (th ? [.0082, .0076, .0066] : [.0070, .0074, .0062, .0052])[i - 1] * k); }
      joint(s + '股関節', .026); joint(s + 'ひざ', .026); joint(s + '足首', .019); joint(s + 'かかと', .016); joint(s + '足の甲', .015); joint(s + '足指のつけ根', .013); joint(s + 'つま先', .009);
      bone('骨盤', s + '股関節', .022); bone(s + '股関節', s + 'ひざ', .029); bone(s + 'ひざ', s + '足首', .024); bone(s + '足首', s + 'かかと', .015); bone(s + '足首', s + '足の甲', .016); bone(s + '足の甲', s + '足指のつけ根', .015); bone(s + '足指のつけ根', s + 'つま先', .011); bone(s + 'かかと', s + '足指のつけ根', .008);
    }
    const prof = [[0, 0], [.42, .02], [.80, .07], [1, .15], [.78, .28], [.56, .5], [.48, .72], [.55, .88], [.50, .96], [0, 1]].map(([r, y]) => new T.Vector2(r, y));
    const ivory = new T.MeshStandardMaterial({ color: 0xece5d4, roughness: .48, envMapIntensity: .8 }), accent = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .4, envMapIntensity: .8 });
    const bm = new T.InstancedMesh(new T.LatheGeometry(prof, 14), ivory, bones.length), jm = new T.InstancedMesh(new T.SphereGeometry(1, 18, 12), accent, joints.length), G = new T.Group();
    joints.forEach((j, i) => jm.setColorAt(i, new T.Color(j.pale ? 0xe6dfce : 0xf0561d)));
    for (const m of [bm, jm]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; G.add(m); }
    // 頭・首・鎖骨は目に近すぎるので、1人称では描かない
    // 頭の大きさの目安になる輪(外から見たときだけ)
    const skull = new T.Group(); for (const r of [[0, 0, 0], [0, Math.PI / 2, 0], [Math.PI / 2, 0, 0]]) { const m = new T.Mesh(new T.TorusGeometry(1, .035, 8, 40), ivory); m.rotation.set(...r); m.castShadow = true; skull.add(m); } skull.scale.set(.076, .108, .094); G.add(skull);
    const M = new T.Matrix4(), Q = new T.Quaternion(), up = V(0, 1, 0), S = V(), D = V(), zero = new T.Matrix4().makeScale(0, 0, 0);
    const hand = [new Hand(1), new Hand(2.3)], st = [{}, {}], body3 = root.Body && root.BODYDATA ? root.Body.build() : null; if (body3) G.add(body3.group);
    const set = (n, x, y, z) => J[n].p.set(x, y, z);

    return {
      group: G, meshes: [bm, jm], joints: J, hand, names: Object.keys(J), boneCount: bones.length,
      // eye: 目の位置, grips: 左右の握る場所(行列), feet: 左右の足を置く場所
      pose({ eye, grips, feet, t, dt, showHead, drop, body, hang = 0, open = 0, limp = false, keep = 0 }) {
        const yw = yawOf(hang, open), cs = Math.cos(yw), sn = Math.sin(yw), c1 = Math.cos(yw * .6), s1 = Math.sin(yw * .6);
        const px = drop ? eye.x : mix(feet.x, eye.x, .8), hip = V(px, eye.y - .735, drop ? eye.z + .135 : eye.z * .80 + .145), nb = drop ? V(eye.x, eye.y - .207, eye.z + .170) : V(eye.x, eye.y - .235, eye.z + .115);
        if (body) { hip.copy(body.h); nb.set(body.c.x, body.c.y + .035, body.c.z + .035); }
        J['骨盤'].p.copy(hip);
        // 背骨はゆるいS字
        [[.18, .012], [.40, -.014], [.62, .016], [.82, .030]].forEach(([k, z], i) => { const p = J[sp[i + 1]].p.lerpVectors(hip, nb, k); p.z += z; });
        J['首のつけ根'].p.copy(nb); set('首', eye.x, eye.y - .165, eye.z + .100); set('頭のつけ根', eye.x, eye.y - .075, eye.z + .085); set('頭のてっぺん', eye.x, eye.y + .115, eye.z + .075);
        SIDE.forEach((s, i) => {
          const k = i ? 1 : -1, g = grips[i], sh = J[s + '肩'].p.set(nb.x + k * .20 * cs + .035 * sn, nb.y - .035, nb.z - .035 * cs + k * .20 * sn), w = J[s + '手首'].p.set(k * WRIST[0], WRIST[1], WRIST[2]).applyMatrix4(g.m);
          st[i].pole = drop ? V(k, .1, .35).lerp(D.set(k * .75, -1, .25), keep) : V(k * .75, -1, .25); st[i].m = g.m; J[s + 'ひじ'].p.copy(reach(sh, w, LEN.upperArm, LEN.foreArm, st[i].pole));
          hand[i].step(g.h, dt); const P = hand[i].pose(g.h), put = (n, c) => J[s + n].p.set(k * c[0], c[1], c[2]).applyMatrix4(g.m);
          for (const c of CARPAL) put(c[0], c.slice(1)); for (const n of NAMES) P[n].forEach((c, a) => put(n + (n === '親指' ? TJ : FJ)[a], c));
          st[i].th = hand[i].th;
          const h = J[s + '股関節'].p.set(hip.x + k * .088 * c1, hip.y - .045, hip.z - .01 + k * .088 * s1), f = feet.y, sw = drop && !limp ? Math.sin(t * 7.5 + i * 3) * .27 * (1 - keep) : 0, off = hang === k ? open * open * (3 - 2 * open) : 0;
          // 離した足は、外側の後ろへ流して釣り合いを取る
          const an = J[s + '足首'].p.set(feet.x + k * .10, f + .100, feet.z + sw + .075); if (off) { D.set(h.x + k * (.33 + .03 * Math.sin(t * 2.1)), h.y - .66 + .03 * Math.sin(t * 2.7), h.z + .26 + .06 * Math.sin(t * 1.7)); an.lerp(D, off); an.z += Math.sin(off * Math.PI) * .07; }
          const pt = off * .55 + (drop ? .5 * (1 - keep) : 0), cp = Math.cos(pt), sp_ = Math.sin(pt), ft = (n, dx, dy, dz) => set(s + n, an.x + k * (dx + off * .3 * -dz), an.y + dy * cp + dz * sp_, an.z + dz * cp - dy * sp_);
          ft('かかと', 0, -.080, .043); ft('足の甲', .004, -.017, -.057); ft('足指のつけ根', .012, -.078, -.137); ft('つま先', .016, -.084, -.187);
          st[i].knee = V(k * .45, .15, -1); J[s + 'ひざ'].p.copy(reach(h, an, LEN.thigh, LEN.shin, st[i].knee));
        });
        if (body3) body3.update(J, st, eye, drop ? mix(-.15, PITCH, keep) : PITCH);
        this.draw(showHead, eye);
      },
      // カーテシー: 片足を後ろへ引いて腰を落とし、つまんだスカートのすそを左右へ広げるおじぎ。床は y=0。d: おじぎの深さ 0〜1
      curtsy(d, t, dt) {
        const E = d * d * (3 - 2 * d), br = Math.sin(t * 1.6) * .003, sway = Math.sin(t * .8) * .006;
        const hip = V(sway, mix(.930, .790, E) + br, mix(0, .02, E)), le = mix(.01, .10, E), nb = V(sway * 1.3, hip.y + .5 * Math.cos(le), hip.z - .5 * Math.sin(le) + .02), eye = V(0, 0, 0);
        J['骨盤'].p.copy(hip); [[.18, .012], [.40, -.014], [.62, .016], [.82, .030]].forEach(([k, z], i) => { const p = J[sp[i + 1]].p.lerpVectors(hip, nb, k); p.z += z; }); J['首のつけ根'].p.copy(nb);
        const pitch = mix(0, -.20, E);
        if (body3) body3.eyeOf(V(nb.x, nb.y - .035, nb.z - .035), V(hip.x, hip.y - .045, hip.z - .01), V(1, 0, 0), pitch, eye); else eye.set(nb.x, nb.y + .235, nb.z - .115);
        SIDE.forEach((s, i) => {
          const k = i ? 1 : -1, sh = J[s + '肩'].p.set(nb.x + k * .20, nb.y - .035, nb.z - .035), H = hand[i], Z = [[.62, .95, .55], [.80, 1.00, .60], [.92, 1.05, .62], [1.0, 1.05, .62]];
          H.q.forEach((q, f) => Z[f].forEach((v, j) => { q[j] = v; })); H.sp.forEach((_, f) => { H.sp[f] = [.05, .02, -.03, -.06][f]; }); H.th[0] = .85; H.th[1] = .70; H.th[2] = .55;
          const h = { on: false, sq: 0, S: 1, slip: 0, re: 0 }, P = H.pose(h), a = P['親指'][3], b = P['人差し指'][4], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
          // つまむ所を決め、そこに指先が来るように手を置く
          const pin = V(k * mix(.40, .52, E) + sway, hip.y + mix(-.15, -.01, E), hip.z - mix(.03, .07, E)), tl = k * mix(.28, .50, E), m = st[i].cm ||= new T.Matrix4();
          m.makeBasis(V(Math.cos(tl), Math.sin(tl), 0), V(0, 0, -1), V(-Math.sin(tl), Math.cos(tl), 0)); D.set(k * c[0], c[1], c[2]).applyMatrix4(m); m.setPosition(pin.x - D.x, pin.y - D.y, pin.z - D.z);
          const w = J[s + '手首'].p.set(k * WRIST[0], WRIST[1], WRIST[2]).applyMatrix4(m), A = LEN.upperArm + LEN.foreArm - .012; D.subVectors(w, sh); const l = D.length(); if (l > A) { D.multiplyScalar(A / l - 1); m.elements[12] += D.x; m.elements[13] += D.y; m.elements[14] += D.z; w.add(D); pin.add(D); }
          st[i].pole = V(k * .55, -.75, .55); st[i].m = m; J[s + 'ひじ'].p.copy(reach(sh, w, LEN.upperArm, LEN.foreArm, st[i].pole)); const put = (n, q) => J[s + n].p.set(k * q[0], q[1], q[2]).applyMatrix4(m);
          for (const q of CARPAL) put(q[0], q.slice(1)); for (const n of NAMES) P[n].forEach((q, x) => put(n + (n === '親指' ? TJ : FJ)[x], q)); st[i].th = H.th; (this.pins ||= [])[i] = pin;
          // 左足は前、右足は後ろへ交差させて、つま先で立つ
          const hj = J[s + '股関節'].p.set(hip.x + k * .088, hip.y - .045, hip.z - .01), pt = i ? mix(.55, .95, E) : 0, cp = Math.cos(pt), sq = Math.sin(pt), an = J[s + '足首'].p.set(i ? mix(.06, -.15, E) : mix(-.075, -.04, E), .014 + .078 * cp + .137 * sq + (i ? 0 : .008), i ? mix(.12, .30, E) : -.04), out = k * (i ? .15 : .30);
          const ft = (n, dx, dy, dz) => { const z = dz * cp - dy * sq; set(s + n, an.x + k * dx - out * z, an.y + dy * cp + dz * sq, an.z + z); }; ft('かかと', 0, -.080, .043); ft('足の甲', .004, -.017, -.057); ft('足指のつけ根', .012, -.078, -.137); if (i) set(s + 'つま先', J[s + '足指のつけ根'].p.x - out * -.05, .012, J[s + '足指のつけ根'].p.z - .05); else ft('つま先', .016, -.084, -.187);
          st[i].knee = V(k * .55, .1, -1); J[s + 'ひざ'].p.copy(reach(hj, an, LEN.thigh, LEN.shin, st[i].knee));
        });
        if (!body3) { set('首', nb.x, eye.y - .165, eye.z + .100); set('頭のつけ根', eye.x, eye.y - .075, eye.z + .085); set('頭のてっぺん', eye.x, eye.y + .115, eye.z + .075); return this.draw(true, eye); }
        body3.update(J, st, eye, pitch);
        // スカートの両わきのすそを、指先につまませる
        const c = body3.skirt.c, inv3 = D; if (!c.hold.length) for (const k of [-1, 1]) { const i = [], o = []; for (let r = 9; r < 11; r++) for (let q = -3; q <= 3; q++) { i.push(r * c.cols + ((k > 0 ? 18 : 54) + q + c.cols) % c.cols); o.push([(q % 2) * .005, (9.5 - r) * .012, q * k * -.004]); } c.hold.push({ i, o, p: null }); c.open(1.7); }
        M.copy(body3.pelvisM()).invert(); [0, 1].forEach(i => { inv3.copy(this.pins[i]).applyMatrix4(M); c.hold[i].p = [inv3.x, inv3.y, inv3.z]; });
        this.group.updateMatrixWorld(true); body3.cloth(J, { t, dt, wind: [Math.sin(t * .7) * .25, .1] }); this.draw(true, eye);
      },
      letGo() { if (body3) { body3.skirt.c.hold.length = 0; body3.skirt.c.open(1); body3.resetCloth(); } hand.forEach((h, i) => { hand[i] = this.hand[i] = new Hand(i ? 2.3 : 1); }); },
      skin(v) { this.skinOn = !!body3 && v; bm.visible = jm.visible = !this.skinOn; if (body3) body3.group.visible = this.skinOn; }, body3,
      draw(showHead, eye) {
        if (this.skinOn) { skull.visible = false; return body3.show(showHead); }
        bones.forEach((b, i) => { if (b.head && !showHead) return bm.setMatrixAt(i, zero); D.subVectors(b.b.p, b.a.p); const l = D.length() || 1e-6; Q.setFromUnitVectors(up, D.divideScalar(l)); bm.setMatrixAt(i, M.compose(b.a.p, Q, S.set(b.r, l, b.r))); });
        joints.forEach((j, i) => jm.setMatrixAt(i, j.head && !showHead ? zero : M.compose(j.p, Q.identity(), S.setScalar(j.r))));
        bm.instanceMatrix.needsUpdate = jm.instanceMatrix.needsUpdate = true;
        skull.visible = showHead; if (body3) { skull.quaternion.setFromRotationMatrix(body3.headM); skull.position.set(0, 1.698, -.022).applyMatrix4(body3.headM); } else skull.position.set(eye.x, eye.y + .012, eye.z + .070);
      },
    };
  }
  Object.assign(root, { Bones: { build, posture, LEN, yawOf, PITCH } });
})(globalThis);

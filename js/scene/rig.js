// 手元の見た目。はしご、水平器、リボン。人は bones.js が描く。
(root => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  let L = 100; const HALF = 0.2, HX = 0.0125, HZ = 0.035, PITCH = 0.3;   // 幅40cm、支柱25×70mm、踏ざん30cm間隔
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;

  function build(env, SUN, grain, lite) {
    const sc = new T.Scene(); sc.environment = env;
    const sun = new T.DirectionalLight(0xfff0d8, 3.6), S = sun.shadow; sun.castShadow = true; S.mapSize.setScalar(lite ? 1024 : 2048); Object.assign(S.camera, { left: -1, right: 1, top: 1.1, bottom: -1.1, near: .1, far: 8 }); S.bias = -.0004; S.normalBias = .003; S.radius = 2;
    sc.add(sun, sun.target, new T.HemisphereLight(0xbcd4f0, 0x7d8060, .5));
    const all = new T.Group(); sc.add(all);

    // はしご: 支柱は高さ方向に細かく割り、計算した曲がりをそのまま写す
    const alu = grain(new T.MeshStandardMaterial({ color: 0xc3c8cb, metalness: .85, roughness: .42, envMapIntensity: 1.15 }), { scale: 90, amp: .025, tint: .05 });
    const cs = []; { const r = .005; for (const [x, z, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 3; k++) { const t = (a + k / 3) * Math.PI / 2; cs.push([x * (HX - r) + Math.cos(t) * r, z * (HZ - r) + Math.sin(t) * r, Math.cos(t), Math.sin(t)]); } }
    const DEEP = 600, RN = 320, ys = Array.from({ length: RN }, (_, i) => -((1 - i / (RN - 1)) ** 1.6)) /* 高さに対する割合。どこまで伸びても足元まで届く */, nC = cs.length, P0 = [], NN = [], SI = [];
    for (const side of [-1, 1]) for (const y of ys) for (const c of cs) { P0.push(side * HALF + c[0], y * L, c[1]); NN.push(c[2], 0, c[3]); }
    for (let k = 0; k < 2; k++) for (let i = 0; i < RN - 1; i++) for (let j = 0; j < nC; j++) { const o = (k * RN + i) * nC, a = o + j, b = o + (j + 1) % nC; SI.push(a, a + nC, b, b, a + nC, b + nC); }
    const lg = new T.BufferGeometry(), lp = new Float32Array(P0); lg.setAttribute('position', new T.BufferAttribute(lp, 3)); lg.setAttribute('normal', new T.Float32BufferAttribute(NN, 3)); lg.setIndex(SI);
    const stiles = new T.Mesh(lg, alu); stiles.frustumCulled = false; stiles.position.y = L; stiles.castShadow = stiles.receiveShadow = true; all.add(stiles);
    const nr = Math.floor(DEEP / PITCH), rungY = i => L - .24 - (nr - 1 - i) * PITCH; // 下から押し上げて伸ばすので、手元の段は変わらない
    const rg = new T.CylinderGeometry(.0155, .0155, HALF * 2 - .02, 22, 1); { const p = rg.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)); const r = 1 + .05 * Math.cos(a * 11); p.setX(i, p.getX(i) * r); p.setZ(i, p.getZ(i) * r); } rg.rotateZ(Math.PI / 2); rg.computeVertexNormals(); }
    const rungs = new T.InstancedMesh(rg, alu, nr); rungs.frustumCulled = false; rungs.castShadow = rungs.receiveShadow = true; all.add(rungs);
    // はしごの足: 横棒と前後の棒、四隅のゴム。地面に置いてあるだけで、倒れるときは一緒に動く
    const foot = new T.Group(), fb = new T.BoxGeometry(1, 1, 1), fm = new T.MeshStandardMaterial({ color: 0xd9a514, roughness: .55, metalness: .2 }), fr = new T.MeshStandardMaterial({ color: 0x1b1c1d, roughness: .95 }), fp = []; all.add(foot);
    for (let i = 0; i < 9; i++) { const m = new T.Mesh(fb, i < 5 ? fm : fr); foot.add(m); fp.push(m); }
    function setFoot(X, Z) {
      if (foot.X === X && foot.Z === Z) return; foot.X = X; foot.Z = Z; const put = (i, x, y, z, a, b, c) => { fp[i].position.set(x, y, z); fp[i].scale.set(a, b, c); };
      put(0, 0, .11, 0, X * 2, .07, .07); [-1, 1].forEach((q, i) => { put(1 + i, q * X, .09, 0, .06, .06, Z * 2); put(3 + i, q * HALF, .19, 0, .06, .14, .11); [-1, 1].forEach((w, k) => put(5 + i * 2 + k, q * X, .035, w * Z, .13, .07, .13)); });
    }
    // 玉: このまま進むと重心が行き着く所。はしごの真ん中に保つのが目標
    const ball = new T.Mesh(new T.SphereGeometry(.034, 48, 32), new T.MeshStandardMaterial({ color: 0xffb52e, metalness: 1, roughness: .17, envMapIntensity: 1.7, emissive: 0x7a4300, emissiveIntensity: .22 })); ball.renderOrder = 9; sc.add(ball);
    const topG = new T.Group(); all.add(topG); // はしごの先端と一緒に動く物
    const rub = new T.MeshStandardMaterial({ color: 0x1c1d1f, roughness: .8 });
    const capG = new T.BoxGeometry(.032, .034, .078);
    for (const s of [-1, 1]) { const m = new T.Mesh(capG, rub); m.position.set(s * HALF, 0, 0); m.castShadow = true; topG.add(m); }
    // 注意書きのシール
    { const c = document.createElement('canvas'); c.width = 96; c.height = 384; const g = c.getContext('2d'); g.fillStyle = '#f4c21a'; g.fillRect(0, 0, 96, 384); g.fillStyle = '#16181a'; g.fillRect(0, 0, 96, 70); g.fillStyle = '#f4c21a'; g.font = '700 34px sans-serif'; g.textAlign = 'center'; g.fillText('注意', 48, 48); g.fillStyle = '#16181a'; g.font = '700 30px sans-serif'; [...'高所作業'].forEach((q, i) => g.fillText(q, 48, 118 + i * 38)); g.font = '16px sans-serif'; g.fillText('75kgまで', 48, 340); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; for (const s of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(.019, .076), new T.MeshStandardMaterial({ map: t, roughness: .5 })); m.position.set(s * HALF, -.245, HZ + .0006); m.receiveShadow = true; topG.add(m); } }
    // 丸い水平器
    const lev = new T.Group(); lev.visible = false; lev.position.set(0, -.205, .0); topG.add(lev);
    const dk = new T.MeshStandardMaterial({ color: 0x25282b, roughness: .45, metalness: .5 });
    const put = (g, m, y) => { const q = new T.Mesh(g, m); q.position.y = y; q.castShadow = q.receiveShadow = true; lev.add(q); return q; };
    put(new T.CylinderGeometry(.012, .014, .03, 16), dk, -.012); put(new T.CylinderGeometry(.040, .038, .014, 40), dk, .008);
    put(new T.CylinderGeometry(.0355, .0355, .002, 40), new T.MeshStandardMaterial({ color: 0xc9ec3a, emissive: 0x5b7a10, emissiveIntensity: .5, roughness: .25 }), .0152);
    for (const r of [.0125, .024]) { const q = put(new T.TorusGeometry(r, .0006, 6, 48).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: 0x14200a }), .0168); q.castShadow = false; }
    put(new T.TorusGeometry(.0372, .0028, 10, 48).rotateX(Math.PI / 2), dk, .016);
    const bub = put(new T.SphereGeometry(.0088, 20, 12).scale(1, .4, 1), new T.MeshStandardMaterial({ color: 0xf6ffd2, roughness: .05, metalness: 0, transparent: true, opacity: .92, envMapIntensity: 2 }), .0178); const bp = { x: 0, z: 0 };

    const man = root.Bones.build(lite); all.add(man.group); const mq = new T.Quaternion(), mv = V();
    const skA = new T.Vector3(), skB = new T.Vector3(), skC = new T.Vector3(), hM = new T.Matrix4(), hQ = new T.Quaternion(), hU = V(), hF = V(), hN = V(), grips = [0, 1].map(() => ({ m: new T.Matrix4(), open: 0, h: null, tilt: .15, yaw: 0 })), gp = V(), gq = new T.Quaternion(), ge = new T.Euler(), one = V(1, 1, 1);

    // 風で動くリボン
    const RB = 15, rp = Array.from({ length: RB }, (_, i) => ({ p: V(-HALF - .012, L - .02 - i * .001, -.02 - i * .024), q: V(-HALF - .012, L - .02, -.02 - i * .024) })), rG = new T.BufferGeometry(), rA = new Float32Array(RB * 6), rI = []; for (let i = 0; i < RB - 1; i++) rI.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); rG.setAttribute('position', new T.BufferAttribute(rA, 3)); rG.setIndex(rI);
    const G = !lite && root.Gfx && root.Gfx.on ? root.Gfx : null, rib = new T.Mesh(rG, G ? G.cloth(rG, RB) : new T.MeshStandardMaterial({ color: 0x1d6fe0, side: T.DoubleSide, roughness: .6 })); rib.castShadow = true; rib.frustumCulled = false; all.add(rib);

    const def = { u: [new Float64Array(11), new Float64Array(11)] };
    const bend = (a, y) => { const u = def.u[a], n = u.length - 1, f = clamp(y / L, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i, p1 = u[i], p2 = u[i + 1], p0 = i ? u[i - 1] : p1 - (u[1] - u[0]) * .6, p3 = i < n - 1 ? u[i + 2] : 2 * p2 - p1; return p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))); };
    const o3 = new T.Object3D();
    return {
      scene: sc, all, man, bend, sun, look: new T.Vector3(0, -.7, -.7), // 体を寄せた姿勢。目の位置を返し、骨盤の位置を覚えておく
      hang: 0, open: 0,
      stance(sim, eye, br, dt) {
        if (sim.hang) this.hang = sim.hang; const lift = sim.hang ? 1 - sim.hands[sim.hang > 0 ? 1 : 0].re : 0; this.open += (lift - this.open) * Math.min(1, dt * 7); if (this.open < .002 && !sim.hang) this.open = this.hang = 0;
        L = sim.p.L; const q = sim.top(), b = sim.b, o = Bones.posture(b[0], b[1], [sim.hands[0].on, sim.hands[1].on], HALF, rungY(nr - 5) + .016 - L, this.hang, this.open);
        { const d = this.ease || (this.ease = [o.h, o.c].map(p => ({ p: p.clone(), o: V(0, 0, 0) }))); [o.h, o.c].forEach((p, i) => { const e = d[i]; if (sim.phase === 'topple' && mv.copy(p).add(e.o).distanceTo(e.p) > .03) e.o.copy(e.p).sub(p); e.o.multiplyScalar(Math.exp(-dt * 7)); if (sim.phase === 'hold') e.o.set(0, 0, 0); p.add(e.o); e.p.copy(p); }); }
        for (const p of [o.h, o.c]) { p.x += q.x; p.y += L; p.z += q.z; } o.c.y += br; this.hip = o; const tl = o.c.distanceTo(o.h); // 頭も、背骨の傾きに半分ほどついていく
        const b3 = man.body3; if (b3) { const yw = Bones.yawOf(this.hang, this.open), cs = Math.cos(yw), sn = Math.sin(yw); b3.eyeOf(skA.set(o.c.x + .035 * sn, o.c.y, o.c.z + .035 - .035 * cs), skB.set(o.h.x, o.h.y - .045, o.h.z - .01), skC.set(cs, 0, sn), Bones.PITCH, eye); return; }
        const yw = this.hang * this.open * .8, tx = (o.c.x - o.h.x) / tl, tz = (o.c.z - o.h.z) / tl; eye.set(o.c.x + tx * .22 + .09 * Math.sin(yw), o.c.y + .222 - .03 * Math.abs(tx), o.c.z - .09 * Math.cos(yw) + tz * .06);
      },
      // はしごの先の、左右の支柱の間が真ん中。前後のずれは、見ている角度に合わせて画面の上下に出す(メーターの上下と同じ)
      setBall(show, bx, bz, tilt) { ball.visible = show; ball.position.set(bx, -.02 - bz * Math.cos(tilt), .075 + bz * Math.sin(tilt)).applyEuler(topG.rotation).add(topG.position); },
      shift(r, o) { sun.target.position.applyQuaternion(r).add(o); sun.position.copy(sun.target.position).addScaledVector(SUN, 4); }, stiles, HALF,
      update(sim, eye, t, dt, showHead, drop) {
        def.u = sim.u; L = sim.p.L; stiles.position.y = L; setFoot(sim.p.footX, sim.p.footZ); const q = sim.top(), on = sim.hands, ac = this.acc || (this.acc = { vx: q.vx, vz: q.vz, x: 0, z: 0 });
        for (let i = 0, k = 0; k < 2; k++) for (const yr of ys) { const d = L * yr, dx = bend(0, L + d), dz = bend(1, L + d); for (let j = 0; j < nC; j++, i += 3) { lp[i + 1] = d; lp[i] = P0[i] + dx; lp[i + 2] = P0[i + 2] + dz; } } lg.attributes.position.needsUpdate = true;
        rungs.count = Math.min(nr, Math.ceil(L / PITCH)); for (let k = 0; k < rungs.count; k++) { const y = rungY(nr - 1 - k); o3.position.set(bend(0, y), y, bend(1, y)); o3.scale.setScalar(y > .3 ? 1 : 0); const r = (bend(0, y + .2) - bend(0, y - .2)) / .4; o3.rotation.set(0, 0, -r); o3.updateMatrix(); rungs.setMatrixAt(k, o3.matrix); } rungs.instanceMatrix.needsUpdate = true;
        topG.position.set(q.x, L, q.z); topG.rotation.set(q.sz, 0, -q.sx);
        if (dt > 0) { ac.x += ((q.vx - ac.vx) / dt - ac.x) * Math.min(1, dt * 6); ac.z += ((q.vz - ac.vz) / dt - ac.z) * Math.min(1, dt * 6); ac.vx = q.vx; ac.vz = q.vz; }
        // 気泡は高い側へ逃げる
        const gx = -(q.sx * 2.2 + ac.x / 9.81) * .42, gz = -(q.sz * 2.2 + ac.z / 9.81) * .42, gl = Math.hypot(gx, gz), gk = gl > .026 ? .026 / gl : 1; bp.x += (gx * gk - bp.x) * Math.min(1, dt * 5); bp.z += (gz * gk - bp.z) * Math.min(1, dt * 5); bub.position.x = bp.x; bub.position.z = bp.z;
        // 手が離れた後は、つかまっていた姿勢から、落ちる姿勢へ少しずつ移す。keep: つかまっていた姿勢の残り
        const T0 = t; this.dropT = drop ? (this.dropT || 0) + dt : 0; const kd = Math.min(1, this.dropT / .5), keep = drop ? 1 - kd * kd * (3 - 2 * kd) : 0;
        // 握る場所と足の場所を決めて、全身のボーンを組む
        grips.forEach((h, i) => { const g = on[i], s = i ? 1 : -1, yG = L - .125, k = h.open += ((g.on ? 0 : 1 - g.re) - h.open) * Math.min(1, dt * 9), e = k * k * (3 - 2 * k), yw = this.hang * this.open * .8; h.h = g;
          gp.set(s * HALF + bend(0, yG), yG, bend(1, yG)); // 離した手は、横の少し後ろへ大きく伸ばして釣り合いを取る
          if (k > .001) { mv.set(eye.x + s * (.20 * Math.cos(yw) + .43 + .02 * Math.sin(t * 2.3)), eye.y - .24 + .06 * Math.sin(t * 1.9), eye.z + .08 + s * .20 * Math.sin(yw) + .10 + .05 * Math.sin(t * 2.6)); gp.lerp(mv, e); gp.z += Math.sin(e * Math.PI) * .10; gp.x += s * Math.sin(e * Math.PI) * .05; }
          if (drop) { // 落ちる間は腕を回してもがき、地面が近づくと両手を前へ突き出す
            const w = t * 8.5 + i * 2.1, near = Math.max(0, Math.min(1, (9 - (sim.body ? sim.body.y : 99)) / 5));
            const c = Math.cos(w) * (1 - near), v = Math.sin(w) * (1 - near), k = this.look; // k: 体から見た視線の向き。手はその先に出す
            gp.set(eye.x + k.x * .5 + s * (.27 + .07 * Math.sin(w * .7) - .06 * near) * (innerWidth < innerHeight ? .76 : 1), eye.y + k.y * (.50 + .06 * c) - k.z * .13 * v, eye.z + k.z * (.50 + .06 * c) + k.y * .13 * v);
            if (sim.phase === 'down') { const a = this.afloat; if (a >= 0) { const e = Math.min(1, a / 1.6), q = e * e * (3 - 2 * e), W = innerWidth < innerHeight ? .78 : 1; gp.set(eye.x + s * (.21 + .13 * q + .035 * Math.sin(t * .9 + i * 2)) * W, eye.y - .06 - .05 * q + (i ? .07 : -.02) * q + .035 * Math.sin(t * .75 + i * 1.7), eye.z - .50 + .05 * q + .03 * Math.sin(t * .6 + i)); } // 水の中: 腕は顔の前に漂う
              else gp.set(eye.x + s * .60, eye.y + (i ? .10 : -.16), eye.z + .06); } } // 着いた後は、力が抜けて腕が横へ広がる
          { // 前腕の向きに手を傾けて握る。支柱は四角いので、横へは少ししか回せない
            const E = man.joints[(i ? '右' : '左') + 'ひじ'].p, y = E.y - gp.y, z = E.z - gp.z, ok = !drop && z > .02 && dt < 1, a = ok ? clamp(Math.atan2(-y, z) * .62, -.28, .46) : 0, w = ok ? clamp(Math.atan2((E.x - gp.x), z) * .4, -.12, .12) : 0, f = Math.min(1, dt * 9);
            h.tilt += (a * (1 - e) - h.tilt) * f; h.yaw += (w * (1 - e) - h.yaw) * f; man.hand[i].tilt = h.tilt; }
          h.m.compose(gp, gq.setFromEuler(ge.set(drop ? Math.atan2(this.look.y, -this.look.z) + .5 + .35 * Math.sin(t * 7 + i * 2) : q.sz + h.tilt + e * .1 * Math.sin(t * 2), drop ? 0 : h.yaw - s * e * 1.25, -q.sx + s * e * .25)), one);
          if (!drop && e > .01) { // 離した手は、前腕の先へまっすぐ伸ばし、手のひらを下へ向けて釣り合いを取る
            const E = man.joints[(i ? '右' : '左') + 'ひじ'].p; hF.subVectors(E, gp).normalize(); hF.y -= .22; hF.normalize(); hN.set(0, s, 0).addScaledVector(hF, -s * hF.y).normalize(); hM.makeBasis(hN, mv.crossVectors(hF, hN), hF); h.m.compose(gp, gq.slerp(hQ.setFromRotationMatrix(hM), e), one); }
          if (drop) { const k = this.look, t = this.afloat >= 0 ? T0 * .16 : T0; if (this.afloat >= 0) k.lerp(mv.set(0, -.25, -.97), Math.min(1, dt * 2)).normalize(); hU.set(0, 1, 0).addScaledVector(k, -k.y).normalize(); hF.set(s * (.30 + .18 * Math.sin(t * 6.1 + i)), 0, 0).addScaledVector(hU, .80 + .25 * Math.sin(t * 7 + i * 2)).addScaledVector(k, -.04 + .16 * Math.cos(t * 5.3 + i)).normalize(); hN.copy(k).addScaledVector(hF, -k.dot(hF)).normalize().multiplyScalar(-s); hF.negate(); h.m.makeBasis(hN, mv.crossVectors(hF, hN), hF).setPosition(gp); if (keep > 0 && h.rq) { h.m.decompose(gp, gq, mv); mv.copy(h.rp).add(eye); gp.lerp(mv, keep); gq.slerp(h.rq, keep); h.m.compose(gp, gq, one); } } // 手のひらを落ちる先へ向けて、指を開く
          else { h.rq = h.rq || new T.Quaternion(); h.rp = h.rp || V(0, 0, 0); h.m.decompose(h.rp, h.rq, mv); h.rp.sub(eye); }
        });
        const fy = rungY(nr - 5) + .016;
        const R = this.rel || (this.rel = { f: V(0, -1.62, -.1), h: V(0, -.735, .135), c: V(0, -.242, .135), hang: 0, open: 0 }); let feet = { x: bend(0, fy), y: fy, z: bend(1, fy) + .045 }, bd = this.hip;
        if (drop) { feet = V(0, -1.62, -.10).lerp(R.f, keep).add(eye); bd = { h: V(0, -.735, .135).lerp(R.h, keep).add(eye), c: V(0, -.242, .135).lerp(R.c, keep).add(eye) }; } else { R.f.copy(feet).sub(eye); R.h.copy(bd.h).sub(eye); R.c.copy(bd.c).sub(eye); R.hang = this.hang; R.open = this.open; }
        man.pose({ eye, grips, feet, keep, t, dt, showHead, drop, limp: sim.phase === 'down', body: bd, hang: drop ? (keep > 0 ? R.hang : 0) : this.hang, open: drop ? R.open * keep : this.open });
        // 落ちている間は、体の重心を中心に全身が回る
        const home = drop ? sc : all; if (man.group.parent !== home) home.add(man.group); const B = drop && sim.body;
        if (B) { mq.setFromAxisAngle(mv.set(B.ax, 0, B.az), B.ph); man.group.quaternion.copy(mq); mv.set(B.x, B.y, B.z); man.group.position.copy(mv).sub(mv.clone().applyQuaternion(mq)); } else { man.group.quaternion.identity(); man.group.position.set(0, 0, 0); }
        if (man.body3) { const W = sim.windNow; man.group.updateMatrixWorld(true); man.body3.cloth(man.joints, { t, dt, few: !drop && !showHead, wind: [Math.cos(sim.dir) * W, Math.sin(sim.dir) * W] }); }
        // リボン
        const W = sim.windNow, wx = Math.cos(sim.dir) * W, wz = Math.sin(sim.dir) * W, D = Math.min(dt, .033); rp[0].p.set(-HALF - .013 + q.x, L - .03, q.z - .02);
        if (D > 0) { for (let i = 1; i < RB; i++) { const a = rp[i], v = a.p.clone().sub(a.q).multiplyScalar(.94); a.q.copy(a.p); const fl = .5 + .5 * W; a.p.add(v); a.p.x += (wx * 7 + Math.sin(t * 9 - i * .9) * fl * 2.2 * -Math.sin(sim.dir)) * D * D; a.p.y += (-3.6 + Math.sin(t * 7.3 - i * .7) * fl * 1.6) * D * D; a.p.z += (wz * 7 + Math.sin(t * 9 - i * .9) * fl * 2.2 * Math.cos(sim.dir)) * D * D; if (a.p.distanceTo(rp[0].p) > .8) { a.p.copy(rp[0].p); a.p.y -= i * .024; a.q.copy(a.p); } }
          for (let k = 0; k < 8; k++) for (let i = 1; i < RB; i++) { const a = rp[i - 1].p, b = rp[i].p, d = b.clone().sub(a), l = d.length() || 1e-6; d.multiplyScalar((l - .024) / l); if (i === 1) b.sub(d); else { a.addScaledVector(d, .5); b.addScaledVector(d, -.5); } } }
        for (let i = 0; i < RB; i++) { const p = rp[i].p; if (G) { const a = Math.sin(i * .55 - t * 4.1) * .5 * i / RB + i * .05, c = Math.cos(a) * .0105, s = Math.sin(a) * .0105, x = -Math.sin(sim.dir) * s, z = Math.cos(sim.dir) * s; rA.set([p.x + x, p.y + c, p.z + z, p.x - x, p.y - c, p.z - z], i * 6); } else rA.set([p.x, p.y + .010, p.z, p.x, p.y - .010, p.z], i * 6); } rG.attributes.position.needsUpdate = true; rG.computeVertexNormals();
        sun.target.position.set(eye.x, eye.y - .75, eye.z - .2); sun.position.copy(sun.target.position).addScaledVector(SUN, 4);
      },
    };
  }
  Object.assign(root, { Rig: { build, L, HALF } });
})(globalThis);

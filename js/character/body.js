// ボーンの上に重ねる作業員の体。形のデータは assets/models/body.glb、色の絵は assets/textures/character/。
// もとの作業員: Microsoft Rocketbox Avatar Library, Copyright (c) 2020 Microsoft, MIT License(全文は licenses/LICENSE-Rocketbox.txt)
// 骨ごとに「もとの姿勢」から「今の姿勢」への変換を求め、点を最大4本の骨に合わせて動かす。
(root => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), SIDE = ['左', '右'], FN = ['人差し指', '中指', '薬指', '小指'];
  const dec = (s, C) => { if (typeof s !== 'string') return s; /* GLB から読んだものは、もう数の並び */ const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); };
  // 写真をもとにした色と、でこぼこの絵。読み込めるまでは単色で描く
  const LD = new T.TextureLoader(), tex = (f, m, k, srgb) => LD.load('assets/textures/character/' + f, t => { t.anisotropy = 8; if (f === 'uni_leg_d.jpg') { t.wrapS = T.RepeatWrapping; t.repeat.x = 2; } if (srgb) t.colorSpace = T.SRGBColorSpace; m[k] = t; if (k === 'map') m.color.set(0xffffff); m.needsUpdate = true; });
  const NOISE = `float bh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float bn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z);}
    vec3 bBump(vec3 p,vec3 n,float h){vec3 a=dFdx(p),b=dFdy(p),r=cross(b,n),s=cross(n,a);float d=dot(a,r);vec3 g=sign(d)*(dFdx(h)*r+dFdy(h)*s);return normalize(abs(d)*n-g);}`;
  // hs: 手の皮膚なら1。皮膚と布で、つやと細かな目を変える
  function detail(m) {
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float hs;varying float vH;varying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=hs;vR=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vH;varying vec3 vR;${NOISE}`)
        .replace('#include <roughnessmap_fragment>', 'float sk=smoothstep(.4,.6,vH);float roughnessFactor=mix(roughness,.50+.10*bn(vR*260.),sk);')
        .replace('#include <map_fragment>', '#include <map_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb*=mix(mix(.10,.85,step(1.42,vR.y)),.9,smoothstep(.4,.6,vH));') // えりやそでの内側は、暗い布に見せる
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {float px=length(fwidth(vR)),f=1.-smoothstep(.0003,.0010,px);float H=mix(sin(vR.x*5200.+vR.y*4400.)*sin(vR.y*5000.-vR.z*4400.)*.00007,bn(vR*700.)*.00007+bn(vR*330.)*.00010,sk)*f;normal=bBump(-vViewPosition,normal,H);}`);
    }; m.customProgramCacheKey = () => 'rb'; return m;
  }

  let BD; // 形のデータ。models.js が読み込んでから使う
  function build(lite) {
    BD = root.BODYDATA;
    const N = BD.seg.length, bones = [], inv = [], R = {}, G = new T.Group(), id = {};
    const X = V(), Y = V(), Z = V(), M = new T.Matrix4(), S = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), P = V();
    const frame = (out, dir, ref) => { Y.copy(dir).normalize(); Z.crossVectors(ref, Y).normalize(); X.crossVectors(Y, Z); return out.setFromRotationMatrix(M.makeBasis(X, Y, Z)); };
    BD.seg.forEach((n, i) => { id[n] = i; const r = BD.rest[n], a = V(...r[0]), d = V(...r[1]).sub(a); R[n] = { a, len: d.length(), qi: frame(new T.Quaternion(), d, V(...r[2])).invert() }; const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; bones.push(b); inv.push(new T.Matrix4().makeTranslation(-a.x, -a.y, -a.z)); });
    const skel = new T.Skeleton(bones, inv), geo = {}, meshes = {}, mk = (o, f, n) => { const m = new T.MeshStandardMaterial(o); tex(f + '_d.jpg', m, 'map', 1); if (n) tex(f + '_n.jpg', m, 'normalMap'); return m; };
    const mat = { body: detail(mk({ color: 0x1d5c94, roughness: .86, envMapIntensity: .6 }, 'man_body', 1)), head: mk({ color: 0xc08a6a, roughness: .55, envMapIntensity: .65 }, 'man_head', 1),
      sailor: mk({ color: 0x18224a, roughness: .82, envMapIntensity: .6, side: T.DoubleSide }, 'uni_sailor'), leg: mk({ color: 0xcb987c, roughness: .62, envMapIntensity: .6 }, 'uni_leg') };
    mat.body.side = T.DoubleSide; mat.body.shadowSide = T.BackSide;
    for (const k in BD.mesh) {
      const d = BD.mesh[k], g = geo[k] = new T.BufferGeometry(), f3 = (a, q) => { const o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = a[i] / q; return o; };
      g.setAttribute('position', new T.BufferAttribute(f3(dec(d.p, Int16Array), 15000), 3)); g.setAttribute('normal', new T.BufferAttribute(f3(dec(d.nn, Int8Array), 127), 3)); g.setAttribute('uv', new T.BufferAttribute(f3(dec(d.uv, Int16Array), 32767), 2)); g.setAttribute('hs', new T.BufferAttribute(dec(d.h, Uint8Array), 1, true));
      g.setAttribute('skinIndex', new T.BufferAttribute(dec(d.si, Uint8Array), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(dec(d.sw, Uint8Array), 4, true)); g.setIndex(new T.BufferAttribute(dec(d.i, Uint16Array), 1));
      const m = meshes[k] = new T.SkinnedMesh(g, mat[k]); m.bindMode = 'detached'; m.bind(skel, new T.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; G.add(m);
    }

    // スカートとスカーフの先は、布として揺らす
    const skirtM = new T.MeshStandardMaterial({ color: 0x232a44, roughness: .9, envMapIntensity: .55, side: T.DoubleSide }), tailM = new T.MeshStandardMaterial({ color: 0xc41822, roughness: .55, envMapIntensity: .7, side: T.DoubleSide }); tex('uni_skirt.jpg', skirtM, 'map', 1); tex('uni_skirt_n.png', skirtM, 'normalMap'); skirtM.normalScale = new T.Vector2(1, 1);
    let capsule, skirt; const cloths = [], legs = [0, 1].map(() => [V(), V(), V()]), bars = [0, 1, 2, 3].map(i => i % 2 ? { ra: .086, rr: .066 - .086 } : { ra: .124, rr: .096 - .124 }), // bars: 太ももとすねを、太さの変わる棒として見たもの
      setBars = () => bars.forEach((s, i) => { const a = legs[i >> 1][i % 2], b = legs[i >> 1][i % 2 + 1]; s.x = a.x; s.y = a.y; s.z = a.z; s.dx = b.x - a.x; s.dy = b.y - a.y; s.dz = b.z - a.z; s.k = 1 / (s.dx * s.dx + s.dy * s.dy + s.dz * s.dz); }),
       addCloth = (seg, mat, o) => { const a = BD.rest[seg][0], c = Cloth.build({ ...o, rest: o.rest.flatMap(p => [p[0] - a[0], p[1] - a[1], p[2] - a[2]]) }), m = new T.Mesh(c.g, mat); m.matrixAutoUpdate = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; G.add(m); const e = { seg, c, m, wm: new T.Matrix4(), wq: new T.Quaternion(), v: V(), p: V(), ac: V(), on: false }; cloths.push(e); return e; };
    { const RW = 15, CL = 72, pt = []; for (let r = 0; r < RW; r++) { const f = r / (RW - 1), y = 1.01 - f * .50, s = Math.max(0, (1.01 - y) / .50), k = s ** 1.25, rx = .178 + .140 * k, rz = .148 + .140 * k; for (let c = 0; c < CL; c++) { const a = c / CL * Math.PI * 2, pl = (((c / 3) % 1) - .33) * .022 * s; pt.push([Math.sin(a) * (rx + pl), y, .004 - Math.cos(a) * (rz + pl)]); } }
      const seg = capsule = (P, i, a, b, ra, rb) => { const x = P[i], y = P[i + 1], z = P[i + 2], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz))), ex = x - a.x - dx * t, ey = y - a.y - dy * t, ez = z - a.z - dz * t, l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1e-6, r = ra + (rb - ra) * t; if (l < r) { const k = (r - l) / l; P[i] += ex * k; P[i + 1] += ey * k; P[i + 2] += ez * k; } };
      const SN = [], CS = []; for (let c = 0; c < CL; c++) { const a = c / CL * Math.PI * 2; SN.push(Math.sin(a)); CS.push(-Math.cos(a)); }
      // 布は、いつも脚の外側にある。急に脚が動いて裏へ抜けたときも、もとの側(nx,nz の向き)へ戻す
      const out = (P, i, s, nx, nz) => { const x = P[i] - s.x, y = P[i + 1] - s.y, z = P[i + 2] - s.z, q = (x * s.dx + y * s.dy + z * s.dz) * s.k, t = q < 0 ? 0 : q > 1 ? 1 : q, ex = x - s.dx * t, ey = y - s.dy * t, ez = z - s.dz * t, r = s.ra + s.rr * t, l2 = ex * ex + ey * ey + ez * ez, dn = ex * nx + ez * nz, p2 = l2 - dn * dn;
        if (dn < 0) { if (p2 < r * r) { const k = Math.sqrt(r * r - p2) - dn; P[i] += nx * k; P[i + 2] += nz * k; } } else if (l2 < r * r) { const l = Math.sqrt(l2) || 1e-6, k = (r - l) / l; P[i] += ex * k; P[i + 1] += ey * k; P[i + 2] += ez * k; } };
      skirt = addCloth('pelvis', skirtM, { rows: RW, cols: CL, rest: pt, pin: 4, wrap: true, uv: (r, c) => [c, 1 - r], collide: (P, i) => { const c = i / 3 % CL, nx = SN[c], nz = CS[c]; for (let k = 0; k < 4; k++) out(P, i, bars[k], nx, nz); } }); }
    { const K = BD.knot, F = BD.front, fz = y => { for (let i = 1; i < F.length; i++) if (y >= F[i][0]) { const t = (F[i - 1][0] - y) / (F[i - 1][0] - F[i][0]); return F[i - 1][1] + (F[i][1] - F[i - 1][1]) * t; } return F[F.length - 1][1]; }, a0 = BD.rest.sp2[0];
      for (const s of [-1, 1]) { const pt = [], RW = 10, CL = 5; for (let r = 0; r < RW; r++) { const f = r / (RW - 1), y = K[1] - .012 - f * (.178 + s * .008), w = .011 + .025 * Math.min(1, f * 1.5); for (let c = 0; c < CL; c++) { const u = c / (CL - 1) * 2 - 1; pt.push([K[0] + s * (.008 + f * .052) + u * w, y - u * s * .020 * f, Math.min(K[2] + .004, fz(y) - .016) - .004 * Math.cos(u * 1.5) - (s > 0 ? .004 : 0)]); } }
        addCloth('sp2', tailM, { rows: RW, cols: CL, rest: pt, pin: 1, wrap: false, stiff: 1.4, drag: 1.3, uv: (r, c) => [c, 1 - r], collide: (P, i) => { const z = fz(P[i + 1] + a0[1]) - .013 - a0[2]; if (Math.abs(P[i]) < .17 && P[i + 2] > z) P[i + 2] = z; } }); } }
    // 髪: 頭を包む動かない部分と、その下から垂れる2枚の布。頭・首・肩に当たったら外へ押し出す
    const hairM = new T.MeshStandardMaterial({ color: 0x2a1f1a, roughness: .46, envMapIntensity: .9, side: T.DoubleSide, alphaTest: .5 }); tex('uni_hair.jpg', hairM, 'map', 1); tex('uni_hair_a.png', hairM, 'alphaMap'); const GX = !lite && root.Gfx && root.Gfx.on ? root.Gfx : null; if (GX) GX.hair(hairM); // パソコンでは毛すじを描く
    const HC = { n: V(), b: V(), l: V(), r: V() }, hc = V(0, 1.675, -.012).sub(V(...BD.rest.head[0]));
    (BD.hair || []).forEach((h, i) => { const pt = []; for (let k = 0; k < h.p.length; k += 3) pt.push(h.p.slice(k, k + 3)); if (h.top) { const n = h.cols - 1; addCloth('head', hairM, { rows: h.rows, cols: n, rest: pt.filter((_, k) => k % h.cols < n), pin: h.rows, wrap: true, uv: (r, c) => [Math.abs(1 - 2 * c), 1 - r * h.v[Math.round(c * n)]] }).fix = true; return; } const o = i ? .010 : .004;
      const e = addCloth('head', hairM, { rows: h.rows, cols: h.cols, rest: pt, pin: 2, wrap: false, stiff: 1.8, drag: .75, uv: (r, c) => [c, 1 - r], collide: (P, k) => {
        const x = (P[k] - hc.x) / (.084 + o), y = (P[k + 1] - hc.y) / (.125 + o), z = (P[k + 2] - hc.z) / (.100 + o), l = Math.sqrt(x * x + y * y + z * z); if (l < 1 && l > .01) { P[k] = hc.x + x / l * (.084 + o); P[k + 1] = hc.y + y / l * (.125 + o); P[k + 2] = hc.z + z / l * (.100 + o); }
        capsule(P, k, HC.n, HC.b, .070 + o, .066 + o); capsule(P, k, HC.l, HC.r, .062 + o, .062 + o); } }); e.hair = true; });
    // 外れて転がるカツラ。頭を包む部分は形を保ち、長い髪は自分の重さと転がる勢いでなびき、地面にはう
    const wig = () => {
      if (!BD.hair) return null; const C0 = [0, 1.70, -.02], g = new T.Group(), nl = V(), dn = V(), wl = V(), qi = new T.Quaternion(), dome = []; let hgt = 0;
      const mat2 = hairM.clone(); mat2.color.set(0x8a6a55); mat2.envMapIntensity = 1.8; mat2.roughness = .42; mat2.colorWrite = mat2.depthWrite = true; if (GX) GX.hair(mat2); const parts = BD.hair.map(h => { const n = h.top ? h.cols - 1 : h.cols, rest = []; for (let k = 0; k < h.p.length; k += 3) if (k / 3 % h.cols < n) rest.push(h.p[k] - C0[0], h.p[k + 1] - C0[1], h.p[k + 2] - C0[2]); if (h.top) for (let k = 0; k < rest.length; k += 9) dome.push(V(rest[k], rest[k + 1], rest[k + 2]));
        const c = Cloth.build({ rows: h.rows, cols: n, rest, pin: h.top ? h.rows : 2, wrap: !!h.top, stiff: 1.2, drag: .5, uv: h.top ? (r, c) => [Math.abs(1 - 2 * c), 1 - r * h.v[Math.round(c * n)]] : (r, c) => [c, 1 - r], collide: (P, k) => { const d = P[k] * nl.x + P[k + 1] * nl.y + P[k + 2] * nl.z + hgt - .008; if (d < 0) { P[k] -= nl.x * d; P[k + 1] -= nl.y * d; P[k + 2] -= nl.z * d; } } });
        const m = new T.Mesh(c.g, mat2); m.frustumCulled = false; m.receiveShadow = true; g.add(m); return { c, top: h.top }; });
      return { group: g, sync() { for (const k of ['map', 'alphaMap']) if (mat2[k] !== hairM[k]) { mat2[k] = hairM[k]; mat2.needsUpdate = true; } }, reset() { for (const p of parts) p.c.reset(); },
        low(q) { nl.set(0, 1, 0).applyQuaternion(qi.copy(q).invert()); let m = 0; for (const p of dome) m = Math.min(m, p.dot(nl)); return -m; }, // 今の向きで、中心から地面に触れる所までの高さ
        step(dt, t, q, y, acc, vel) { hgt = y; qi.copy(q).invert(); nl.set(0, 1, 0).applyQuaternion(qi); dn.set(-acc.x, -9.81 - acc.y, -acc.z).clampLength(0, 40).applyQuaternion(qi); wl.copy(vel).negate().applyQuaternion(qi); for (const p of parts) if (!p.top) p.c.step(dt, [dn.x, dn.y, dn.z], [wl.x, wl.y, wl.z], t); } };
    };
    const iv = new T.Matrix4(), wv = V(), gv = V(), qv = new T.Quaternion(), sv = V(), LS = ['L', 'R'];
    // env: {t, dt, wind:[x,z]}。体の動きは、骨の位置の変化から求める
    function cloth(J, env) {
      G.updateWorldMatrix(true, false); const dt = Math.min(env.dt, .05);
      for (const e of cloths) {
        const M0 = bones[id[e.seg]].matrixWorld; e.m.matrix.copy(M0); e.m.matrixWorldNeedsUpdate = true; if (e.fix || !(dt > 0)) continue;
        e.wm.multiplyMatrices(G.matrixWorld, M0); e.wm.decompose(wv, qv, sv); qv.invert();
        if (e.on && wv.distanceTo(e.p) < 6) { gv.subVectors(wv, e.p).divideScalar(env.dt); e.ac.lerp(sv.subVectors(gv, e.v).divideScalar(env.dt).clampLength(0, 25), .35); e.v.copy(gv); } else { e.v.set(0, 0, 0); e.ac.set(0, 0, 0); e.on = true; } e.p.copy(wv);
        const f = gv.set(-e.ac.x * .6, -9.81 - e.ac.y * .6, -e.ac.z * .6).applyQuaternion(qv), w = sv.set(env.wind[0] * 1.6 - e.v.x, -e.v.y, env.wind[1] * 1.6 - e.v.z).applyQuaternion(qv);
        if (e.seg === 'pelvis') { iv.copy(M0).invert(); SIDE.forEach((c, i) => { legs[i][0].copy(J[c + '股関節'].p).applyMatrix4(iv); legs[i][1].copy(J[c + 'ひざ'].p).applyMatrix4(iv); legs[i][2].copy(J[c + '足首'].p).applyMatrix4(iv); }); setBars(); }
        if (e.hair) { iv.copy(M0).invert(); HC.n.copy(J['首のつけ根'].p).applyMatrix4(iv); HC.b.copy(J['頭のつけ根'].p).applyMatrix4(iv); HC.l.copy(J['左肩'].p).lerp(J['首のつけ根'].p, .35).applyMatrix4(iv); HC.r.copy(J['右肩'].p).lerp(J['首のつけ根'].p, .35).applyMatrix4(iv); }
        e.c.step(dt, [f.x, f.y, f.z], [w.x, w.y, w.z], env.t, env.few);
      }
    }

    // 1本の骨を、今の位置と向きに置く。長さは今のボーンに合わせて伸ばし縮みさせる
    const put = (n, a, len, q, wide = 1) => { const r = R[n]; bones[id[n]].matrixWorld.compose(a, q, P.set(1, 1, 1)).multiply(S.makeScale(wide, len / r.len, wide)).multiply(M.makeRotationFromQuaternion(r.qi)); };
    const D = V(), q0 = new T.Quaternion(), qa = new T.Quaternion(), qb = new T.Quaternion(), XH = V(), XS = V(), XX = V(), up = V(), fw = V(), A = V(), B = V(), hipM = V(), neckP = V(), ref = V(), headM = new T.Matrix4(), EYE = V(BD.eye[0], BD.eye[1], BD.eye[2] - .012), S0 = R.uarmL.a, HY = R.sp0.a.y, NK = (R.neck.a.y - S0.y) / (S0.y - HY), headAt = V();
    const seg = (n, a, b, r) => { D.subVectors(b, a); const l = D.length(); put(n, a, l, frame(q0, D, r)); };
    // 首から頭まで: 背骨の傾きに首がついていき、頭は水平に近づける
    const Y1 = V(0, 1, 0), HA = R.head.a, NV = V().subVectors(HA, R.neck.a), hu = V(), hx = V(), hz = V(), qn = new T.Quaternion(), nq = new T.Quaternion(), hb = V(), HM = new T.Matrix4();
    const turn = (out, tu, xs, level, pitch) => { hu.copy(tu).lerp(Y1, level).normalize(); hx.copy(xs).addScaledVector(hu, -hu.dot(xs)).normalize(); hz.crossVectors(hx, hu); return out.setFromRotationMatrix(HM.makeBasis(hx, hu, hz)).multiply(nq.setFromAxisAngle(hz.set(1, 0, 0), pitch)); };
    // sh: 両肩の真ん中, hip: 両股関節の真ん中, xs: 肩の向き → 目の位置
    function eyeOf(sh, hip, xs, pitch, out) { const tu = up.subVectors(sh, hip), l = tu.length(); tu.normalize(); turn(qn, tu, xs, .30, pitch * .4); hb.copy(NV).applyQuaternion(qn).add(sh).addScaledVector(tu, NK * l); turn(qn, tu, xs, .60, pitch); return out.copy(EYE).sub(HA).applyQuaternion(qn).add(hb); }
    const RS = [], h0 = R.sp0.a, n0 = R.neck.a; for (let i = 0; i < 6; i++) { const p = i < 5 ? R['sp' + i].a : n0, f = (p.y - h0.y) / (n0.y - h0.y); RS.push({ f, z: p.z - (h0.z + (n0.z - h0.z) * f) }); }
    const sp = RS.map(() => V());

    // J: ボーンの関節, s: 左右それぞれの {pole: ひじの向き, m: 手の行列, knee: ひざの向き, th: 親指の閉じ具合}
    function update(J, s, eye, pitch) {
      const p = n => J[n].p; XH.subVectors(p('右股関節'), p('左股関節')).normalize(); XS.subVectors(p('右肩'), p('左肩')).normalize(); hipM.addVectors(p('右股関節'), p('左股関節')).multiplyScalar(.5);
      A.addVectors(p('右肩'), p('左肩')).multiplyScalar(.5); up.subVectors(A, hipM); const tl = up.length(); up.normalize(); neckP.copy(A).addScaledVector(up, NK * tl); hipM.addScaledVector(up, .004); fw.crossVectors(up, XX.addVectors(XH, XS)).normalize();
      RS.forEach((r, i) => sp[i].lerpVectors(hipM, neckP, r.f).addScaledVector(fw, -r.z));
      const wd = 1; for (let i = 0; i < 5; i++) { XX.lerpVectors(XH, XS, (i + .5) / 5); D.subVectors(sp[i + 1], sp[i]); put('sp' + i, sp[i], D.length(), frame(q0, D, XX), wd); if (!i) put('pelvis', sp[0], R.pelvis.len, q0, wd); }
      // 頭は目の位置に合わせ、首は2本の骨でゆるく曲げてつなぐ
      turn(qa, up, XS, .60, pitch); headM.compose(headAt.copy(EYE).applyQuaternion(qa).negate().add(eye), qa, P.set(1, 1, 1)); bones[id.head].matrixWorld.copy(headM).multiply(M.makeTranslation(HA.x, HA.y, HA.z)); B.copy(HA).applyMatrix4(headM);
      const nl = B.distanceTo(neckP); hb.copy(neckP).addScaledVector(up, nl * .5).multiplyScalar(.5).addScaledVector(neckP, .25).addScaledVector(B, .25); XX.setFromMatrixColumn(headM, 0).add(XS).normalize(); seg('neck', neckP, hb, XS); seg('neck2', hb, B, XX);
      J['首のつけ根'].p.copy(neckP); J['首'].p.copy(hb); J['頭のつけ根'].p.copy(B); J['頭のてっぺん'].p.set(0, 1.805, .005).applyMatrix4(headM); J['あご'].p.set(0, 1.578, -.108).applyMatrix4(headM); J.neckLen = nl;
      SIDE.forEach((c, i) => {
        const e = i ? 'R' : 'L', k = i ? 1 : -1, u = s[i], sh = p(c + '肩'), el = p(c + 'ひじ'), wr = p(c + '手首'), me = u.m.elements, side = A.set(me[4], me[5], me[6]).normalize();
        seg('clav' + e, neckP, sh, fw); D.subVectors(wr, sh).normalize(); ref.copy(u.pole).addScaledVector(D, -u.pole.dot(D)).normalize(); seg('uarm' + e, sh, el, ref);
        D.subVectors(wr, el); const l = D.length(), f1 = R['farm1' + e], f2 = R['farm2' + e]; frame(qa, D, ref).multiply(f1.qi); frame(qb, D, side).multiply(f2.qi); if (qa.dot(qb) < 0) qb.set(-qb.x, -qb.y, -qb.z, -qb.w); u.twist = 2 * Math.acos(Math.min(1, Math.abs(qa.dot(qb)))) * 57.3;
        for (const [f, t, r] of [['farm1', .28, f1], ['farm2', .82, f2]]) put(f + e, el, l, q0.slerpQuaternions(qa, qb, t).multiply(Q.copy(r.qi).invert()));
        const kn = FN.map(n => p(c + n + 'つけ根')); D.subVectors(kn[1], wr); put('hand' + e, wr, D.length(), frame(q0, D, side));
        FN.forEach((n, j) => { const a = [kn[j], p(c + n + '第2関節'), p(c + n + '第1関節'), p(c + n + '先')]; for (let q = 0; q < 3; q++) { D.subVectors(a[q + 1], a[q]); const len = D.length() + (q > 1 ? .0055 : 0); /* 指先は、骨の先にも肉がある */ put('f' + (j + 2) + (q + 1) + e, a[q], len, frame(q0, D, side)); } });
        const t = ['手首側の関節', 'つけ根', '第1関節', '先'].map(n => p(c + '親指' + n)); // 親指は、握るほど指の腹が支柱のほうへ回る
        [[-.93, -.30, 0], [-.72, -.62, 0], [-.52, -.78, -.19]].forEach((g, q) => { const h = u.th[q]; ref.set((-.57 + (g[0] + .57) * h) * k, .39 + (g[1] - .39) * h, .57 + (g[2] - .57) * h).transformDirection(u.m); D.subVectors(t[q + 1], t[q]); const len = D.length() + (q > 1 ? .0055 : 0); put('t' + (q + 1) + e, t[q], len, frame(q0, D, ref)); });
        const hp = p(c + '股関節'), ne = p(c + 'ひざ'), an = p(c + '足首'); seg('thigh' + e, hp, ne, u.knee); seg('shin' + e, ne, an, u.knee); seg('lthigh' + e, hp, ne, u.knee); seg('lshin' + e, ne, an, u.knee); const bt = p(c + '足指のつけ根'); XX.set(1, 0, 0).lerp(XH, .7); seg('foot' + e, an, bt, XX); seg('lfoot' + e, an, bt, XX); seg('toe' + e, bt, p(c + 'つま先'), XX);
      });
    }
    // 1人称では頭を描かず、体に落ちる影だけ残す
    const heads = [mat.head, hairM];
    const show = v => { for (const m of heads) { m.colorWrite = m.depthWrite = v; } };
    // 地面に落とす影の形だけを描くための、同じ骨で動く写し
    const sil = new T.Scene(), sg = new T.Group(), sm = new T.MeshBasicMaterial({ color: 0xffffff }); sil.add(sg); sg.matrixAutoUpdate = false; for (const k in geo) { const m = new T.SkinnedMesh(geo[k], sm); m.bindMode = 'detached'; m.bind(skel, new T.Matrix4()); m.frustumCulled = false; sg.add(m); } sm.side = T.DoubleSide; const sc = cloths.map(e => { const m = new T.Mesh(e.c.g, sm); m.matrixAutoUpdate = false; m.matrix = e.m.matrix; m.frustumCulled = false; sg.add(m); return m; });
    return { group: G, skirt, pelvisM: () => bones[id.pelvis].matrixWorld, resetCloth() { for (const e of cloths) { e.c.reset(); e.on = false; } }, cloth, update, eyeOf, headM, show, meshes, sil, wig, bald(v) { for (const e of cloths) if (e.m.material === hairM) e.m.visible = !v; }, silSync(m) { sg.matrix.copy(m); sg.matrixWorldNeedsUpdate = true; for (const m of sc) m.matrixWorldNeedsUpdate = true; }, count: Object.values(geo).reduce((a, g) => a + g.index.count / 3, 0) };
  }
  root.Body = { build };
})(globalThis);

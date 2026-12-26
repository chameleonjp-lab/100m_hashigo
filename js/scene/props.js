// 地面に置く物。すべて実寸(m)。車・人・自転車・道具・球技のゴールなど、大きさを見くらべる手がかりになる。
(root => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  // 色つきの部品を1つの形にまとめる
  class Parts {
    constructor(cap = 3) { this.cap = cap; /* 棒の先の丸みの細かさ */ this.p = []; this.n = []; this.c = []; }
    add(g, color) { if (!g.attributes.normal) g.computeVertexNormals(); const q = g.index ? g.toNonIndexed() : g, c = new T.Color(color); this.p.push(...q.attributes.position.array); this.n.push(...q.attributes.normal.array); for (let i = 0; i < q.attributes.position.count; i++) this.c.push(c.r, c.g, c.b); return this; }
    box(x, y, z, w, h, d, c, ry = 0, rx = 0) { const g = new T.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); return this.add(g.translate(x, y, z), c); }
    bar(a, b, r, c, seg = 8) { const A = V(...a), d = V(...b).sub(A), l = d.length(), g = new T.CapsuleGeometry(r, l, this.cap, seg); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); return this.add(g.translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2), c); }
    done() { const g = new T.BufferGeometry(); for (const [k, a] of [['position', this.p], ['normal', this.n], ['color', this.c]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); return g; }
  }

  // 車体: 前後に並べた断面 [z, 半幅, 下端, 肩の高さ, 上端, 屋根の半幅] をつなぐ。前は z+
  function shell(st) {
    const body = { p: [], i: [] }, glass = { p: [], i: [] };
    const ring = s => { const [z, hw, yb, ys, yr, rw] = s; return [[hw * .93, yb], [hw, yb + (ys - yb) * .30], [hw, ys - .10], [hw * .955, ys], [rw, yr - .02], [rw * .55, yr + .015], [0, yr + .022]].map(([x, y]) => [x, y, z]); };
    const R = st.map(ring), cab = s => s[4] > s[3] + .12;
    for (const sg of [-1, 1]) for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < 6; j++) {
      const a = st[i], b = st[i + 1], steep = Math.abs(b[4] - a[4]) / (b[0] - a[0]) > .32, g = (j === 3 && (cab(a) || cab(b))) || (j >= 4 && steep && (cab(a) || cab(b))), o = g ? glass : body, k = o.p.length / 3;
      for (const q of [R[i][j], R[i][j + 1], R[i + 1][j], R[i + 1][j + 1]]) o.p.push(q[0] * sg, q[1], q[2]);
      sg > 0 ? o.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) : o.i.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    for (const e of [0, st.length - 1]) for (const sg of [-1, 1]) for (let j = 0; j < 6; j++) { const o = body, k = o.p.length / 3, r = R[e]; for (const q of [[0, r[0][1], r[0][2]], r[j], r[j + 1]]) o.p.push(q[0] * sg, q[1], q[2]); (sg > 0) === (e > 0) ? o.i.push(k, k + 1, k + 2) : o.i.push(k, k + 2, k + 1); }
    const make = o => { // 同じ位置の点の向きをならして、面をなめらかに見せる
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setIndex(o.i); g.computeVertexNormals(); const n = g.attributes.normal, m = new Map(), key = i => [0, 1, 2].map(j => Math.round(o.p[i * 3 + j] * 500)).join();
      for (let i = 0; i < n.count; i++) { const k = key(i), v = m.get(k) || m.set(k, []).get(k); v.push(V(n.getX(i), n.getY(i), n.getZ(i))); }
      const src = Array.from({ length: n.count }, (_, i) => V(n.getX(i), n.getY(i), n.getZ(i))); for (let i = 0; i < n.count; i++) { const s = V(0, 0, 0); for (const v of m.get(key(i))) if (v.dot(src[i]) > .60) s.add(v); s.normalize(); n.setXYZ(i, s.x, s.y, s.z); } return g; };
    return [make(body), make(glass)];
  }
  const CARS = {
    kei: { len: 3.4, w: 1.48, ax: 1.22, st: [[-1.70, .66, .40, .88, .90, .56], [-1.64, .71, .28, .96, 1.02, .58], [-1.42, .73, .24, .98, 1.60, .58], [-.9, .74, .22, .98, 1.65, .60], [0, .74, .22, .96, 1.65, .60], [.42, .74, .22, .95, 1.58, .58], [1.12, .73, .23, .94, .97, .60], [1.52, .71, .25, .84, .86, .56], [1.68, .62, .36, .64, .66, .48]] },
    hatch: { len: 4.0, w: 1.69, ax: 1.28, st: [[-2.0, .72, .42, .84, .86, .60], [-1.93, .80, .28, .93, .97, .66], [-1.52, .84, .23, .95, 1.42, .60], [-.9, .845, .21, .94, 1.50, .63], [-.1, .845, .21, .92, 1.50, .63], [.26, .845, .21, .91, 1.44, .61], [1.10, .84, .22, .90, .94, .68], [1.72, .80, .25, .78, .80, .62], [1.97, .66, .36, .62, .64, .50]] },
    sedan: { len: 4.6, w: 1.75, ax: 1.38, st: [[-2.3, .76, .42, .86, .88, .62], [-2.2, .84, .28, .95, .97, .70], [-1.62, .87, .23, .97, 1.00, .70], [-1.02, .875, .21, .95, 1.38, .60], [-.35, .875, .21, .93, 1.45, .62], [.18, .875, .21, .92, 1.40, .60], [1.02, .87, .22, .90, .94, .70], [1.92, .83, .25, .77, .79, .64], [2.28, .68, .36, .60, .62, .50]] },
    van: { len: 4.7, w: 1.70, ax: 1.42, st: [[-2.35, .78, .40, 1.00, 1.02, .66], [-2.29, .83, .28, 1.04, 1.12, .70], [-2.10, .845, .23, 1.05, 1.82, .70], [-1.2, .85, .21, 1.04, 1.86, .72], [.3, .85, .21, 1.02, 1.86, .72], [.85, .85, .21, 1.00, 1.76, .69], [1.62, .84, .22, .99, 1.05, .70], [2.12, .81, .25, .88, .90, .64], [2.33, .70, .36, .66, .68, .54]] },
  };
  function trim(P, c, glass) { // 窓・タイヤ・ライト・ナンバー
    const h = c.len / 2, w = c.w / 2, r = c.len < 3.6 ? .27 : .315; if (glass) P.add(glass, '#0a1016');
    for (const s of [-1, 1]) for (const z of [-c.ax, c.ax]) { const x = s * (w - .10); P.add(new T.CylinderGeometry(r + .05, r + .05, .20, 20).rotateZ(Math.PI / 2).translate(s * (w - .098), r + .02, z), '#050607').add(new T.CylinderGeometry(r, r, .205, 22).rotateZ(Math.PI / 2).translate(x + s * .012, r, z), '#101113').add(new T.CylinderGeometry(r * .64, r * .64, .212, 14).rotateZ(Math.PI / 2).translate(x + s * .014, r, z), '#7d8286'); }
    const hy = c.len < 3.6 ? .74 : .68; for (const s of [-1, 1]) { P.box(s * w * .74, hy, h - .10, .34, .13, .16, '#dfe6ea', s * .28); P.box(s * w * .84, hy + .12, -h + .06, .22, .20, .12, '#7a0a0c', -s * .2); P.box(s * (w + .08), hy + .27, h * .34, .16, .11, .10, '#15171a'); }
    P.box(0, .48, h - .03, w * 1.1, .16, .08, '#121416').box(0, .52, h + .015, .33, .165, .01, '#eceee9').box(0, .66, -h - .005, .33, .165, .01, '#eceee9').box(0, .32, -h + .05, w * 1.5, .10, .08, '#191b1d'); return P;
  }
  function car(kind) { const c = CARS[kind], [b, g] = shell(c.st); return [b, trim(new Parts(), c, g).done()]; }
  function truck() { // 軽トラック。全長3.4m、幅1.48m、高さ1.78m
    const [b, g] = shell([[.42, .72, .42, 1.02, 1.74, .60], [.50, .735, .34, 1.02, 1.78, .63], [1.02, .735, .32, 1.02, 1.77, .63], [1.55, .735, .32, .98, 1.02, .64], [1.69, .70, .36, .82, .84, .58]]), P = new Parts(); P.add(b, '#fff');
    P.box(0, .66, -.66, 1.42, .06, 2.02, '#cfd3d4'); for (const s of [-1, 1]) P.box(s * .70, .82, -.66, .035, .30, 2.02, '#fff'); P.box(0, .82, -1.66, 1.42, .30, .035, '#fff').box(0, 1.10, .33, 1.38, .86, .035, '#fff');
    const Q = trim(new Parts(), { len: 3.4, w: 1.48, ax: 1.02 }, g); Q.box(0, .52, -.5, .9, .14, 2.3, '#1b1d1f').box(-.3, .80, -.9, .55, .22, .8, '#2f6fae').box(.35, .78, -.3, .42, .18, .42, '#c8462a').box(.32, .76, -1.2, .5, .14, .36, '#caa15a'); for (let i = 0; i < 3; i++) Q.box(-.55 + i * .09, .74, -.7, .07, .07, 1.9, '#b98f58');
    return [P.done(), Q.done()];
  }

  // 人。身長1.72m前後。上着だけ別にして、1人ずつ色を変える
  function person({ hat = 'hair', pants = '#39424c', stride = .1, crouch = 0, arm = .15, vest = 0, hold = 0 }, lo) {
    const e = (a, b) => lo ? b : a; // 細かい版, 粗い版
    const top = new Parts(e(3, 1)), P = new Parts(e(3, 1)), hip = .92 - crouch * .30, sh = 1.40 - crouch * .42, lean = -crouch * .30, skin = '#b98a68';
    for (const s of [-1, 1]) { const f = s * stride, x = s * .095, kn = [x * 1.15 + s * crouch * .12, .50 - crouch * .06, -.05 - f * .5 - crouch * .24], an = [x * 1.1 + s * crouch * .14, .09, -f + (f < 0 ? -.02 : .04)];
      P.bar([x, hip, 0], kn, .082, pants, e(10, 6)).bar(kn, an, .058, pants, e(10, 6)).box(an[0], .045, an[2] - .055, .10, .08, .27, '#22211f');
      const S = [s * .20, sh - .02, lean], el = [s * (.25 + crouch * .03), sh - .28, lean + f * arm * 2 - crouch * .1], ha = hold ? [s * .10, sh - .30, lean - .36] : [s * .23, sh - .50 + crouch * .1, lean + f * arm * 3.4 - .06 - crouch * .22];
      top.bar(S, el, .052, '#fff', e(8, 6)); P.bar(el, ha, .038, skin, e(8, 5)).add(new T.SphereGeometry(.047, e(8, 5), e(6, 4)).translate(...ha), skin); }
    const g = new T.CapsuleGeometry(.155, sh - hip - .13, e(5, 3), e(14, 10)).scale(1.18, 1, .72); if (lean) g.rotateX(-crouch * .5); top.add(g.translate(0, (sh + hip) / 2 + .01, lean / 2), '#fff'); P.bar([0, hip + .02, 0], [0, hip - .03, 0], .135, pants, 12);
    if (vest) for (const y of [.06, .20]) P.add(new T.CylinderGeometry(.196, .196, .045, 16, 1, true).scale(1, 1, .73).translate(0, hip + .12 + y, lean / 2), '#e8f03a');
    const hy = sh + .20, hz = lean - .015; P.bar([0, sh + .02, lean], [0, sh + .10, lean], .050, skin).add(new T.SphereGeometry(.098, e(14, 9), e(12, 7)).scale(.88, 1.12, 1.02).translate(0, hy, hz), skin);
    if (hat === 'hair') P.add(new T.SphereGeometry(.108, e(14, 9), e(10, 6), 0, 6.2832, 0, 1.75).scale(.92, 1.08, 1.05).rotateX(.35).translate(0, hy + .012, hz + .012), '#1b1714');
    else { const c = hat; P.add(new T.SphereGeometry(vest ? .135 : .112, e(16, 10), e(10, 6), 0, 6.2832, 0, 1.55).translate(0, hy + .03, hz), c); P.add(new T.CylinderGeometry(vest ? .15 : .085, vest ? .15 : .085, .012, e(16, 10)).scale(1, 1, 1.12).translate(0, hy + .035, hz - (vest ? .015 : .11)), c); }
    return [top.done(), P.done()];
  }
  function bike() { const P = new Parts(), t = z => P.add(new T.TorusGeometry(.325, .018, 6, 28).rotateY(Math.PI / 2).translate(0, .335, z), '#141516'); t(-.52); t(.52); const b = (a, c, k = '#fff', r = .016) => P.bar(a, c, r, k, 6);
    b([0, .335, .52], [0, .36, .08]); b([0, .36, .08], [0, .82, .20]); b([0, .36, .08], [0, .80, -.34]); b([0, .74, .17], [0, .82, -.34]); b([0, .335, -.52], [0, .92, -.30]); b([0, .335, .52], [0, .74, .18]); b([-.26, .96, -.24], [.26, .96, -.24], '#222'); P.box(0, .88, .22, .13, .06, .25, '#1a1a1a').box(0, .80, -.50, .32, .22, .26, '#8d9296'); return P.done(); }
  function bench() { const P = new Parts(); for (let i = 0; i < 4; i++) P.box(0, .42, -.18 + i * .12, 1.5, .035, .10, '#8d6a45'); for (let i = 0; i < 2; i++) P.box(0, .62 + i * .16, .24 + i * .03, 1.5, .10, .03, '#8d6a45'); for (const s of [-1, 1]) P.box(s * .62, .21, 0, .06, .42, .40, '#4a4e50').box(s * .62, .62, .25, .05, .42, .04, '#4a4e50'); return P.done(); }
  function goal() { const P = new Parts(), b = (a, c, r = .06) => P.bar(a, c, r, '#f4f4f1', 8); b([-3.66, 0, 0], [-3.66, 2.44, 0]); b([3.66, 0, 0], [3.66, 2.44, 0]); b([-3.66, 2.44, 0], [3.66, 2.44, 0]); for (const s of [-1, 1]) { b([s * 3.66, 2.44, 0], [s * 3.66, 0, 1.8], .03); b([s * 3.66, 0, 0], [s * 3.66, 0, 1.8], .03); } b([-3.66, .02, 1.8], [3.66, .02, 1.8], .03); for (let i = 1; i < 15; i++) P.bar([-3.66 + i * .488, 2.44, 0], [-3.66 + i * .488, 0, 1.8], .006, '#d9dcda', 3); return P.done(); }
  function lamp() { return new Parts().bar([0, 0, 0], [0, 5, 0], .06, '#8b9092').box(0, 5.05, -.45, .22, .10, 1.0, '#c9cdcf').box(0, .15, 0, .35, .30, .35, '#9b9a94').done(); }
  function pallet() { const P = new Parts(); for (let i = 0; i < 7; i++) P.box(0, .13, -.48 + i * .16, 1.1, .022, .12, '#a98358'); for (const x of [-.5, 0, .5]) P.box(x, .06, 0, .09, .10, 1.1, '#8b6a45'); return P.done(); }
  function cone() { const P = new Parts(); P.box(0, .02, 0, .38, .04, .38, '#d8421a').add(new T.CylinderGeometry(.028, .135, .66, 18).translate(0, .37, 0), '#ee4d1c').add(new T.CylinderGeometry(.066, .092, .15, 18).translate(0, .42, 0), '#f3f3ee').add(new T.CylinderGeometry(.036, .046, .06, 18).translate(0, .62, 0), '#f3f3ee'); return P.done(); }

  // すべて置く。lite: スマートフォン用に、人の丸みを粗くする。影は、太陽の向きに地面へつぶした形で描く(遠くまで届く影の地図では、人や車の影がぼやけるため)
  function build(sc, { inst, std, SUN, rr, pick, path, field, LOT, lite }) {
    const shadow = new T.Group(); shadow.matrixAutoUpdate = false; const y0 = .045; shadow.matrix.set(1, -SUN.x / SUN.y, 0, SUN.x / SUN.y * y0, 0, 0, 0, y0, 0, -SUN.z / SUN.y, 1, SUN.z / SUN.y * y0, 0, 0, 0, 1); shadow.matrixWorldNeedsUpdate = true; sc.add(shadow);
    const sm = new T.MeshBasicMaterial({ color: 0x070b10, transparent: true, opacity: .60, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp });
    const paint = std({ roughness: .28, metalness: .15, envMapIntensity: 1, side: T.DoubleSide }), part = std({ vertexColors: true, roughness: .30, envMapIntensity: .9, side: T.DoubleSide }), cloth = std({ vertexColors: true, roughness: .85, side: T.DoubleSide });
    const put = (g, m, list, shade = true) => { if (!list.length) return; const q = inst(g, m, list, false); sc.add(q); if (shade) { const s = new T.InstancedMesh(g, sm, list.length); s.instanceMatrix = q.instanceMatrix; s.frustumCulled = false; s.renderOrder = 2; shadow.add(s); } return q; };
    const at = (x, z, a = 0, c = '#fff', k = 1) => [x, 0, z, k, k, k, a, c];

    // 駐車場。1台分は幅2.5m、奥行き5m
    const lists = { kei: [], hatch: [], sedan: [], van: [] }, col = ['#eceeee', '#eceeee', '#d3d6d8', '#a9aeb2', '#1b1d20', '#1b1d20', '#5d646b', '#7e1a20', '#1f3b66', '#b9b39f', '#3f5a4c'], lines = [], stops = [];
    for (const [row, dir] of [[LOT.z, 1], [LOT.z + LOT.d - 5, -1]]) { const n = Math.floor((LOT.w - 2) / 2.5), x0 = LOT.x + (LOT.w - n * 2.5) / 2;
      for (let i = 0; i <= n; i++) lines.push([x0 + i * 2.5, .03, row + 2.5, .12, .012, 5, 0, '#e9e9e3']);
      for (let i = 0; i < n; i++) { const x = x0 + 1.25 + i * 2.5, back = dir > 0 ? row + .75 : row + 4.25; for (const s of [-.45, .45]) stops.push([x + s, .06, back, .55, .11, .15, 0, '#c9c7bf']);
        if (rr(0, 1) < .62) { const k = pick(['kei', 'kei', 'hatch', 'hatch', 'sedan', 'van', 'van']), out = rr(0, 1) < .72 ? 0 : Math.PI; lists[k].push(at(x + rr(-.12, .12), row + 2.5 + dir * rr(-.05, .25), (dir > 0 ? 0 : Math.PI) + out + rr(-.03, .03), pick(col))); } } }
    lists.hatch.push(at(LOT.x + 21, LOT.z + LOT.d / 2 + 1.6, Math.PI / 2, '#a9aeb2')); lists.kei.push(at(-18, 19.5, 1.25, '#eceeee'));
    const rides = []; for (const k in lists) { const [b, t] = car(k), l = lists[k]; rides.push({ c: CARS[k], l, b, t, m: [put(b, paint, l), put(t, part, l, false)] }); }
    { const [b, t] = truck(), l = [at(12, 7, .5, '#f2f4f4')], m = std({ vertexColors: true, roughness: .32, side: T.DoubleSide }); put(b, m, l); put(t, part, l); }
    const box = new T.BoxGeometry(1, 1, 1), flat = std({ roughness: .9 }); put(box, flat, lines, false); put(box, flat, stops);
    const curb = [], C = (x, z, w, d) => curb.push([x, .07, z, w, .16, d, 0, '#bdbbb2']); C(LOT.x + LOT.w / 2, LOT.z - .08, LOT.w, .16); C(LOT.x + LOT.w / 2, LOT.z + LOT.d + .08, LOT.w, .16); C(LOT.x + LOT.w + .08, LOT.z + LOT.d / 2, .16, LOT.d); C(LOT.x - .08, LOT.z + 7, .16, 14); C(LOT.x - .08, LOT.z + LOT.d - 7, .16, 14); put(box, flat, curb);
    put(lamp(), cloth, [at(LOT.x - .8, LOT.z - .6, -2.3), at(LOT.x + LOT.w + .8, LOT.z - .6, 2.3), at(LOT.x - .8, LOT.z + LOT.d + .6, -.8), at(LOT.x + LOT.w + .8, LOT.z + LOT.d + .6, .8)]);

    // 人
    const who = { field: [{ hat: '#1c2c55', pants: '#e6e4dc', crouch: .55, stride: .12 }, []], stand: [{ hat: '#1c2c55', pants: '#e6e4dc', stride: .06 }, []], walk: [{ pants: '#2e3c55', stride: .30, arm: .32 }, []], still: [{ pants: '#57524a', stride: .05 }, []], run: [{ pants: '#20242a', stride: .46, arm: .40 }, []] };
    const P = (k, x, z, a, c) => who[k][1].push(at(x, z, a, c, rr(.94, 1.05))), face = (x, z, tx, tz) => Math.atan2(x - tx, z - tz); // 顔は z- 向き
    { // はしごの下の作業員。落ちていくときに近くで見えるので、写真をもとにした細かいモデルを使う
      const dec = (b, C) => { if (typeof b !== 'string') return b; const a = atob(b), u = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) u[i] = a.charCodeAt(i); return new C(u.buffer); }, fl = (a, q) => Float32Array.from(a, v => v / q), LD = new T.TextureLoader();
      const spot = { m101: [[2.6, -3.2]], m103: [[-2.4, -2.6], [1.4, 5.4]], f101: [[4.6, -.4]], m102: [[-3.6, 2.4], [8.9, 4.2]] };
      for (const w in spot) { if (!root.CREWDATA) break; const d = root.CREWDATA[w], g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(fl(dec(d.p, Int16Array), 15000), 3)); g.setAttribute('normal', new T.BufferAttribute(fl(dec(d.nn, Int8Array), 127), 3)); g.setAttribute('uv', new T.BufferAttribute(fl(dec(d.uv, Int16Array), 32767), 2)); g.setIndex(new T.BufferAttribute(dec(d.i, Uint16Array), 1));
        const m = new T.MeshStandardMaterial({ color: 0x6b7a86, roughness: .82, envMapIntensity: .6 }); LD.load(`assets/textures/character/crew_${w}.jpg`, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; m.map = t; m.color.set(0xffffff); m.needsUpdate = true; }); put(g, m, spot[w].map(([x, z], i) => at(x, z, face(x, z, 0, 0) + (i ? .5 : 0)))); } }
    const f = (k, x, z, c = '#f1f0ea') => { const [X, Z] = field(x, z), [hx, hz] = field(0, -1); P(k, X, Z, face(X, Z, hx, hz), c); };
    f('stand', 0, -18.4); f('field', 0, 1.6, '#2b2d30'); f('stand', -1.0, -.2, '#a22a2a'); f('stand', .5, 3.0, '#23354f'); for (const [x, z] of [[17, -22], [9, -35], [-10, -34], [-18, -22], [-40, -60], [2, -78], [41, -58]]) f('field', x, z); f('stand', 22, -17, '#a22a2a'); f('stand', -22, -16, '#a22a2a'); for (let i = 0; i < 7; i++) f(i % 3 ? 'still' : 'stand', -13 - i * 1.3, 2.5 - i * 1.0, i % 2 ? '#a22a2a' : '#3f4a5c');
    for (let i = 0; i < 20; i++) { const x = 112 + rr(-28, 28), z = -78 + rr(-44, 44); P(i % 3 ? 'run' : 'stand', x, z, rr(0, 6.28), i % 2 ? '#2458b8' : '#e8d22e'); }
    const rider = [], bk = []; for (let i = 0; i < 17; i++) { const t = .42 + rr(0, .56), [x, z, a] = path(t), s = i % 2 ? .8 : -.8, X = x + Math.cos(a) * s, Z = z - Math.sin(a) * s, d = a + (i % 2 ? 0 : Math.PI); if (Math.hypot(X, Z) < 9) continue; if (i % 5 === 0) { bk.push(at(X, Z, d, pick(['#c23b2e', '#2d6fb0', '#e8e8e4', '#3a7a4c']))); rider.push([X, .20, Z, 1, 1, 1, d, pick(['#e8d22e', '#d8553a', '#f1f0ea'])]); } else P(i % 4 === 1 ? 'run' : 'walk', X, Z, d, pick(['#c8413a', '#f1f0ea', '#3b6ea8', '#7a9a5a', '#e2b13c', '#5b4a78', '#22262c'])); }
    for (let i = 0; i < 9; i++) P(i % 2 ? 'still' : 'walk', LOT.x + rr(3, LOT.w - 3), LOT.z + LOT.d / 2 + rr(-7, 7), rr(0, 6.28), pick(['#c8413a', '#f1f0ea', '#3b6ea8', '#e2b13c', '#22262c']));
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + .3; P('still', -24 + Math.cos(a) * 1.7, 24 + Math.sin(a) * 2.2, -a + Math.PI / 2 + Math.PI, pick(['#c8413a', '#f1f0ea', '#e2b13c', '#5b8bc0'])); }
    const folk = []; for (const k in who) { const [a, b] = person(who[k][0], lite), l = who[k][1]; if (l.length) for (const m of [put(a, cloth, l), put(b, cloth, l.map(q => [...q.slice(0, 7), '#fff']))]) { folk.push({ m, l, all: m.instanceMatrix.array.slice() }); } }
    // 落ちてくる所の近くにいた人は、よけたことにする
    const away = (x, z, r) => { for (const { m, l, all } of folk) { const a = m.instanceMatrix.array; a.set(all); l.forEach((q, i) => { if (Math.hypot(q[0] - x, q[2] - z) < r) a.fill(0, i * 16, i * 16 + 15); }); m.instanceMatrix.needsUpdate = true; } };
    { const [a, b] = person({ pants: '#2a2e35', crouch: .75, stride: .16, hold: 1 }, lite); put(a, cloth, rider); put(b, cloth, rider.map(q => [...q.slice(0, 7), '#fff'])); }
    for (let i = 0; i < 8; i++) bk.push(at(LOT.x - 3.5, LOT.z + 2 + i * .7, Math.PI / 2 + rr(-.1, .1), pick(['#c23b2e', '#2d6fb0', '#e8e8e4', '#777c80']))); put(bike(), part, bk);

    // 道具と設備
    put(cone(), cloth, Array.from({ length: 12 }, (_, i) => at(Math.cos(i / 12 * 6.283) * 6, Math.sin(i / 12 * 6.283) * 6, i)));
    put(pallet(), cloth, [at(-4.8, -5.6, .3), [-4.8, .15, -5.6, 1, 1, 1, .33, '#fff'], at(-6.2, -4.7, .9)]);
    const seats = [...[[-13, 9.5], [-19, 6.5], [20, .5], [44, -30]].map(([x, z], i) => at(x, z, [0, .2, -.6, -1.4][i]))]; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [x, z] = field(s * (13 + i * 2.2), 4 - i * 2.2); seats.push(at(x, z, s * .78 - .12)); } put(bench(), cloth, seats);
    { const c = Math.cos(.05), s = Math.sin(.05), g = z => [112 - z * s, -78 + z * c]; const [a, b] = g(-50), [d, e] = g(50); put(goal(), cloth, [at(a, b, Math.PI - .05), at(d, e, -.05)]); }
    // ブルーシート(3.6×5.4m)・道具箱・丸めたロープ・予備の脚立
    const kit = new Parts(); kit.box(-24, .05, 24, 3.6, .012, 5.4, '#1f6fd0', .2).box(5.6, .05, -5.2, 1.8, .012, 2.7, '#1f6fd0', -.5); for (const [x, z, c, a] of [[5.2, -5.5, '#c23b2e', .3], [6.0, -5.0, '#3d4347', -.6], [5.5, -4.4, '#e0b21c', .1]]) kit.box(x, .19, z, .55, .26, .28, c, a);
    for (let i = 0; i < 4; i++) kit.add(new T.TorusGeometry(.26 - i * .008, .012, 6, 28).rotateX(Math.PI / 2).translate(3.2, .06 + i * .022, 3.6), '#e6dfc8'); for (const s of [-1, 1]) kit.bar([-7.2 + s * .2, .10, -1.2], [-7.2 + s * .2, .10, 2.4], .03, '#b9bec1'); for (let i = 0; i < 12; i++) kit.bar([-7.4, .10, -1.05 + i * .3], [-7.0, .10, -1.05 + i * .3], .016, '#b9bec1', 6);
    put(kit.done(), cloth, [at(0, 0)]);
    // 車の屋根の高さ。車の上でなければ null
    const rideAt = (x, z) => { for (const r of rides) for (let i = 0; i < r.l.length; i++) { const q = r.l[i], dx = x - q[0], dz = z - q[2]; if (dx * dx + dz * dz > 7) continue; const c = Math.cos(q[6]), s = Math.sin(q[6]), u = dx * c - dz * s, v = dx * s + dz * c, S = r.c.st; if (Math.abs(u) > r.c.w / 2 || Math.abs(v) > r.c.len / 2) continue; let j = 0; while (j < S.length - 2 && S[j + 1][0] < v) j++; const t = (v - S[j][0]) / (S[j + 1][0] - S[j][0]); return { r, i, u, v, y: S[j][4] + (S[j + 1][4] - S[j][4]) * t }; } return null; };
    // 落ちた所の屋根をへこませる。その1台だけ、形を写して作り直す
    let wreck = null; const mend = () => { if (!wreck) return; for (const m of wreck.g) { sc.remove(m); m.geometry.dispose(); } wreck.r.m[0].instanceMatrix.array.set(wreck.a, wreck.i * 16); wreck.r.m[1].instanceMatrix.array.set(wreck.a, wreck.i * 16); for (const m of wreck.r.m) m.instanceMatrix.needsUpdate = true; wreck = null; };
    const dent = h => { mend(); const { r, i, u, v } = h, M = new T.Matrix4(), col = new T.Color(); r.m[0].getMatrixAt(i, M); r.m[0].getColorAt(i, col); const a = M.toArray(), g = [r.b, r.t].map((b, k) => { const q = b.clone(), p = q.attributes.position; for (let n = 0; n < p.count; n++) { const x = p.getX(n), y = p.getY(n), z = p.getZ(n), d = Math.hypot((x - u) / .62, (z - v) / .85), f = Math.max(0, Math.min(1, (y - .72) / .5)), w = Math.exp(-d * d), e = Math.exp(-((d - 1.25) ** 2) * 5); p.setXYZ(n, x + Math.sign(x) * f * (.10 * w + .03 * e), y - f * (.46 * w + .10 * Math.exp(-d * .9)) + .025 * f * Math.sin(x * 23 + z * 17) * (w + e), z); } q.computeVertexNormals(); const mt = (k ? part : paint).clone(); if (!k) mt.color.copy(col); const m = new T.Mesh(q, mt); m.applyMatrix4(M); m.receiveShadow = true; sc.add(m); return m; }); wreck = { g, r, i, a }; for (const m of r.m) { m.instanceMatrix.array.fill(0, i * 16, i * 16 + 15); m.instanceMatrix.needsUpdate = true; } };
    return { car, CARS, paint, part, away, rideAt, dent, mend };
  }
  Object.assign(root, { Props: { build, car, truck, person } });
})(globalThis);

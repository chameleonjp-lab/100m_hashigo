// PCだけで使う、落下地点の細かい地面。スキャンした草・花・石と、地面の起伏、草の影を置く。
(root => {
  const T = THREE, W = 11; // 起伏をつける範囲 m
  const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  const dec = (s, C) => { if (typeof s !== 'string') return s; const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new C(u.buffer); };

  async function build({ ren, sc, sun, SUN, groundAt, surf, near, NG, NZ, time }) {
    await root.Models.load('ground');
    const L = new T.TextureLoader(), tex = (f, srgb) => L.loadAsync('assets/textures/ground/' + f).then(t => { t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; });
    const [tg, tga, tw, twa, ts] = await Promise.all([tex('hi_grass.jpg', 1), tex('hi_grass_a.png'), tex('hi_weed.jpg', 1), tex('hi_weed_a.png'), tex('hi_stone.jpg', 1)]);
    const geo = n => { const d = root.HIDATA[n], g = new T.BufferGeometry(), p = dec(d.p, Int16Array), f = new Float32Array(p.length); for (let i = 0; i < p.length; i++) f[i] = p[i] / d.k; const c = dec(d.c, Uint8Array), k = new Float32Array(p.length); for (let i = 0; i < c.length; i++) k[i * 3] = k[i * 3 + 1] = k[i * 3 + 2] = c[i] / 200;
      g.setAttribute('position', new T.BufferAttribute(f, 3)); g.setAttribute('normal', new T.BufferAttribute(dec(d.n, Int8Array), 3, true)); g.setAttribute('uv', new T.BufferAttribute(Float32Array.from(dec(d.u, Uint16Array), v => v / 32767), 2)); g.setAttribute('color', new T.BufferAttribute(k, 3)); g.setIndex(new T.BufferAttribute(dec(d.i, Uint16Array), 1)); return g; };
    const soft = (m, sway) => { m.onBeforeCompile = q => { q.uniforms.uT = time; q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal*=faceDirection;');
      if (sway) q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec2 gp=vec2(instanceMatrix[3].x,instanceMatrix[3].z);transformed.xz+=position.y*vec2(.16,.10)*sin(uT*2.3+gp.x*1.1+gp.y*.7+sin(uT*.9+gp.y));'); }; m.customProgramCacheKey = () => 'hi' + sway; return m; };
    const mg = soft(new T.MeshStandardMaterial({ map: tg, alphaMap: tga, alphaTest: .42, vertexColors: true, side: T.DoubleSide, roughness: .72, envMapIntensity: .7 }), 1), mw = soft(new T.MeshStandardMaterial({ map: tw, alphaMap: twa, alphaTest: .45, side: T.DoubleSide, roughness: .6, envMapIntensity: .7 }), 0), ms = new T.MeshStandardMaterial({ map: ts, roughness: .9, envMapIntensity: .5 });
    const G = new T.Group(); G.visible = false; sc.add(G);
    const mk = (n, mat, N) => { const m = new T.InstancedMesh(geo(n), mat, N); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.setColorAt(0, new T.Color(1, 1, 1)); m.userData.N = N; G.add(m); return m; };
    const nr = [0, 1, 2].map(i => mk('near' + i, mg, 860)), md = [0, 1].map(i => mk('mid' + i, mg, 15500)), dn = [0, 1].map(i => mk('dand' + i, mw, 11)), we = [0, 1].map(i => mk('weed' + i, mw, 16)), st = [0, 1].map(i => mk('stone' + i, ms, 170)), all = [...nr, ...md, ...dn, ...we, ...st];
    // 起伏のある地面。中心ほど細かい輪の格子にする
    const RI = 74, SE = 128, tp = new Float32Array((RI * SE + 1) * 3), tu = new Float32Array((RI * SE + 1) * 2), ti = [], tG = new T.BufferGeometry(); for (let j = 0; j < SE; j++) ti.push(0, 1 + (j + 1) % SE, 1 + j);
    for (let i = 1; i < RI; i++) for (let j = 0; j < SE; j++) { const a = 1 + (i - 1) * SE + j, b = 1 + (i - 1) * SE + (j + 1) % SE, c = a + SE, d = b + SE; ti.push(a, b, d, a, d, c); }
    tG.setAttribute('position', new T.BufferAttribute(tp, 3)); tG.setAttribute('uv', new T.BufferAttribute(tu, 2)); tG.setAttribute('normal', new T.BufferAttribute(new Float32Array(tp.length), 3)); tG.setIndex(ti); const land = new T.Mesh(tG, near.material); land.frustumCulled = false; land.receiveShadow = true; G.add(land);
    let C = null, dent = null, job = null, done = false, tight = false, stale = false, want = 1, scale = 1; const o = new T.Object3D(), c = new T.Color();
    const soil = (x, z) => { const s = surf(x, z); return s.k === 'turf' || s.k === 'dirt' ? s : null; }; let flat = true; // 舗装や川、車の上には草を置かない
    const green = q => Math.max(0, Math.min(1, (q[1] - q[0]) / 26));
    function h(x, z) { if (!C || !flat) return 0; const r = Math.hypot(x - C[0], z - C[1]); if (r > W) return 0; const g = green(groundAt(x, z)), f = Math.min(1, (W - r) / 3), e = .045 * vn(x * 1.1, z * 1.1) + .020 * vn(x * 3.3 + 9, z * 3.3) + .007 * vn(x * 11, z * 11 + 4); let v = .004 + e * f * (.06 + .94 * g); if (dent) { const d = Math.hypot(x - dent[0], z - dent[1]); if (d < 1.1) { const k = d / 1.1; v *= .10 + .90 * k * k; v += .035 * Math.exp(-(((d - .72) / .16) ** 2)) * vn(x * 7, z * 7) * g; } } return v; }
    // 落ちている途中で画面が止まらないよう、少しずつ区切って計算する
    const tn = tG.attributes.normal.array;
    function* terrain() { const set = (k, x, z) => { tp[k * 3] = x; tp[k * 3 + 1] = .02 + h(x, z); tp[k * 3 + 2] = z; tu[k * 2] = .5 + x / NG; tu[k * 2 + 1] = .5 - (z - NZ) / NG; }; set(0, C[0], C[1]); for (let i = 0; i < RI; i++) { const r = W * Math.pow((i + 1) / RI, 1.55); for (let j = 0; j < SE; j++) { const a = j / SE * 6.28319; set(1 + i * SE + j, C[0] + Math.sin(a) * r, C[1] + Math.cos(a) * r); } if (i % 2) yield; }
      tn.fill(0); for (let i = 0; i < ti.length; i += 3) { const a = ti[i] * 3, b = ti[i + 1] * 3, d = ti[i + 2] * 3, ux = tp[b] - tp[a], uy = tp[b + 1] - tp[a + 1], uz = tp[b + 2] - tp[a + 2], vx = tp[d] - tp[a], vy = tp[d + 1] - tp[a + 1], vz = tp[d + 2] - tp[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const k of [a, b, d]) { tn[k] += x; tn[k + 1] += y; tn[k + 2] += z; } if (i % 3000 === 2997) yield; }
      for (let k = 0; k < tn.length; k += 3) { const l = Math.hypot(tn[k], tn[k + 1], tn[k + 2]) || 1; tn[k] /= l; tn[k + 1] /= l; tn[k + 2] /= l; }
      for (const k of ['position', 'uv', 'normal']) tG.attributes[k].needsUpdate = true; }
    function* fill() {
      let sd = 4711; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, [X, Z] = C; let n = 0;
      flat = true; for (let i = 0; i < 40 && flat; i++) { const a = i * 2.4, d = W * Math.sqrt(i / 40), s = surf(X + Math.cos(a) * d, Z + Math.sin(a) * d); if (s.k !== 'turf' && s.k !== 'dirt' || s.hill) flat = false; }
      land.visible = flat; yield; yield* terrain(); yield;
      const grass = (m, i, d, k) => { let p = null; const a = r() * 6.28319, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d, q = groundAt(x, z), g = green(q), tuft = vn(x * .8 + 5, z * .8), old = Math.max(0, vn(x * .5, z * .5 + 30) - .62) * 1.6 + (r() < .05 ? .5 : 0), s = r() < .10 + .95 * g && (p = soil(x, z)) ? k * (.55 + .5 * r() + .45 * tuft) * (.55 + .45 * g) : 0;
        o.position.set(x, (p ? p.y : .02) - .003 + h(x, z), z); o.rotation.set((r() - .5) * .3, r() * 6.283, (r() - .5) * .3); o.scale.set(s, s * (.75 + .5 * r()), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const v = 2.9 * (.86 + .28 * r()); c.setRGB(q[0] / 255, q[1] / 255, q[2] / 255, T.SRGBColorSpace); c.setRGB(c.r * v * (1 + old * .9), c.g * v * (1 + old * .22), c.b * v * (1 + old * .1)); m.setColorAt(i, c); };
      for (const m of nr) for (let i = 0; i < m.userData.N; i++) { grass(m, i, 3.5 * Math.sqrt(r()), 1.05); if (!(++n % 200)) yield; }
      for (const m of md) for (let i = 0; i < m.userData.N; i++) { const e = i % 5 < 3, d = e ? Math.sqrt(6 + 163 * r()) : Math.sqrt(150 + 570 * r()); grass(m, i, d, e ? .56 : .85); if (!(++n % 200)) yield; }
      const drop = (ms_, k0, k1, max, ok) => { for (const m of ms_) for (let i = 0; i < m.userData.N; i++) { let x, z, q, p; for (let t = 0; t < 6; t++) { const a = r() * 6.28319, d = .75 + max * Math.pow(r(), .7); x = X + Math.cos(a) * d; z = Z + Math.sin(a) * d; q = groundAt(x, z); if (ok(green(q)) && (p = soil(x, z))) break; q = null; } const s = q ? k0 + (k1 - k0) * r() ** 2 : 0; o.position.set(x, (p ? p.y : .02) - .002 + h(x, z), z); o.rotation.set((r() - .5) * .2, r() * 6.283, (r() - .5) * .2); o.scale.setScalar(s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); const v = .85 + .3 * r(); m.setColorAt(i, c.setRGB(v, v, v)); } };
      drop(dn, .75, 1.15, 7, g => g > .7); yield; drop(we, .7, 1.2, 8, g => g > .5); drop(st, .10, .62, 9, g => g < .55 || r() < .10); yield;
      for (const m of all) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }
    // 影の計算を、落下地点のまわりだけに絞って細かくする(4096の絵で48m四方。1点が約1cm)
    const q = sun.shadow, keep = { p: sun.position.clone(), t: sun.target.position.clone(), l: q.camera.left, r: q.camera.right, u: q.camera.top, b: q.camera.bottom, n: q.camera.near, f: q.camera.far, bi: q.bias, nb: q.normalBias }, tiny = new T.WebGLRenderTarget(1, 1), tc = new T.PerspectiveCamera(1, 1, .1, .2);
    function shadow(on, hide) {
      if (on) { sun.target.position.set(C[0], 0, C[1]); sun.position.copy(SUN).multiplyScalar(260).add(sun.target.position); Object.assign(q.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 200, far: 290 }); q.bias = -.00035; q.normalBias = .006; }
      else { sun.position.copy(keep.p); sun.target.position.copy(keep.t); Object.assign(q.camera, { left: keep.l, right: keep.r, top: keep.u, bottom: keep.b, near: keep.n, far: keep.f }); q.bias = keep.bi; q.normalBias = keep.nb; }
      q.camera.updateProjectionMatrix(); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); q.needsUpdate = true; tight = on;
      const v = hide.visible, a = ren.shadowMap.autoUpdate; hide.visible = false; tc.position.set(0, 9000, 0); tc.lookAt(0, 9999, 0); ren.setRenderTarget(tiny); ren.render(sc, tc); ren.setRenderTarget(null); hide.visible = v; ren.shadowMap.autoUpdate = a;
    }
    return {
      h, get on() { return G.visible; }, get count() { return all.reduce((a, m) => a + m.count * m.geometry.index.count / 3, 0) | 0; },
      place(x, z) { if (C && Math.hypot(x - C[0], z - C[1]) < 1.2) return false; C = [x, z]; dent = null; done = false; stale = true; job = fill(); return true; },
      work(ms) { if (!job) return; const t = performance.now(); do { if (job.next().done) { job = null; done = true; break; } } while (performance.now() - t < ms); },
      show(v, hide) { v = v && done; if (v && (!tight || stale)) { stale = false; shadow(true, hide); } G.visible = v; if (v && want !== scale) { want = scale; for (const m of [...nr, ...md]) m.count = Math.round(m.userData.N * scale); } },
      warm(hide) { // 落ちている途中で引っかからないよう、一度だけ小さく描いて準備しておく
        this.place(0, 3); this.work(1e9); this.show(true, hide); const t = new T.WebGLRenderTarget(64, 64, { type: T.HalfFloatType }), k = new T.PerspectiveCamera(70, 1, .1, 30000); k.position.set(0, 8, 6); k.lookAt(0, 0, 3); ren.setRenderTarget(t); ren.render(sc, k); ren.setRenderTarget(null); t.dispose(); this.reset(hide);
      },
      slim() { scale = Math.max(.3, scale * .7); },
      crush(x, z, hide) { // 落ちた所の草を押しつぶす
        if (!done) return; dent = [x, z]; for (const _ of terrain()); const M = new T.Matrix4(), p = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3();
        for (const m of all) { for (let i = 0; i < m.userData.N; i++) { const e = m.instanceMatrix.array; if (Math.abs(e[i * 16 + 12] - x) > 1.1 || Math.abs(e[i * 16 + 14] - z) > 1.1) continue; m.getMatrixAt(i, M); M.decompose(p, Q, S); const d = Math.hypot(p.x - x, p.z - z); if (d > 1.1) continue; const k = Math.max(0, Math.min(1, (d - .35) / .55)); if (flat) p.y = .017 + h(p.x, p.z); if (st.includes(m)) { if (k < .5) S.setScalar(0); } else { S.y *= .12 + .88 * k; m.getColorAt(i, c); c.multiplyScalar(.55 + .45 * k); m.setColorAt(i, c); if (d < .30) S.setScalar(0); } m.setMatrixAt(i, M.compose(p, Q, S)); } m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
        if (tight) shadow(true, hide);
      },
      reset(hide) { if (!C) return false; G.visible = false; if (tight) shadow(false, hide); C = null; job = null; done = false; return true; },
    };
  }

  // 近くの木: かたまりの表面に、葉の束の絵を貼った板を並べる
  function crown() {
    const p = [], n = [], u = [], col = [], ix = [], v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), N = 190; let sd = 99; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, t = i * 2.39996, q = Math.sqrt(1 - y * y); v.set(Math.cos(t) * q, y, Math.sin(t) * q); const m = Math.sin(v.x * 5.1 + v.y * 3) * Math.sin(v.y * 6.3 + 1) * Math.sin(v.z * 5.7 + 2) * .22 + Math.sin(v.x * 11 + v.z * 9) * Math.sin(v.y * 12) * .09, R = (.86 + m + .14 * r());
      a.set(r() - .5, r() - .5, r() - .5).cross(v).normalize(); b.crossVectors(v, a).addScaledVector(v, (r() - .5) * 1.5).normalize(); a.addScaledVector(v, (r() - .5) * 1.1).normalize(); const s = .20 + .12 * r(), k = p.length / 3, sh = Math.max(.3, .72 + v.y * .42 + m * 1.2) * (.85 + .3 * r());
      for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(v.x * R + (a.x * x + b.x * z) * s, v.y * R + (a.y * x + b.y * z) * s, v.z * R + (a.z * x + b.z * z) * s); n.push(v.x, v.y + .35, v.z); u.push(x * .5 + .5, z * .5 + .5); col.push(sh, sh, sh * .92); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(ix);
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const x = cv.getContext('2d'); x.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 130; i++) { const d = 205 * Math.sqrt(r()), t = r() * 6.283, w = 130 + 125 * r() | 0; x.save(); x.translate(256 + Math.cos(t) * d, 256 + Math.sin(t) * d); x.rotate(t + (r() - .5) * 2); const l = 26 + 20 * r(); x.fillStyle = `rgb(${w},${w},${w * .86 | 0})`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(-l * .2, -l * .62, l, 0); x.quadraticCurveTo(-l * .2, l * .62, -l, 0); x.fill(); x.strokeStyle = `rgba(255,255,230,.35)`; x.lineWidth = 2; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l * .9, 0); x.stroke(); x.restore(); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    const m = new T.MeshStandardMaterial({ map: t, alphaTest: .4, vertexColors: true, side: T.DoubleSide, roughness: .8, envMapIntensity: .6 }); m.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal*=faceDirection;'); }; return [g, m];
  }
  root.HiGround = { build, crown };
})(globalThis);

// 布。点と点の間の長さを保ちながら、重力・風・体の動きで揺らす。骨の1本に固定した座標の中で計算する。
(root => {
  const T = THREE, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // rest: 行×列の点, pin: 上から何行を体に留めるか, wrap: 横が輪になっているか
  function build({ rows, cols, rest, pin, wrap, stiff = 1, drag = 1, collide, uv }) {
    const n = rows * cols, P = Float32Array.from(rest), Q = Float32Array.from(rest), R = Float32Array.from(rest), C = [], id = (r, c) => r * cols + (wrap ? (c + cols) % cols : c);
    const link = (a, b, k) => { const x = R[a * 3] - R[b * 3], y = R[a * 3 + 1] - R[b * 3 + 1], z = R[a * 3 + 2] - R[b * 3 + 2]; C.push([a, b, Math.sqrt(x * x + y * y + z * z), k]); };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (r) link(id(r - 1, c), id(r, c), 1); if (wrap || c < cols - 1) { link(id(r, c), id(r, c + 1), .8); if (r) { link(id(r - 1, c), id(r, c + 1), .25); link(id(r - 1, c + 1), id(r, c), .25); } }
      if (r > 1) link(id(r - 2, c), id(r, c), .25 * stiff); if (wrap || c < cols - 3) link(id(r, c), id(r, c + 3), .18 * stiff);
    }
    const V = wrap ? cols + 1 : cols, pos = new Float32Array(rows * V * 3), uvs = new Float32Array(rows * V * 2), ix = [], g = new T.BufferGeometry();
    for (let r = 0; r < rows; r++) for (let c = 0; c < V; c++) { const o = r * V + c; const w = uv(r / (rows - 1), c / (V - 1)); uvs[o * 2] = w[0]; uvs[o * 2 + 1] = w[1]; if (r && c) ix.push(o - V - 1, o - 1, o, o - V - 1, o, o - V); }
    g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uvs, 2)); g.setIndex(ix);
    const first = pin * cols, LK = C.filter(c => c[0] >= first || c[1] >= first), m = LK.length, CA = new Int32Array(m), CB = new Int32Array(m), CL = new Float32Array(m), KA = new Float32Array(m), KB = new Float32Array(m); let acc = 0, skip = false;
    LK.forEach((c, i) => { const a = c[0] < first ? 0 : 1, b = c[1] < first ? 0 : 1; CA[i] = c[0] * 3; CB[i] = c[1] * 3; CL[i] = c[2]; KA[i] = c[3] * a / (a + b); KB[i] = c[3] * b / (a + b); });
    // ひだを開く: 下の段ほど、横の長さだけを k 倍まで伸ばせるようにする(折りたたまれていた布が出てくる)
    const L0 = CL.slice(), open = k => LK.forEach((c, i) => { const ra = Math.floor(c[0] / cols), rb = Math.floor(c[1] / cols), f = Math.max(0, ((ra + rb) / 2 - first / cols + 1) / (rows - first / cols)), m = 1 + (k - 1) * Math.min(1, f * 1.3), v = Math.abs(R[c[0] * 3 + 1] - R[c[1] * 3 + 1]), h2 = Math.max(0, L0[i] * L0[i] - v * v); CL[i] = c[0] % cols === c[1] % cols ? L0[i] : Math.sqrt(v * v + h2 * m * m); });
    const put = () => { for (let r = 0; r < rows; r++) for (let c = 0; c < V; c++) { const a = id(r, c) * 3, o = (r * V + c) * 3; pos[o] = P[a]; pos[o + 1] = P[a + 1]; pos[o + 2] = P[a + 2]; } g.attributes.position.needsUpdate = true; g.computeVertexNormals();
      if (wrap) { const N = g.attributes.normal.array; for (let r = 0; r < rows; r++) { const a = r * V * 3, b = a + cols * 3; for (let k = 0; k < 3; k++) N[a + k] = N[b + k] = (N[a + k] + N[b + k]) / 2; } } };
    put();
    const hold = []; // つまんでいる点: { i: 点の番号の並び, p: [x,y,z] つまむ所, o: それぞれのずれ }
    const grab = () => { for (const h of hold) if (h.p) for (let j = 0; j < h.i.length; j++) { const a = h.i[j] * 3, o = h.o[j]; for (let k = 0; k < 3; k++) Q[a + k] = P[a + k] = h.p[k] + o[k]; } };
    return {
      g, hold, cols, open, reset() { P.set(R); Q.set(R); put(); },
      // f: 重力と体の動きによる力 [x,y,z], w: 布に当たる風の速さ [x,y,z] (どちらも骨の座標)
      // few: 布が小さい窓にしか映らないとき。長さをそろえるくり返しを5回から3回へ、描く形の作り直しを1コマおきにする
      step(dt, f, w, t, few) {
        acc = Math.min(acc + dt, .05); const h = 1 / 120, sp = Math.hypot(w[0], w[1], w[2]), N = few ? 3 : 5, k = Math.min(1.9, .055 * drag * Math.min(sp, 14)); let any = false;
        while (acc >= h) {
          acc -= h; any = true;
          for (let i = first; i < n; i++) { const a = i * 3, fl = 1 + .55 * Math.sin(t * 11 + i * .9) * Math.sin(t * 6.3 + i * .37); for (let j = 0; j < 3; j++) { const v = clamp((P[a + j] - Q[a + j]) * .985, -.05, .05); Q[a + j] = P[a + j]; P[a + j] += v + (f[j] + w[j] * k * fl * .9) * h * h; } }
          for (let q = 0; q < N; q++) { for (let i = 0; i < m; i++) { const a = CA[i], b = CB[i], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6, e = (l - CL[i]) / l, p = e * KA[i], q2 = e * KB[i]; P[a] += x * p; P[a + 1] += y * p; P[a + 2] += z * p; P[b] -= x * q2; P[b + 1] -= y * q2; P[b + 2] -= z * q2; } if (collide) for (let i = first; i < n; i++) collide(P, i * 3); if (hold.length) grab(); }
        }
        if (any && !(few && (skip = !skip))) put();
      },
    };
  }
  root.Cloth = { build };
})(globalThis);

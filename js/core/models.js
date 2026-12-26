// 人・草・石の形(assets/models/*.glb)を読む。GLB は meshopt という方式で圧縮してある。meshopt.js がそれを元に戻す。
// 点の並びは、ほかのファイルが使ってきた名前(p: 位置, nn: 面の向き, uv: 絵の位置 …)に直して渡す。
(root => {
  const TYPE = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5126: Float32Array }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const NAME = { POSITION: 'p', NORMAL: 'nn', TEXCOORD_0: 'uv', JOINTS_0: 'si', WEIGHTS_0: 'sw', _HAND: 'h', _SHADE: 'c' };
  function parse(buf) { // → { メッシュの名前: { p, nn, uv, i, … } }, extras
    const v = new DataView(buf); if (v.getUint32(0, true) !== 0x46546c67) throw new Error('GLB ではありません');
    const jl = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 28 + jl, seen = [];
    const get = n => { // n 番目の値の並びを、すきまのない配列にする
      if (seen[n]) return seen[n]; const a = j.accessors[n], x = j.bufferViews[a.bufferView].extensions.EXT_meshopt_compression, C = TYPE[a.componentType], k = NUM[a.type], raw = new Uint8Array(x.count * x.byteStride);
      root.MeshoptDecoder.decodeGltfBuffer(raw, x.count, x.byteStride, new Uint8Array(buf, bin + x.byteOffset, x.byteLength), x.mode, 'NONE');
      const all = new C(raw.buffer), st = x.byteStride / C.BYTES_PER_ELEMENT; if (st === k) return seen[n] = all;
      const o = new C(a.count * k); for (let i = 0; i < a.count; i++) for (let q = 0; q < k; q++) o[i * k + q] = all[i * st + q]; return seen[n] = o;
    };
    const mesh = {}; for (const n of j.nodes) if (n.mesh != null) { const m = j.meshes[n.mesh], pr = m.primitives[0], d = mesh[m.name] = { ...n.extras, i: get(pr.indices) }; for (const k in pr.attributes) d[NAME[k]] = get(pr.attributes[k]); }
    return { mesh, extras: j.scenes[0].extras, get };
  }
  const KIND = {
    body: ['BODYDATA', 'js/data/bodydata.js', ({ mesh, extras, get }) => ({ ...extras, mesh, hair: extras.hair.map(h => ({ ...h, p: Array.from(get(h.p), v => v / 1e4) })) })],
    crew: ['CREWDATA', 'js/data/crewdata.js', ({ mesh }) => mesh],
    ground: ['HIDATA', 'js/data/hidata.js', ({ mesh }) => { for (const k in mesh) { mesh[k].n = mesh[k].nn; mesh[k].u = mesh[k].uv; } return mesh; }],
  };
  async function load(kind) {
    const [name, old, make] = KIND[kind]; if (root[name]) return;
    try { const r = await fetch(`assets/models/${kind}.glb`); if (!r.ok) throw new Error(r.status); root[name] = make(parse(await r.arrayBuffer())); }
    catch (e) { // 読めなければ、同じ形を入れた前のデータを使う
      console.warn(`${kind}.glb を読めないので、前のデータを使います`, e);
      await new Promise((ok, no) => { const s = document.createElement('script'); s.src = old; s.onload = ok; s.onerror = no; document.head.append(s); });
    }
  }
  root.Models = { load, parse, ready: Promise.allSettled([load('body'), load('crew')]) };
})(globalThis);

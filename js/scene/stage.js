// 記録の画面の後ろ: 幕の前の舞台で、人がカーテシー(すそをつまんで広げ、ひざを曲げるおじぎ)をする。
(root => {
  const T = THREE;
  function boards() { // 舞台の床板
    const c = document.createElement('canvas'), n = 1024, g = c.getContext('2d'); c.width = c.height = n; let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 8; i++) { const x = i * n / 8, w = n / 8, l = 25 + r() * 8; g.fillStyle = `hsl(${23 + r() * 5},${40 + r() * 8}%,${l}%)`; g.fillRect(x, 0, w, n);
      for (let k = 0; k < 46; k++) { const px = x + r() * w, a = r() * 9; g.strokeStyle = `rgba(${r() < .6 ? '28,12,5' : '190,130,80'},${.05 + r() * .13})`; g.lineWidth = .6 + r() * 2; g.beginPath(); g.moveTo(px, 0); g.bezierCurveTo(px + a, n * .3, px - a, n * .7, px, n); g.stroke(); }
      g.fillStyle = 'rgba(8,3,1,.85)'; g.fillRect(x, 0, 2.5, n); g.fillRect(x, r() * n, w, 2.5); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(5, 5); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // ひだのある布。bottom へ行くほど、ひだが深く広がる
  function drape(w, h, folds, depth, nx, ny, edge) {
    const g = new T.PlaneGeometry(w, h, nx, ny), p = g.attributes.position; let mx = 0;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + .5, v = .5 - p.getY(i) / h, a = u * folds * Math.PI * 2 + Math.sin(u * 23) * .9 + Math.sin(v * 2.2 + u * 9) * .35; mx = Math.sin(a) * .7 + Math.sin(a * 2 + 1) * .16 + Math.sin(a * .37) * .5; p.setZ(i, mx * depth * (.55 + .45 * v)); p.setX(i, p.getX(i) + Math.cos(a) * depth * .35); if (edge) p.setY(i, p.getY(i) - v * edge * Math.abs(Math.sin(u * Math.PI * 5))); }
    g.computeVertexNormals(); return g;
  }
  function build(env, man, lite) {
    const sc = new T.Scene(); sc.background = new T.Color(0x120405); sc.fog = new T.Fog(0x120405, 6, 15); sc.environment = env;
    const floor = new T.Mesh(new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: boards(), roughness: .38, metalness: 0, envMapIntensity: .10 })); floor.receiveShadow = true; sc.add(floor);
    const velvet = new T.MeshStandardMaterial({ color: 0x8c0d18, roughness: .92, envMapIntensity: .10, side: T.DoubleSide }), gold = new T.MeshStandardMaterial({ color: 0xc98a2c, roughness: .42, metalness: .85, envMapIntensity: .5 });
    const back = new T.Mesh(drape(13, 5.2, 24, .16, lite ? 340 : 620, 12), velvet); back.position.set(0, 2.6, 2.1); back.rotation.y = Math.PI; back.receiveShadow = true; sc.add(back);
    const hem = new T.Mesh(new T.CylinderGeometry(.035, .035, 13, 10).rotateZ(Math.PI / 2), gold); hem.position.set(0, .05, 1.92); hem.scale.z = .3; sc.add(hem);
    // 上から当たる光の輪と、足元からの弱い光
    const key = new T.SpotLight(0xffe9c8, 150, 0, .34, .45, 2); key.position.set(-1.7, 5.4, -4.4); key.target.position.set(0, .75, 0); key.castShadow = true; key.shadow.mapSize.setScalar(lite ? 1024 : 2048); key.shadow.camera.near = 3; key.shadow.camera.far = 11; key.shadow.bias = -.0004; key.shadow.normalBias = .01; key.shadow.radius = 3;
    const rim = new T.SpotLight(0x9fc4ff, 46, 0, .5, .8, 2); rim.position.set(2.6, 4.2, 1.7); rim.target.position.set(0, 1, 0);
    const foot = new T.PointLight(0xffb070, 1.5, 6, 2); foot.position.set(.6, .25, -2.2);
    sc.add(key, key.target, rim, rim.target, foot, new T.HemisphereLight(0x8a6a70, 0x3a1c12, .55));
    const cam = new T.PerspectiveCamera(27, 1, .1, 40); let home = null, t = 0;
    const CYCLE = 6.4, ease = x => (x = Math.max(0, Math.min(1, x)), x * x * x * (x * (6 * x - 15) + 10));
    const depth = q => { q = Math.max(0, q - .9) % CYCLE; return ease(q / 1.5) - ease((q - 3.2) / 1.5); };
    return {
      scene: sc, cam, get on() { return !!home; },
      enter() { if (home) return; home = man.group.parent; sc.add(man.group); man.group.position.set(0, 0, 0); man.group.quaternion.identity(); t = 0; man.letGo(); for (let i = 0; i < 50; i++) man.curtsy(0, i / 50, 1 / 50); },
      leave() { if (!home) return; home.add(man.group); home = null; man.letGo(); },
      draw(ren, dt, calm, W = innerWidth, H = innerHeight) {
        for (let n = Math.min(4, Math.ceil(dt * 50)), i = 0; i < n; i++) { t += Math.min(dt, .08) / n; man.curtsy(calm ? .85 : depth(t), t, Math.min(dt, .08) / n); }
        const a = W / H, tall = a <= 1; cam.aspect = a; cam.fov = tall ? 40 : 27; // 文字と重ならないよう、横長の画面では右へ、縦長の画面では上へ寄せて映す
        const d = tall ? Math.max(5.5, 2.05 / (a * 2 * Math.tan(cam.fov * Math.PI / 360))) : 4.9; cam.position.set(-.35 + (calm ? 0 : Math.sin(t * .22) * .12), 1.12, -d); cam.lookAt(0, .86, 0);
        if (tall) cam.setViewOffset(W, H, 0, H * .225, W, H); else cam.setViewOffset(W, H, -W * Math.min(.21, .09 + (a - 1) * .15), 0, W, H); cam.updateProjectionMatrix();
        const e = ren.toneMappingExposure, u = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = true; ren.toneMappingExposure = .9; ren.setRenderTarget(null); ren.autoClear = false; ren.clear(); ren.render(sc, cam); ren.toneMappingExposure = e; ren.shadowMap.autoUpdate = u;
      },
    };
  }
  root.Stage = { build };
})(globalThis);

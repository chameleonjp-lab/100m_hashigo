// 空気中のちりや小さな虫。落ちる速さの分だけ、すじになって下から上へ流れる。形はGPUで計算する。
(root => {
  const T = THREE, S = 9, EXPO = .014;
  function build(sc, N = 520) {
    const b = new Float32Array(N * 12), k = new Float32Array(N * 12), ix = [];
    for (let i = 0; i < N; i++) { const p = [Math.random(), Math.random(), Math.random()], r = .5 + Math.random() ** 3 * 2.2; for (let j = 0; j < 4; j++) { b.set(p, (i * 4 + j) * 3); k.set([j % 2 ? 1 : -1, j > 1 ? 1 : 0, r], (i * 4 + j) * 3); } const o = i * 4; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(b, 3)); g.setAttribute('k', new T.BufferAttribute(k, 3)); g.setIndex(ix);
    const u = { C: { value: new T.Vector3() }, P: { value: new T.Vector3() }, V: { value: new T.Vector3() }, R: { value: new T.Vector2(1280, 720) }, a: { value: 0 } };
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: u, vertexShader: `attribute vec3 k;uniform vec3 C,P,V;uniform vec2 R;uniform float a;varying float al;varying vec2 q;
      void main(){vec3 r=mod(position*${S.toFixed(1)}-C,${S.toFixed(1)})-${(S / 2).toFixed(2)};float d=length(r);vec4 A=projectionMatrix*viewMatrix*vec4(P+r,1.),B=projectionMatrix*viewMatrix*vec4(P+r+V,1.);q=k.xy;
        if(A.w<.25||B.w<.25||a<=0.){gl_Position=vec4(2.,2.,2.,1.);al=0.;return;}
        vec2 s=(B.xy/B.w-A.xy/A.w)*R*.5;float l=length(s),w=max(1.1,.0016*k.z*R.y/A.w);vec2 t=l>.01?s/l:vec2(0.,1.),n=vec2(-t.y,t.x);vec4 c=k.y>.5?B:A;
        c.xy+=(n*k.x*w*.5+t*(k.y*2.-1.)*w*.5)*2./R*c.w;gl_Position=c;al=a*min(1.,.0016*k.z*R.y/A.w/w)*min(1.,2.2*w/(l+w)+.10)*smoothstep(.35,1.1,d)*(1.-smoothstep(${(S * .36).toFixed(2)},${(S * .5).toFixed(2)},d));}`,
      fragmentShader: `varying float al;varying vec2 q;void main(){gl_FragColor=vec4(vec3(1.05,1.,.88),al*(1.-q.x*q.x)*smoothstep(0.,.12,q.y)*smoothstep(1.,.88,q.y));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`.replace('smoothstep(1.,.88,q.y)', '(1.-smoothstep(.88,1.,q.y))') });
    const s = new T.Mesh(g, m); s.frustumCulled = false; s.renderOrder = 12; s.visible = false; sc.add(s); const last = new T.Vector3(), v = new T.Vector3(); let has = false;
    return { step(p, dt, on, w, h) { if (dt > 0) { if (has) v.subVectors(p, last).divideScalar(dt); last.copy(p); has = true; } const sp = v.length(); s.visible = on && sp > 4 && sp < 90; if (!s.visible) { if (!on) has = false; return; } u.P.value.copy(p); u.C.value.set(p.x % S, p.y % S, p.z % S); u.V.value.copy(v).multiplyScalar(EXPO); u.R.value.set(w, h); u.a.value = Math.min(1, (sp - 4) / 14) * .8; } };
  }
  root.Air = { build };
})(globalThis);

// パソコンだけで使う描画。写真の空、物が重なる所のかげ、距離のかすみ、光のにじみ、木、遠くの街と山。
// スマートフォンでは読み込まない。
(root => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const SKYK = 6.4; // 空の写真の明るさの倍率
  const HAZE = [.42, .50, .62]; // 地平線あたりの空気の色

  // ---- 空 ----
  // 写真の太陽(高さ47.9度)が、ゲームの太陽の位置に来るように、向きと高さを少しずらして貼る
  const SKYG = SUN => { const el = Math.asin(SUN.y), off = .5951 - Math.atan2(SUN.x, -SUN.z) / 6.283185; return `uniform sampler2D uSky;
    vec3 skyAt(vec3 d){float e=asin(clamp(d.y,0.,1.)),s=${el.toFixed(5)},h=${(47.88 / 57.29578).toFixed(5)};e=e<s?e*h/s:h+(e-s)*(1.570796-h)/(1.570796-s);return texture2D(uSky,vec2(atan(d.x,-d.z)/6.283185+${off.toFixed(5)},e/1.570796)).rgb*vec3(${(SKYK * .95).toFixed(2)},${(SKYK * 1.06).toFixed(2)},${(SKYK * .93).toFixed(2)});}`; };
  const U = { uSky: { value: null } };
  function sky(SUN, plain) {
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { ...U, sun: { value: SUN } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun;${SKYG(SUN)}void main(){vec3 q=normalize(d);float s=max(dot(q,sun),0.);vec3 c=skyAt(vec3(q.x,max(q.y,.004),q.z));c=mix(vec3(dot(c,vec3(.25,.65,.10))),c,.90);
        c=mix(vec3(${HAZE}),c,smoothstep(-.01,.10,q.y)); // 地平線の近くは、空気でかすむ
        c+=vec3(1.,.93,.80)*(pow(s,700.)*3.+pow(s,60.)*.35)+vec3(1.,.96,.88)*smoothstep(.99988,.99995,s)*${plain ? 8 : 60}.;gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const s = new T.Mesh(new T.SphereGeometry(24000, 48, 32), m); s.frustumCulled = false; return s;
  }

  // ---- 山 ----
  // 尾根と谷のある立体。日の当たる面とかげの面ができ、遠いほど空気でかすむ
  function mountains(grain) {
    const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    const H = (x, z) => { const r = Math.hypot(x, z), a = Math.atan2(x, -z), e = Math.min(1, Math.max(0, (r - 5200) / 13500)); let s = 0, k = 1, q = 3200, w = 1; for (let o = 0; o < 6; o++) { const n = 1 - Math.abs(2 * vn(x / q + 7.3 + o * 3.1, z / q + 1.7 + o * 5.3) - 1); s += n * n * k * w; w = Math.min(1, n * 1.5); k *= .5; q *= .5; } return -8 + 2500 * Math.pow(e, 1.35) * (.30 + .70 * vn(Math.sin(a) * 2.2 + 9, Math.cos(a) * 2.2 + 4)) * s * .62; };
    const NA = 720, NR = 46, p = [], c = [], ix = []; for (let j = 0; j <= NR; j++) { const r = 5200 * Math.pow(4.1, j / NR); for (let i = 0; i <= NA; i++) { const a = i / NA * 6.283185, x = Math.sin(a) * r, z = -Math.cos(a) * r, y = H(x, z), t = .78 + .5 * vn(x / 420, z / 420), b = Math.min(1, Math.max(0, (y - 900) / 900)); p.push(x, y, z); c.push((.055 + .055 * b) * t, (.082 + .026 * b) * t, (.036 + .042 * b) * t); if (i && j) { const q = j * (NA + 1) + i; ix.push(q - NA - 2, q - 1, q - NA - 1, q - NA - 1, q - 1, q); } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix); g.computeVertexNormals(); { let dn = 0; const n = g.attributes.normal; for (let i = 0; i < n.count; i += 97) dn += n.getY(i); if (dn < 0) { for (let i = 0; i < ix.length; i += 3) { const q = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = q; } g.setIndex(ix); g.computeVertexNormals(); } }
    const m = new T.Mesh(g, grain(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide, envMapIntensity: .7 }), { scale: .022, amp: .9, tint: .8 })); m.frustumCulled = false; return m;
  }

  // ---- 仕上げ ----
  const full = m => { const s = new T.Scene(), g = new T.Mesh(new T.PlaneGeometry(2, 2), m); g.frustumCulled = false; s.add(g); return s; };
  const qm = (uniforms, fragmentShader, o = {}) => new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: VS, fragmentShader: 'precision highp sampler2D;\n' + fragmentShader, ...o });
  const HALF = o => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
  const AOF = `uniform sampler2D ao;uniform vec2 apx;float aoAt(vec2 v,float z){vec2 b=(floor(v/apx-.5)+.5)*apx;float s=0.,w=0.;vec2 f=(v-b)/apx;for(int i=0;i<4;i++){vec2 o=vec2(float(i%2),float(i/2));vec2 q=texture2D(ao,b+o*apx).xy;float k=(mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)+.02)*(1e-3+max(0.,1.-abs(q.y-z)/(z*.05+.002)));s+=q.x*k;w+=k;}return s/w;}
      vec3 shadeAO(vec3 c,float a,float k){float l=dot(c,vec3(.25,.65,.10));a=mix(1.,a,k*(1.-.45*smoothstep(.25,1.1,l)));vec3 r=c/max(max(c.r,max(c.g,c.b)),1e-4);return c*pow(vec3(a),1.35-.45*r);}`; // 明るく日の当たる所では、かげを弱める
  function Post(ren) {
    const cam = new T.Camera(), run = (s, t) => { ren.setRenderTarget(t); ren.render(s, cam); }; let W = 0, H = 0, light = false;
    const DEPTH = `uniform sampler2D d;uniform vec4 P;float lz(float z){return P.z*P.w/(P.w-z*(P.w-P.z));}`;
    // 重なりのかげ: 画面の1点から、まわりの物にどれだけ空をさえぎられるかを、奥行きの絵から求める(半分の細かさで計算する)
    const aoM = qm({ d: { value: null }, P: { value: new T.Vector4() }, px: { value: new T.Vector2() }, R: { value: .05 } }, `varying vec2 v;${DEPTH}uniform vec2 px;uniform float R;
      vec3 pos(vec2 u){vec2 S=vec2(textureSize(d,0));u=(floor(u*S+.25)+.5)/S;float z=lz(texture2D(d,u).x);return vec3((u*2.-1.)*P.xy*z,-z);}
      void main(){float z0=texture2D(d,v).x;if(z0>=1.){gl_FragColor=vec4(1.,6e4,0.,1.);return;}vec3 p=pos(v),l=p-pos(v-vec2(px.x,0.)),r=pos(v+vec2(px.x,0.))-p,b=p-pos(v-vec2(0.,px.y)),t=pos(v+vec2(0.,px.y))-p;
        vec3 V=normalize(-p),dx=abs(l.z)<abs(r.z)?l:r,dy=abs(b.z)<abs(t.z)?b:t,n=normalize(cross(dx,dy));float jm=max(abs(dx.z)/(length(dx.xy)+1e-6),abs(dy.z)/(length(dy.xy)+1e-6));n=normalize(mix(n,V,smoothstep(9.,26.,jm))); // ふちの点は、となりが遠い背景なので向きが求まらない。こちら向きとして扱う
       vec2 q=floor(gl_FragCoord.xy);float a=fract(52.9829189*fract(dot(q,vec2(.06711056,.00583715)))),e=fract(a*7.13+.37),asp=px.y/px.x,Rw=R*2.*P.y*-p.z,vis=0.;
        for(int s=0;s<3;s++){float f=(float(s)+a)*1.047198;vec2 D=vec2(cos(f),sin(f));vec3 dv=vec3(D,0.),od=dv-dot(dv,V)*V,ax=normalize(cross(od,V)),pn=n-ax*dot(n,ax);float ln=length(pn),cn=clamp(dot(pn,V)/max(ln,1e-4),0.,1.),g=sign(dot(od,pn))*acos(cn),c0=cos(g+1.570796),c1=cos(g-1.570796),m0=c0,m1=c1;
          for(int j=0;j<5;j++){float k=(float(j)+.3+.7*e)/5.;vec2 o=D*k*k*R*vec2(1./asp,1.)+D*px*1.5;vec3 u=pos(v+o)-p,w=pos(v-o)-p;float lu=length(u),lw=length(w);m0=max(m0,mix(c0,dot(u,V)/lu,clamp(1.6-1.6*lu/Rw,0.,1.)));m1=max(m1,mix(c1,dot(w,V)/lw,clamp(1.6-1.6*lw/Rw,0.,1.)));}
          float h0=-acos(clamp(m1,-1.,1.)),h1=acos(clamp(m0,-1.,1.)),sg=sin(g);vis+=ln*.25*(2.*cn+2.*(h0+h1)*sg-cos(2.*h0-g)-cos(2.*h1-g));}
        gl_FragColor=vec4(clamp(vis/3.,0.,1.),-p.z,0.,1.);}`);
    const blM = qm({ t: { value: null }, px: { value: new T.Vector2() } }, `varying vec2 v;uniform sampler2D t;uniform vec2 px;void main(){vec4 c=texture2D(t,v);float s=0.,w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 q=texture2D(t,v+vec2(float(x),float(y))*px).xy;float k=max(0.,1.-abs(q.y-c.y)/(c.y*.03+.002))*(3.2-length(vec2(float(x),float(y))));s+=q.x*k;w+=k;}gl_FragColor=vec4(w>0.?s/w:c.x,c.y,0.,1.);}`);
    // 遠くの景色: かげとかすみをのせる
    const coM = qm({ t: { value: null }, d: { value: null }, P: { value: new T.Vector4() }, ao: { value: null }, apx: { value: new T.Vector2() }, M: { value: new T.Matrix4() }, sun: { value: V(0, 1, 0) }, k: { value: 1 }, hz: { value: 1 } }, `varying vec2 v;uniform sampler2D t;${DEPTH}${AOF}uniform mat4 M;uniform vec3 sun;uniform float k,hz;
      void main(){vec3 c=min(texture2D(t,v).rgb,vec3(60.));float z=texture2D(d,v).x;if(z<1.){float L=lz(z);if(k>0.)c=shadeAO(c,aoAt(v,L),k);vec3 q=vec3((v*2.-1.)*P.xy,-1.);L*=length(q);vec3 w=mat3(M)*normalize(q);float s=max(0.,dot(w,sun));
        vec3 e=exp(-max(0.,L-40.)*vec3(.62,.86,1.34)*.85e-4*hz);c=c*e+(vec3(${HAZE})+vec3(.30,.24,.15)*pow(s,4.))*(1.-e);}gl_FragColor=vec4(c,1.);}`);
    // 光のにじみ: 明るい所の光がレンズの中で広がる
    const dnM = qm({ t: { value: null }, px: { value: new T.Vector2() }, f: { value: 0 } }, `varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float f;vec3 g(vec2 o){vec3 c=min(texture2D(t,v+o*px).rgb,vec3(30.));return c;}vec4 k(vec3 c){float w=f>.5?1./(1.+max(c.r,max(c.g,c.b))):1.;return vec4(c*w,w);}
      void main(){vec4 s=k(g(vec2(0.)))*.5+(k(g(vec2(-1.,-1.)))+k(g(vec2(1.,-1.)))+k(g(vec2(-1.,1.)))+k(g(vec2(1.,1.))))*.125;gl_FragColor=vec4(s.rgb/s.a,1.);}`);
    const upM = qm({ t: { value: null }, px: { value: new T.Vector2() } }, `varying vec2 v;uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;for(int i=0;i<4;i++){float a=float(i)*1.5708;c+=texture2D(t,v+vec2(cos(a),sin(a))*px).rgb*2.+texture2D(t,v+vec2(cos(a+.7854),sin(a+.7854))*1.414*px).rgb;}gl_FragColor=vec4(c/16.*.72,1.);}`, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true });
    const S = { ao: full(aoM), bl: full(blM), co: full(coM), dn: full(dnM), up: full(upM) };
    const rt = { w0: HALF(), w1: HALF(), n0: HALF(), n1: HALF(), c: HALF() }, mips = Array.from({ length: 6 }, () => HALF()); for (const k of ['w0', 'w1', 'n0', 'n1']) rt[k].texture.minFilter = rt[k].texture.magFilter = T.NearestFilter;
    function size(w, h) { if (w === W && h === H) return; W = w; H = h; const a = Math.ceil(w / 2), b = Math.ceil(h / 2); for (const k of ['w0', 'w1', 'n0', 'n1']) rt[k].setSize(a, b); rt.c.setSize(w, h); mips.forEach((m, i) => m.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); }
    const lens = (v, c) => v.set(Math.tan(c.fov / 114.59156) * c.aspect, Math.tan(c.fov / 114.59156), c.near, c.far);
    function occl(depth, c, a, b, R) { const u = aoM.uniforms; u.d.value = depth; lens(u.P.value, c); u.px.value.set(1 / W, 1 / H); u.R.value = R; run(S.ao, a); blM.uniforms.t.value = a.texture; blM.uniforms.px.value.set(1 / a.width, 1 / a.height); run(S.bl, b); return b.texture; }
    return {
      rt, size, get light() { return light; }, cut() { light = true; }, lens,
      // 景色の絵(src)に、かげとかすみをのせて to へ描く
      world(src, c, to, sun, sunk) { size(src.width, src.height); const u = coM.uniforms, on = !light && !sunk; if (on) u.ao.value = occl(src.depthTexture, c, rt.w0, rt.w1, .055); u.t.value = src.texture; u.d.value = src.depthTexture; lens(u.P.value, c); u.apx.value.set(1 / rt.w1.width, 1 / rt.w1.height); u.M.value.copy(c.matrixWorld); u.sun.value.copy(sun); u.k.value = on ? 1 : 0; u.hz.value = sunk ? 0 : 1; run(S.co, to); },
      near(src, c) { size(src.width, src.height); return light ? null : occl(src.depthTexture, c, rt.n0, rt.n1, .11); },
      bloom(tex) { const n = mips.length; for (let i = 0; i < n; i++) { const u = dnM.uniforms; u.t.value = i ? mips[i - 1].texture : tex; const w = i ? mips[i - 1].width : W, h = i ? mips[i - 1].height : H; u.px.value.set(1 / w, 1 / h); u.f.value = i ? 0 : 1; run(S.dn, mips[i]); } for (let i = n - 1; i > 0; i--) { upM.uniforms.t.value = mips[i].texture; upM.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height); run(S.up, mips[i - 1]); } return mips[0].texture; },
    };
  }

  // ---- 木 ----
  // 本物の木を、上半分のたくさんの向きから写した絵を使う。見る向きに近い4枚を混ぜて、こちらを向く板に貼る
  const KIND = { a: { N: 12, r: 13.9, cy: 9.7, h: 19.5 }, b: { N: 10, r: 2.65, cy: 2.278, h: 4.557 } };
  const TREEV = `attribute vec4 iP,iQ;attribute vec3 iC;uniform float N;uniform vec3 sun;varying vec2 u0,u1,u2,u3;varying vec4 fr,wt;varying vec3 vC;varying vec3 vR;varying vec2 vQ;
    vec3 dec(vec2 g){vec2 e=g/(N-1.)*2.-1.;float x=(e.x+e.y)*.5,z=(e.x-e.y)*.5;return normalize(vec3(x,max(1e-4,1.-abs(x)-abs(z)),z));}
    vec2 prj(vec3 p,vec2 g){vec3 d=dec(g),r=normalize(cross(vec3(0.,1.,0.),d)),u=cross(d,r);return vec2(dot(p,r),dot(p,u))*.5+.5;}
    vec3 place(vec3 eye){vec3 C=iP.xyz;float s=iP.w;vec3 D=normalize(eye-C),R=normalize(cross(vec3(0.,1.,0.),D)),U=cross(D,R),q=(R*position.x+U*position.y);mat2 m=mat2(iQ.x,iQ.y,-iQ.y,iQ.x);vec3 o=q,d=D;o.xz=m*o.xz;d.xz=m*d.xz;d.y=max(d.y,.02);
      vec3 a=d/(abs(d.x)+d.y+abs(d.z));vec2 g=(vec2(a.x+a.z,a.x-a.z)*.5+.5)*(N-1.),b=clamp(floor(g),0.,N-2.),f=clamp(g-b,0.,1.);f=smoothstep(.12,.88,f);fr=vec4(b,b+1.);u0=prj(o,b);u1=prj(o,b+vec2(1.,0.));u2=prj(o,b+vec2(0.,1.));u3=prj(o,b+1.);wt=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);return C+q*s;}`;
  const TREEF = `uniform float N;uniform sampler2D tA;varying vec2 u0,u1,u2,u3;varying vec4 fr,wt;vec2 cel(vec2 g,vec2 u){return (g+clamp(u,.004,.996))/N;}
    vec4 mixT(sampler2D t){return texture2D(t,cel(fr.xy,u0))*wt.x+texture2D(t,cel(fr.zy,u1))*wt.y+texture2D(t,cel(fr.xw,u2))*wt.z+texture2D(t,cel(fr.zw,u3))*wt.w;}
    vec4 mixA(){vec4 a=texture2D(tA,cel(fr.xy,u0)),b=texture2D(tA,cel(fr.zy,u1)),c=texture2D(tA,cel(fr.xw,u2)),d=texture2D(tA,cel(fr.zw,u3));vec4 w=wt*vec4(a.a,b.a,c.a,d.a);float s=dot(w,vec4(1.));return vec4((a.rgb*w.x+b.rgb*w.y+c.rgb*w.z+d.rgb*w.w)/max(s,1e-4),s);}`;
  function trees(sc, SUN, list) { // list: [x, y, z, 高さ, 向き, 色, 種類]
    const L = new T.TextureLoader(), tex = (f, s) => L.load('assets/textures/scenery/' + f + '.webp', t => { t.anisotropy = 8; if (s) t.colorSpace = T.SRGBColorSpace; t.needsUpdate = true; }), light = { sunC: { value: new T.Color(1, .94, .83) }, skyC: { value: new T.Color(.36, .45, .62) }, sun: { value: SUN } }, out = [];
    for (const k of ['a', 'b']) {
      const K = KIND[k], A = list.filter(t => t[6] === k), n = A.length; if (!n) continue; const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
      const P = new Float32Array(n * 4), Q = new Float32Array(n * 4), C = new Float32Array(n * 3), c = new T.Color(); A.forEach((t, i) => { const s = t[3] / K.h; P.set([t[0], t[1] + K.cy * s, t[2], K.r * s], i * 4); Q.set([Math.cos(t[4]), Math.sin(t[4]), 0, 0], i * 4); c.setRGB(...t[5]); C.set([c.r, c.g, c.b], i * 3); });
      g.setAttribute('iP', new T.InstancedBufferAttribute(P, 4)); g.setAttribute('iQ', new T.InstancedBufferAttribute(Q, 4)); g.setAttribute('iC', new T.InstancedBufferAttribute(C, 3));
      const u = { N: { value: K.N }, tA: { value: tex('tree_' + k + '_a', 1) }, tN: { value: tex('tree_' + k + '_n') }, tS: { value: tex('tree_' + k + '_s') }, ...light };
      const m = new T.ShaderMaterial({ uniforms: u, alphaToCoverage: true, shadowSide: T.DoubleSide, vertexShader: `${TREEV}void main(){vC=iC;vQ=iQ.xy;vec3 p=place(cameraPosition);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
        fragmentShader: `${TREEF}uniform sampler2D tN,tS;uniform vec3 sun,sunC,skyC;varying vec3 vC;varying vec2 vQ;void main(){vec4 a=mixA();vec2 fw=fwidth(u0)*${k === 'a' ? '256.' : '192.'};float l=max(0.,log2(max(fw.x,fw.y)+1e-4));a.a*=1.+l*.22;float al=clamp((a.a-.42)/max(fwidth(a.a),.02)+.5,0.,1.);if(al<.02)discard;
          vec3 nn=mixT(tN).rgb,vs=mixT(tS).rgb,n=vec3(nn.x*2.-1.,0.,nn.y*2.-1.);n.y=sqrt(max(.02,1.-dot(n.xz,n.xz)));n=normalize(n);vec2 so=mat2(vQ.x,vQ.y,-vQ.y,vQ.x)*sun.xz;vec3 S=vec3(so.x,sun.y,so.y);float az=atan(S.x,S.z);vec3 w=max(vec3(0.),(1.+2.*cos(az-vec3(0.,2.094395,4.18879)))/3.);w/=w.x+w.y+w.z;float sv=dot(vs,w);
          float nl=dot(n,S);vec3 c=a.rgb*vC*vec3(4.0,4.5,3.3),o=c*(sunC*sv*(max(0.,nl)*.78+.22)+skyC*nn.b*(.62+.38*n.y)*1.15+vec3(.10,.11,.06)*nn.b*(1.-n.y));o+=c*vec3(1.15,1.25,.35)*sunC*sv*.30*max(0.,.7-nl);gl_FragColor=vec4(o,al);}` });
      const me = new T.Mesh(g, m); me.frustumCulled = false; me.castShadow = true;
      me.customDepthMaterial = new T.ShaderMaterial({ uniforms: u, side: T.DoubleSide, vertexShader: `${TREEV}void main(){vec3 p=place(iP.xyz+sun*900.);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`, fragmentShader: `#include <packing>\n${TREEF}void main(){if(mixA().a<.45)discard;gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}` });
      sc.add(me); out.push({ me, P, g, A });
    }
    return { light, list: out };
  }

  // 幹の木肌: 縦に長い割れ目と、こけや色のむら
  function bark() {
    const m = new T.MeshStandardMaterial({ color: new T.Color(.21, .155, .115), roughness: 1, side: T.DoubleSide, envMapIntensity: .6 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=position*length(instanceMatrix[0].xyz);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vK;float kB;float kh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float kn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(kh(i),kh(i+vec3(1.,0.,0.)),f.x),mix(kh(i+vec3(0.,1.,0.)),kh(i+vec3(1.,1.,0.)),f.x),f.y),mix(mix(kh(i+vec3(0.,0.,1.)),kh(i+vec3(1.,0.,1.)),f.x),mix(kh(i+vec3(0.,1.,1.)),kh(i+1.),f.x),f.y),f.z);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {vec3 p=vK+(kn(vK*3.)-.5)*.10;float w=length(fwidth(vK)),a=clamp(1.4-w*14.,0.,1.),b=clamp(1.3-w*45.,0.,1.);float r=abs(kn(p*vec3(26.,4.5,26.))*2.-1.),f=kn(p*vec3(85.,22.,85.));kB=(smoothstep(.0,.42,r)-.72)*a+(f-.5)*.5*b;
        diffuseColor.rgb*=(1.+.62*kB)*(.80+.45*kn(vK*1.7));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.135,.060),.55*smoothstep(.55,.85,kn(vK*2.3+9.)));}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition),r0=cross(q1,normal),r1=cross(normal,q0);float d=dot(q0,r0),h=kB*.016;vec3 g=sign(d)*(dFdx(h)*r0+dFdy(h)*r1);vec3 n=abs(d)*normal-g;if(dot(n,n)>0.)normal=normalize(n);}`); }; return m;
  }
  // 近くの木。本物の葉のかたまりの位置に、葉の板を3枚ずつ置く
  function nearTrees(map) {
    const u8 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }, out = {}; let sd = 51; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (const k of ['a', 'b']) { const D = root.TREEDATA[k], A = new Int16Array(u8(D.leaf)), n = A.length / 5, p = [], N = [], u = [], c = [], ix = [], v = V(), a = V(), b = V();
      for (let i = 0; i < n; i++) { const x = A[i * 5] / 32767, y = A[i * 5 + 1] / 32767, z = A[i * 5 + 2] / 32767, s = A[i * 5 + 3] / 32767 * 2.15, ao = A[i * 5 + 4] / 32767; for (let q = 0; q < 3; q++) { v.set(r() - .5, r() * .9 - .1, r() - .5).normalize(); a.set(r() - .5, r() - .5, r() - .5).cross(v).normalize(); b.crossVectors(v, a); const e = s * (.8 + .4 * r()), X = x + (r() - .5) * s * .7, Y = y + (r() - .5) * s * .5, Z = z + (r() - .5) * s * .7, w = p.length / 3, sh = (.34 + .78 * ao) * (.8 + .4 * r()); for (const [i1, j1] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(X + (a.x * i1 + b.x * j1) * e, Y + (a.y * i1 + b.y * j1) * e, Z + (a.z * i1 + b.z * j1) * e); const nx = x * 1.2 + v.x * .5, ny = y * 1.2 + .45 + v.y * .5, nz = z * 1.2 + v.z * .5, l = Math.hypot(nx, ny, nz); N.push(nx / l, ny / l, nz / l); u.push(i1 * .5 + .5, j1 * .5 + .5); c.push(sh, sh, sh); } ix.push(w, w + 1, w + 2, w, w + 2, w + 3); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(ix);
      const m = new T.MeshStandardMaterial({ map, color: k === 'a' ? new T.Color(.30, .43, .11) : new T.Color(.27, .44, .13), alphaTest: .4, vertexColors: true, side: T.DoubleSide, roughness: .75, envMapIntensity: .8 }); m.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal*=faceDirection;').replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          outgoingLight+=diffuseColor.rgb*vec3(1.1,1.2,.4)*directionalLights[0].color*max(0.,.25-dot(normal,directionalLights[0].direction))*.07;
        #endif
        #include <opaque_fragment>`); };
      const tv = new Int16Array(u8(D.v)), t = new T.BufferGeometry(); t.setAttribute('position', new T.Float32BufferAttribute(Float32Array.from(tv, q => q / 32767), 3)); t.setIndex(new T.BufferAttribute(new Uint16Array(u8(D.i)), 1)); t.computeVertexNormals(); out[k] = [[g, m], [t, bark()]]; }
    return out;
  }
  // 家の壁: 外壁の板の段、雨だれの汚れ、土台
  function wall(std, map, big) {
    const m = std({ map }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vNo;varying float vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 iS=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vR=(position+vec3(0.,.5,0.))*iS;vNo=normal;vI=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR,vNo;varying float vI;float wB;float wh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float wn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wh(i),wh(i+vec2(1.,0.)),f.x),mix(wh(i+vec2(0.,1.)),wh(i+1.),f.x),f.y);}`).replace('#include <color_fragment>', `#include <color_fragment>
        float al=abs(vNo.x)>.5?vR.z:vR.x,gl=smoothstep(.10,.03,dot(diffuseColor.rgb,vec3(.333)));wB=0.;if(abs(vNo.y)<.5){float y=vR.y/${big ? '.9' : '.21'},w=fwidth(y),f=fract(y),k=clamp(1.3-w*1.6,0.,1.)*(1.-gl);wB=(smoothstep(.0,.12,f)-smoothstep(.88,1.,f)-.76)*k;diffuseColor.rgb*=1.-.30*smoothstep(.88,1.,f)*k;
          float st=wn(vec2(al*2.6+vI,vR.y*.22));diffuseColor.rgb*=1.-.26*smoothstep(.45,.95,st)*(1.-gl);diffuseColor.rgb*=mix(.62,1.,smoothstep(.0,${big ? '2.2' : '.9'},vR.y+wn(vec2(al*1.3,vI))*.5));${big ? '' : 'diffuseColor.rgb=mix(vec3(.27,.265,.25),diffuseColor.rgb,smoothstep(.38,.42,vR.y));'}diffuseColor.rgb*=.93+.14*wn(vec2(al,vR.y)*.7+vI);}`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(0.,1.,0.,0.)).xyz*wB*.25);'); }; return m;
  }
  // 髪: 毛すじの色むらと細い光。のっぺりした丸みに見えないようにする
  function hair(m) {
    m.roughness = .58; m.onBeforeCompile = s => {
      if (!m.map) return; // 写真を読む前は vMapUv が宣言されない
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nfloat hh(float x){return fract(sin(x*91.7)*43758.5453);}float hs(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hh(i),hh(i+1.),f);}float hB;').replace('#include <color_fragment>', `#include <color_fragment>
        {float u=vMapUv.x+sin(vMapUv.y*7.+hs(vMapUv.x*9.)*6.)*.006,w=fwidth(u);float a=clamp(1.3-w*70.,0.,1.),b=clamp(1.3-w*190.,0.,1.),c=clamp(1.3-w*520.,0.,1.);hB=(hs(u*46.)-.5)*a+(hs(u*130.+3.)-.5)*.8*b+(hs(u*380.+7.)-.5)*.7*c;diffuseColor.rgb*=1.+.95*hB;}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vMapUv),s1=dFdy(vMapUv);vec3 tu=q0*s1.y-q1*s0.y;float l=length(tu);if(l>0.)normal=normalize(normal+tu/l*sign(s0.x*s1.y-s1.x*s0.y)*hB*1.25);}`); }; m.needsUpdate = true; return m;
  }
  // 林全体。はしごの上からは絵の木を使い、落ちて34mより近づいた木だけ、葉の板でできた木に替える
  function grove(sc, SUN, treeP, { inst, trees: blobs, trunks, crown, trunk }) {
    const rnd = i => { const s = Math.sin(i * 91.7 + 3.1) * 43758.5453; return s - Math.floor(s); }, L = treeP.map(([x, z, s], i) => { const a = rnd(i), b = rnd(i + .37), big = s > 5 ? a < .7 : a < .25; return [x, 0, z, s * (big ? 1.5 : 1.65), b * 6.283, big ? [1.00 + .30 * rnd(i + .5), 1.32 + .24 * rnd(i + .6), 1.0 + .3 * rnd(i + .7)] : [1.02 + .30 * rnd(i + .5), 1.02 + .20 * rnd(i + .6), 1.0 + .3 * rnd(i + .7)], big ? 'a' : 'b', i]; });
    const T3 = trees(sc, SUN, L), NT = nearTrees(crown[1].map), NM = {}; for (const k of ['a', 'b']) { NM[k] = NT[k].map(([g, m]) => { const q = new T.InstancedMesh(g, m, 20); q.setColorAt(0, new T.Color(1, 1, 1)); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; sc.add(q); return q; }); }
    const at = new Map(); for (const g of T3.list) g.A.forEach((t, k) => at.set(t[7], [g, k, g.P[k * 4 + 3]])); let cand = [], on = '';
    const o = new T.Object3D(), c = new T.Color();
    return { light: T3.light, near(x, z) { cand = treeP.map((t, i) => i).filter(i => Math.hypot(treeP[i][0] - x, treeP[i][1] - z) < 75).slice(0, 60); },
      eye(p) { const l = cand.filter(i => { const t = treeP[i]; return Math.hypot(t[0] - p.x, t[2] - p.y, t[1] - p.z) < 34; }).slice(0, 18), k = l.join(); if (k === on) return; if (on) for (const i of on.split(',')) { const [g, n, w] = at.get(+i); g.P[n * 4 + 3] = w; g.g.attributes.iP.needsUpdate = true; } on = k; const cnt = { a: 0, b: 0 };
        for (const i of l) { const [g, n, w] = at.get(i), t = L[i], N = cnt[t[6]]++; o.position.set(g.P[n * 4], g.P[n * 4 + 1], g.P[n * 4 + 2]); o.scale.setScalar(w); o.rotation.set(0, t[4], 0); o.updateMatrix(); const [lf, tk] = NM[t[6]]; lf.setMatrixAt(N, o.matrix); tk.setMatrixAt(N, o.matrix); lf.setColorAt(N, c.setRGB(...t[5])); tk.setColorAt(N, c.setRGB(1, 1, 1)); g.P[n * 4 + 3] = 0; g.g.attributes.iP.needsUpdate = true; }
        for (const k of ['a', 'b']) for (const m of NM[k]) { m.count = cnt[k]; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } } };
  }

  const DEPTH = `uniform sampler2D d;uniform vec4 P;float lz(float z){return P.z*P.w/(P.w-z*(P.w-P.z));}`;
  // 1.2kmより先の土地。畑、林、町、川の続きを塗り、家や木を立体で置く
  const TOWN = 'sin(q.x*.0021+1.3)*cos(q.y*.0017-.6)+.5*sin(q.x*.0043+q.y*.0037+2.)', town = (x, z) => Math.sin(x * .0021 + 1.3) * Math.cos(z * .0017 - .6) + .5 * Math.sin(x * .0043 + z * .0037 + 2), rivZ = x => -238 + 30 * Math.sin(x / 330 + .5);
  function land(NOISE) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, envMapIntensity: .6 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;float wet;' + NOISE + 'float bx(vec2 p,float w,float a){vec2 f=abs(fract(p)-.5);return smoothstep(.5-w-a,.5-w+a,max(f.x,f.y));}').replace('#include <color_fragment>', `
        vec2 q=vGP.xz;float px=length(fwidth(q)),dz=q.y+238.-30.*sin(q.x/330.+.5);vec2 u=mat2(.96,-.28,.28,.96)*q,a=u/vec2(150.,64.);a.x+=floor(a.y)*.37;vec2 i=floor(a);float r=gh(vec3(i,1.)),r2=gh(vec3(i,5.));
        vec3 c=r<.28?vec3(.135,.175,.055):r<.5?vec3(.185,.205,.085):r<.66?vec3(.27,.225,.13):r<.85?vec3(.095,.14,.045):vec3(.23,.235,.11);c*=.8+.4*r2;c*=1.+.18*sin((r2<.5?u.x:u.y)*1.3)*clamp(1.4-px*.9,0.,1.);c=mix(c,vec3(.24,.23,.19),bx(a,.012,max(.004,px/150.))*.8);
        float t=smoothstep(.10,.22,${TOWN}+(gn(vec3(q*.012,3.))-.5)*.5);if(t>0.){vec2 b=u/vec2(13.4,15.5),k=floor(b);float h=gh(vec3(k,2.)),h2=gh(vec3(k,8.));vec3 rf=h<.3?vec3(.085,.10,.115):h<.52?vec3(.125,.13,.14):h<.62?vec3(.13,.082,.06):h<.84?vec3(.30,.29,.27):vec3(.10,.13,.055);rf*=.8+.5*h2;float e=bx(b,.13,max(.03,px/13.));vec3 tc=mix(rf,vec3(.17,.17,.15),e);tc=mix(tc,vec3(.155,.155,.145),smoothstep(3.,16.,px));tc=mix(tc,vec3(.20,.20,.195),bx(u/vec2(74.,38.),.045,max(.01,px/38.))*.9);c=mix(c,tc,t);}
        float fo=smoothstep(.60,.66,gn(vec3(q*.0026,11.))+(gn(vec3(q*.021,4.))-.5)*.16)*(1.-t);c=mix(c,vec3(.050,.072,.026)*(.55+.9*gn(vec3(q*.11,7.))),fo);
        float bk=smoothstep(-100.,-94.,dz)*(1.-smoothstep(196.,202.,q.y));c=mix(c,vec3(.135,.185,.055)*(.8+.4*gn(vec3(q*.03,6.))),bk);wet=1.-smoothstep(56.,60.,abs(dz));c=mix(c,vec3(.018,.044,.042),wet);c*=.86+.28*gn(vec3(q*.006,2.));diffuseColor.rgb=c;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(1.,.16,wet);'); };
    return m;
  }
  function farTown(inst, box, prism, std, facades) { // 遠くの家とビル
    let sd = 31; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, W = [], Rf = [], F = [[], [], []], Tr = [], C = Math.cos(.2838), S = Math.sin(.2838);
    for (let i = 0; i < 26000 && W.length < 5200; i++) { const a = r() * 6.283, d = 1240 + 2300 * r() ** 1.5, x0 = Math.sin(a) * d, z0 = -Math.cos(a) * d; if (town(x0, z0) < .24 || Math.abs(z0 - rivZ(x0)) < 120) continue; const u = (Math.floor((x0 * C - z0 * S) / 13.4) + .5) * 13.4, v = (Math.floor((x0 * S + z0 * C) / 15.5) + .5) * 15.5, x = u * C + v * S, z = -u * S + v * C, k = r();
      if (k < .035) { const n = Math.floor(r() * 3), h = [15, 24, 36][n]; F[n].push([x, h / 2 - 1.5, z, 30 + 24 * r(), h, 13, .2838, ['#e9e4da', '#d9d2c6', '#cfc6b8', '#e4e6e6'][Math.floor(r() * 4)]]); continue; }
      const w = 8 + 2.4 * r(), D = 7.6 + 2.4 * r(), h = r() < .85 ? 5.8 : 3.2, t = .2838 + (r() < .5 ? 0 : 1.5708); W.push([x, h / 2 - 1.5, z, w, h, D, t, ['#ece7dc', '#ddd5c6', '#cbbfae', '#e8e9e7', '#b9b2a6'][Math.floor(r() * 5)]]); Rf.push([x, h - 1.5, z, w + 1.3, 1.6 + .9 * r(), D + 1.3, t, ['#4c545c', '#5b6167', '#3f464d', '#6d4b3b', '#7b5a45', '#54606b'][Math.floor(r() * 6)]]); }
    for (let i = 0; i < 2600; i++) { const a = r() * 6.283, d = 1230 + 1900 * r() ** 1.4, x = Math.sin(a) * d, z = -Math.cos(a) * d; if (Math.abs(z - rivZ(x)) < 70) continue; Tr.push([x, z, 4 + 6 * r(), 0, 0]); }
    const M = [inst(box, std({ map: facades[0] }), W), inst(prism, std({ roughness: .6 }), Rf), ...F.map((f, i) => inst(box, std({ map: facades[i + 1] }), f))]; for (const m of M) m.castShadow = false; return { M, Tr, W, F };
  }
  // 瓦屋根: 瓦の段と列、棟、色むら
  function roof(std) {
    const m = std({ roughness: .62 }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vNo;varying float vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvNo=normal;vR=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vI=instanceMatrix[3].x*.37+instanceMatrix[3].z*.71;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR,vNo;varying float vI;float rN;float rh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}').replace('#include <color_fragment>', `#include <color_fragment>
        float g0=dot(diffuseColor.rgb,vec3(.3,.55,.15));diffuseColor.rgb=mix(vec3(g0),diffuseColor.rgb,.68)*(.82+.4*fract(vI));vec2 q=vec2(vR.x/.27,abs(vR.z)*1.12/.24),w=fwidth(q),f=fract(q);float fy=clamp(1.3-w.y*1.6,0.,1.),fx=clamp(1.3-w.x*1.6,0.,1.);
        rN=(f.y-.5)*fy;float e=smoothstep(.80,.98,f.y)*fy;diffuseColor.rgb*=1.-.42*e;diffuseColor.rgb*=1.-.22*smoothstep(.36,.5,abs(f.x-.5))*fx;diffuseColor.rgb*=1.+(rh(floor(q))-.5)*.34*fx*fy;diffuseColor.rgb*=.90+.2*rh(floor(q*vec2(.12,.2)));diffuseColor.rgb*=1.-.35*smoothstep(.22,.10,abs(vR.z));if(abs(vNo.x)>.6){diffuseColor.rgb=vec3(.50,.47,.41)*(.8+.35*fract(vI));rN=0.;}`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+(viewMatrix*vec4(0.,-1.,0.,0.)).xyz*rN*.30);'); }; return m;
  }
  // リボンの布地: 織り目、ふちの縫い目、日が透ける明るさ
  function cloth(g, n) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 32; const x = c.getContext('2d'); x.fillStyle = '#2b6fd0'; x.fillRect(0, 0, 256, 32); for (let i = 0; i < 256; i += 2) { x.fillStyle = i % 4 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,20,.10)'; x.fillRect(i, 0, 1, 32); } for (let j = 0; j < 32; j += 2) { x.fillStyle = 'rgba(0,0,20,.09)'; x.fillRect(0, j, 256, 1); } x.fillStyle = 'rgba(8,24,70,.35)'; x.fillRect(0, 0, 256, 3); x.fillRect(0, 29, 256, 3); x.fillStyle = 'rgba(210,225,255,.55)'; for (let i = 0; i < 256; i += 8) { x.fillRect(i, 4, 5, 1); x.fillRect(i, 27, 5, 1); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.anisotropy = 8; const u = []; for (let i = 0; i < n; i++) u.push(i * .6, 1, i * .6, 0); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2));
    const m = new T.MeshStandardMaterial({ map: t, side: T.DoubleSide, roughness: .82, envMapIntensity: .8 }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        #if NUM_DIR_LIGHTS > 0
          outgoingLight+=diffuseColor.rgb*directionalLights[0].color*max(0.,-dot(normal,directionalLights[0].direction))*.16; // 裏から当たった日が、布を透ける
        #endif
        #include <opaque_fragment>`); }; return m;
  }
  // 街の大通り(橋の続き)と、道ばたの車、並木
  function street(sc, inst, bx, zTop, zEnd, pathCars) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#a19f97'; g.fillRect(0, 0, 128, 512); g.fillStyle = '#5d5f62'; g.fillRect(20, 0, 88, 512); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '20,20,22' : '150,150,148'},.05)`; g.fillRect(20 + Math.random() * 84, Math.random() * 512, 2 + Math.random() * 4, 8 + Math.random() * 60); } g.fillStyle = '#e9e8e2'; g.fillRect(24, 0, 1.5, 512); g.fillRect(102, 0, 1.5, 512); g.fillStyle = '#d8b04a'; g.fillRect(63, 0, 2, 512); for (let y = 0; y < 512; y += 128) { g.fillStyle = '#e9e8e2'; g.fillRect(43, y, 1.5, 64); g.fillRect(84, y, 1.5, 64); } g.fillStyle = '#7f7d76'; for (const x of [2, 116]) for (let y = 0; y < 512; y += 64) g.fillRect(x, y, 10, 10);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.repeat.y = (zTop - zEnd) / 40; const m = new T.Mesh(new T.PlaneGeometry(26, zTop - zEnd).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: t, roughness: .9, envMapIntensity: .6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.position.set(bx, .0, (zTop + zEnd) / 2); m.receiveShadow = true; m.renderOrder = -6; sc.add(m);
    const p = [], n = [], k = [], ix = []; const bxx = (w, h, d, y, z, s) => { const b = new T.BoxGeometry(w, h, d), o = p.length / 3; b.translate(0, y, z); p.push(...b.attributes.position.array); n.push(...b.attributes.normal.array); for (let i = 0; i < 24; i++) { const v = i >= 8 && i < 12 ? 1 : s; k.push(v, v, v); } for (const q of b.index.array) ix.push(q + o); }; bxx(1.7, .72, 4.2, .62, 0, 1); bxx(1.5, .55, 2.2, 1.2, .2, .16); bxx(1.72, .3, 3.4, .2, 0, .05);
    const G = new T.BufferGeometry(); G.setAttribute('position', new T.Float32BufferAttribute(p, 3)); G.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); G.setAttribute('color', new T.Float32BufferAttribute(k, 3)); G.setIndex(ix); const M = inst(G, new T.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .1, envMapIntensity: 1 }), pathCars); sc.add(M);
  }
  // 橋の路面: 細かい砂利の粒、継ぎ目、白い線
  function deck(sc, bx, z0, z1) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), r = Math.random, k = 1024 / 9.6; g.fillStyle = '#5a5c5f'; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26; i++) { const x = r() * 1024, y = r() * 1024, q = 90 + r() * 200; for (const [ox, oy] of [[0, 0], [0, 1024], [0, -1024]]) { const h = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); h.addColorStop(0, i % 2 ? 'rgba(30,31,34,.20)' : 'rgba(140,140,138,.16)'); h.addColorStop(1, 'rgba(90,92,95,0)'); g.fillStyle = h; g.fillRect(0, 0, 1024, 1024); } }
    for (const x of [1.95, 3.55, 6.05, 7.65]) { const h = g.createLinearGradient((x - .5) * k, 0, (x + .5) * k, 0); h.addColorStop(0, 'rgba(35,36,40,0)'); h.addColorStop(.5, 'rgba(35,36,40,.22)'); h.addColorStop(1, 'rgba(35,36,40,0)'); g.fillStyle = h; g.fillRect((x - .5) * k, 0, k, 1024); } // タイヤの通る所
    g.fillStyle = '#e4e3dc'; g.fillRect(.45 * k, 0, .15 * k, 1024); g.fillRect(9 * k, 0, .15 * k, 1024); g.fillRect(4.73 * k, 0, .15 * k, 512);
    for (let i = 0; i < 52000; i++) { const v = r(); g.fillStyle = v < .5 ? `rgba(20,21,23,${.12 + .3 * r()})` : v < .92 ? `rgba(165,164,158,${.10 + .28 * r()})` : `rgba(200,192,176,${.2 + .3 * r()})`; const q = 1 + r() * 2.2; g.fillRect(r() * 1024, r() * 1024, q, q); }
    g.strokeStyle = 'rgba(18,18,20,.55)'; for (let i = 0; i < 5; i++) { let x = r() * 1024, y = r() * 1024; g.lineWidth = .8 + r() * 1.4; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 16; j++) g.lineTo(x += (r() - .5) * 34, y += r() * 26); g.stroke(); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapT = T.RepeatWrapping; t.anisotropy = 16; t.repeat.y = (z0 - z1) / 10; const m = new T.Mesh(new T.PlaneGeometry(9.6, z0 - z1).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: t, roughness: .88, envMapIntensity: .6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.position.set(bx, 7.876, (z0 + z1) / 2); m.receiveShadow = true; sc.add(m);
  }
  // 影の計算の範囲(まわり約430m)より外の、建物と木が地面に落とす影。重なっても二重に濃くならないようにする
  function groundShade(SUN, boxes, blobs) {
    const p = [], ix = [], ox = -SUN.x / SUN.y, oz = -SUN.z / SUN.y, hull = P => { P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = []; for (const q of P) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } const n = h.length + 1; for (const q of P.slice(0, -1).reverse()) { while (h.length >= n && cr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
    const add = (P, y) => { const h = hull(P), k = p.length / 3; for (const q of h) p.push(q[0], y, q[1]); for (let i = 2; i < h.length; i++) ix.push(k, k + i, k + i - 1); };
    for (const [x, , z, w, h, d, a, y, ex] of boxes) { const c = Math.cos(a), s = Math.sin(a), P = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const u = i * w / 2, v = j * d / 2, X = x + u * c + v * s, Z = z - u * s + v * c; P.push([X, Z], [X + ox * (h + ex), Z + oz * (h + ex)]); } add(P, y); }
    for (const [x, z, s, y] of blobs) { const P = []; for (let i = 0; i < 9; i++) { const a = i * .698, r = s * .55 * (.8 + .3 * Math.sin(x * 3 + i * 2.1)); P.push([x + ox * s + Math.cos(a) * r, z + oz * s + Math.sin(a) * r]); } add(P, y); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: new T.Color(.40, .46, .58), toneMapped: false, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.ZeroFactor, blendDst: T.SrcColorFactor, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, stencilWrite: true, stencilRef: 1, stencilFunc: T.NotEqualStencilFunc, stencilZPass: T.ReplaceStencilOp })); m.frustumCulled = false; m.renderOrder = -5; return m;
  }

  root.Gfx = { get on() { return !!U.uSky.value && !!root.TREEDATA; }, cloth, wall, hair, roof, deck, street, land, farTown, groundShade, GLSL: DEPTH + AOF, grove, mountains, Post, sky, SKYG, U, trees, HAZE, KIND,
    load: () => Promise.all([new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/data/treedata.js'; s.onload = ok; s.onerror = no; document.head.append(s); }), new T.TextureLoader().loadAsync('assets/textures/scenery/sky.jpg').then(t => { t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping; t.generateMipmaps = false; t.minFilter = T.LinearFilter; U.uSky.value = t; return t; })]) };
})(globalThis);

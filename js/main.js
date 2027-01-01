// 画面、操作、音、進行。計算は physics.js、景色は world.js、手元は rig.js、人は bones.js。
{
  const tr = Home.t;
  const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mem = { get(k, d) { try { return JSON.parse(localStorage.getItem('ladder50.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ladder50.' + k, JSON.stringify(v)); } catch { /* 保存できない環境では記録を残さない */ } } };
  let calm = matchMedia('(prefers-reduced-motion: reduce)').matches; const touchy = matchMedia('(pointer: coarse)').matches;
  let L = 100, flip = mem.get('flip3', true), lastTouch = touchy;
  let best = mem.get('best12', {});
  let state = 'title', mode = 'custom', sim = demo();
  function demo() { return new LadderSim('easy', { wind: .25, gust: .3, p: { grow: 0 } }, 4); }

  // ---- 描画 ----
  let ren, world, rig, react, vr, fail = '';
  function renderer(canvas) {
    return new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  }
  try {
    if (!self.THREE) throw new Error('three.js');
    ren = renderer($('view'));
  } catch {
    fail = self.THREE ? 'webgl' : 'error';
    Home.fail(fail);
  }
  // 一部の WebView は浮動小数点の描画先を作れない。軽量表示と通常の色バッファを使う。
  const hasHDR = r => r?.capabilities.isWebGL2 && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'));
  const hdr = hasHDR(ren);
  const bufferType = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const quality = setupQuality(mem, hdr, touchy, changeGraphics);
  let lite = quality.lite, switching = false;
  let ratio = 1, scale = 1;
  const camN = fail ? null : new THREE.PerspectiveCamera(70, 1, .025, 1500), camF = fail ? null : new THREE.PerspectiveCamera(70, 1, 1.2, 40000), camI = fail ? null : new THREE.PerspectiveCamera(27, 1, .1, 200);
  function size() {
    if (vr?.busy || !ren || !innerWidth || !innerHeight) return;
    // 高密度タブレット・大画面で複数の描画先がメモリを使い切るのを防ぐ。
    const w = innerWidth, h = innerHeight;
    ratio = scale * Math.min(devicePixelRatio || 1, lite ? 1.5 : 2, Math.sqrt((lite ? 1500000 : 2600000) / (w * h)));
    ren.setPixelRatio(ratio); ren.setSize(w, h, false); const a = w / h, v = 2 * Math.atan(Math.max(Math.tan(.56), Math.tan(.545) / a)) * 57.3; fov = Math.min(104, v); for (const c of [camN, camF]) c.aspect = a;
    // 描き直し用の画面は、作り直さずに大きさだけを変える(作り直すと、描く準備がやり直しになって止まる)
    ren.getDrawingBufferSize(dbs); if (blur && (blur.w !== dbs.x || blur.h !== dbs.y)) { blur.rt.setSize(blur.w = dbs.x, blur.h = dbs.y); blur.has = false; } if (post && (post.w !== dbs.x || post.h !== dbs.y)) { post.rt.setSize(post.w = dbs.x, post.h = dbs.y); post.m.uniforms.A.value = dbs.x / dbs.y; } }
  const dbs = self.THREE && new THREE.Vector2(); let newScale = 0, cuts = 0, before = 0, seen2 = 0; // newScale: 次のコマの始めに変える細かさ
  let fov = 70, zoom = 1;

  // ---- 速さによる画面のぶれ ----
  // 1つ前のコマと今のコマで、同じ地面の点が画面のどこからどこへ動いたかを求め、その向きにぼかす
  const placed = { x: 0, z: 0, on: false }; const lastQ0 = self.THREE && new THREE.Quaternion();
  // 落ちる場面で使う描き方を、始まる前にすべて1回ずつ小さく描いておく。落ちる瞬間に準備が走ると、画面が止まるため
  let cold = true;
  function warmAll() {
    cold = false; react.prep(); if (world.gfx) world.sun.shadow.needsUpdate = true; const was = [], see = s => s.traverse(o => { if (o === s) return; was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }), man = rig.man.group, h0 = rig.all.parent, m0 = man.parent, t = new THREE.WebGLRenderTarget(64, 64, { type: bufferType }), ac = ren.autoClear; ren.autoClear = true;
    const both = () => { for (const [s, c] of [[world.scene, camF], [rig.scene, camN]]) { ren.setRenderTarget(t); ren.render(s, c); } };
    see(world.scene); see(rig.scene); both(); if (lite) { ren.setRenderTarget(null); ren.render(world.scene, camF); ren.render(rig.scene, camN); }
    world.scene.add(rig.all); rig.scene.add(man); both(); world.scene.add(man); ren.setRenderTarget(t); ren.render(world.scene, camF); world.scene.updateMatrixWorld(); for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } h0.add(rig.all); m0.add(man);
    const u = eyeS.under; eyeS.under = 1; const to = target(); ren.autoClear = false; if (world.gfx) { drawPC(.016, 0, true); drawPC(.016, 0, false); } else renderFall(.016, 0, to); if (lite) renderFall(.016, 0, null); showPost(0); eyeS.under = u; if (blur) blur.has = false; ren.setRenderTarget(null); ren.autoClear = ac; t.dispose();
  }
  let blur = null, air = null, warmed = false;
  function makeBlur() {
    const q = new THREE.Vector2(); ren.getDrawingBufferSize(q); const d = new THREE.DepthTexture(q.x, q.y, THREE.UnsignedInt248Type); d.format = THREE.DepthStencilFormat;
    const rt = new THREE.WebGLRenderTarget(q.x, q.y, { type: bufferType, depthTexture: d, stencilBuffer: true, samples: lite ? 0 : 4 });
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...world.splash.U, uw: { value: 0 }, cp: { value: new THREE.Vector3() }, t: { value: rt.texture }, d: { value: d }, inv: { value: new THREE.Matrix4() }, prev: { value: new THREE.Matrix4() }, k: { value: 0 }, tun: { value: 0 } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 v;uniform sampler2D t,d;uniform mat4 inv,prev;uniform float k,tun,uw,uW,uT;uniform vec3 cp;${world.splash.GLSL}
        void main(){float z=texture2D(d,v).x;vec4 w=inv*vec4(v*2.-1.,z*2.-1.,1.);w/=w.w;vec4 p=prev*vec4(w.xyz,1.);
          vec2 m=p.w>0.?(v-(p.xy/p.w*.5+.5))*k:vec2(0.);float l=length(m);m*=min(1.,.11/max(l,1e-5));
          float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));vec3 c=vec3(0.);
          const int N=${lite ? 9 : 16};for(int i=0;i<N;i++){vec2 q=v-m*((float(i)+j)/float(N)-.5);c+=min(texture2D(t,clamp(q,.001,.999)).rgb,vec3(12.));}c/=float(N);
          if(uw>.5&&z<.99999){vec3 q=w.xyz-cp;float L=length(q),dp=max(0.,uW-w.y);c=c*exp(-SIG*(L+dp*.45))*vec3(.60,.84,.76)*(.50+1.7*caus(w.xz+uS.xz/uS.y*dp,uT)*exp(-dp*.25))+vol(q/L,dp)*(1.-exp(-SIG*L));} // 水の中の体: 離れるほど水の色になり、ゆれる光の網が当たる
          float e=length((v-.5)*vec2(1.15,1.));c*=1.-tun*smoothstep(.28,.72,e);
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const s = new THREE.Scene(), g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); g.frustumCulled = false; s.add(g); return { rt, m, s, cam: new THREE.Camera(), last: new THREE.Matrix4(), now: new THREE.Matrix4(), has: false, w: q.x, h: q.y };
  }
  // パソコンの描画: 景色 → かげとかすみ → (落ちる間は)ぶれ → 手前のはしごと体 → 仕上げ
  let gp = null, gBg = null, gBuf = null;
  function drawPC(real, dt, falling, simpleFall = false) {
    const motionBlur = falling && !simpleFall;
    const to = target(); if (!gp) { gp = Gfx.Post(ren); gBuf = new THREE.WebGLRenderTarget(4, 4, { type: bufferType, depthBuffer: false }); gBg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.);}' })); gBg.frustumCulled = false; gBg.renderOrder = -1e6; rig.scene.add(gBg); }
    if (!blur || blur.w !== post.w || blur.h !== post.h) { if (blur) { blur.rt.dispose(); blur.m.dispose(); } blur = makeBlur(); } if (gBuf.width !== post.w || gBuf.height !== post.h) gBuf.setSize(post.w, post.h); gBg.visible = false;
    if (motionBlur) blurSet(real, 0); else blur.has = false;
    ren.setRenderTarget(blur.rt); ren.clear(); if (world.sunk) world.dive(rig.all, rig.man.group, react.group); ren.render(world.scene, camF); if (world.sunk) world.rise();
    gp.world(blur.rt, camF, gp.rt.c, world.SUN, world.sunk); if (motionBlur) { blur.m.uniforms.t.value = gp.rt.c.texture; ren.setRenderTarget(gBuf); ren.render(blur.s, blur.cam); }
    gBg.material.uniforms.t.value = (motionBlur ? gBuf : gp.rt.c).texture; gBg.visible = true; ren.setRenderTarget(to); ren.clear(); ren.render(rig.scene, camN); gBg.visible = false;
    // 高画質のスマホでも、負荷が高い落下中は光のにじみと手前の陰影を省く。
    const u = post.m.uniforms, a = simpleFall ? null : gp.near(to, camN); u.kN.value = a ? 1 : 0; u.ao.value = a; u.apx.value.set(1 / gp.rt.n1.width, 1 / gp.rt.n1.height); gp.lens(u.P.value, camN);
    u.bl.value = simpleFall ? to.texture : gp.bloom(to.texture);
    showPost(dt);
  }
  let post = null; const eyeS = { lid: 0, to: 0, soft: 0, wet: 0, sp: 0, under: 0, veil: 0 };
  function makePost(w, h) {
    const G = world.gfx, dt = G ? new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type) : null; if (dt) dt.format = THREE.DepthStencilFormat; const rt = new THREE.WebGLRenderTarget(w, h, { type: bufferType, samples: lite ? 0 : 4, ...(G ? { depthTexture: dt, stencilBuffer: true } : {}) });
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, A: { value: w / h }, T: { value: 0 }, sp: { value: 0 }, lid: { value: 0 }, soft: { value: 0 }, wet: { value: 0 }, under: { value: 0 }, veil: { value: 0 }, ex: { value: 1 }, ...(G ? { d: { value: dt }, P: { value: new THREE.Vector4() }, ao: { value: null }, apx: { value: new THREE.Vector2() }, kN: { value: 0 }, bl: { value: null } } : {}) }, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 v;uniform sampler2D t;uniform float A,T,sp,lid,soft,wet,under,veil,ex;${G ? Gfx.GLSL + 'uniform float kN;uniform sampler2D bl;' : ''}
        float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float puf(vec2 p){float a=n(p)*.42;p=p*1.9+3.1;a+=abs(n(p)*2.-1.)*.30;p=mat2(1.7,1.1,-1.1,1.7)*p+5.;a+=abs(n(p)*2.-1.)*.20;p=mat2(1.7,1.1,-1.1,1.7)*p+2.;a+=abs(n(p)*2.-1.)*.13;p=mat2(1.8,1.2,-1.2,1.8)*p+7.;return a+n(p)*.09;} // もこもこした泡のかたまり
        float bub(vec2 p,float dn){vec2 i=floor(p),f=fract(p)-.5;float a=h(i+3.7);if(a>dn)return 0.;float q=h(i+91.3),r=.06+.27*q*q*q;vec2 d=f-(vec2(h(i+17.1),h(i+41.9))-.5)*(.92-2.*r);float L=length(d)/r;if(L>1.)return 0.;return (1.-smoothstep(.80,1.,L))*(.16+.62*smoothstep(.35,.92,L))+.9*(1.-smoothstep(0.,.34,length(d/r-vec2(-.30,.38))));} // 小さい泡の一群。ふちと、光の点が明るい
        void main(){vec2 c=(v-.5)*vec2(A,1.)/max(1.,A*.62);float e=smoothstep(.20,.62,length(c));
          // 風で出た涙と、水の中のゆらぎ
          vec2 w=vec2(n(v*vec2(11.,4.)+vec2(0.,T*2.6))-.5,n(v*vec2(8.,5.)+vec2(7.,T*3.1))-.5),p=v+w*wet*e*.020+under*vec2(sin(v.y*17.+T*2.1),cos(v.x*13.+T*1.7))*.0045;
          float r=soft*.030+e*(sp*.0045+wet*.004)+under*.0035;vec3 col=vec3(0.);
          if(r<.0006)col=min(texture2D(t,p).rgb,vec3(14.));else{float a=h(gl_FragCoord.xy)*6.283;for(int i=0;i<14;i++){float f=float(i)+.5,k=sqrt(f/14.)*r,g=f*2.39996+a;col+=min(texture2D(t,clamp(p+vec2(cos(g)/A,sin(g))*k,.001,.999)).rgb,vec3(14.));}col/=14.;}
          ${G ? 'float zN=texture2D(d,p).x;if(kN>0.&&zN<1.)col=shadeAO(col,aoAt(p,lz(zN)),kN);col=mix(col,texture2D(bl,p).rgb,.055);' : ''}
          if(veil>.01){ // 入った直後は、白い泡まじりの水が目の前を激しく流れる
            // 沈む速さが落ちるのに合わせて、流れも遅くなる。遠い泡ほどゆっくり流れる
            vec2 z0=(v-.5)*vec2(A,1.);float go=(1.-veil)*3.4,st=1.+7.*veil*veil;vec2 fq=z0*vec2(3.4,3.4/(1.+1.6*veil))-vec2(-3.,go*1.5);
            vec2 wr=vec2(n(fq*1.3+vec2(1.7,T*.7)),n(fq*1.3+vec2(8.3,-T*.6)))-.5;fq+=wr*.45;float im=puf(fq),li=puf(fq+vec2(.05,.16)),fd=1.-veil;
            float cov=smoothstep(.30-veil*.55+fd*.22,.62-veil*.42+fd*.25,im)*smoothstep(.02,.30,veil),sh=clamp(.60+(im-li)*2.6+(im-.45)*.5,0.,1.);
            col=mix(col,mix(vec3(.15,.33,.28),vec3(.80,.95,.90),sh),cov*(.10+.87*pow(veil,.7)));
            float b=0.,k=0.;for(int i=0;i<5;i++){float f=float(i),sc=6.5*pow(1.85,f);vec2 q=z0*sc-vec2(f*3.7,go*sc*(1.05-f*.17));q.y/=st;float g=bub(q,.34+.52*veil-f*.02);b+=g*(1.-.10*f);}
            col+=vec3(.50,.66,.60)*min(b,1.6)*(.30+.55*sqrt(veil));}
          col*=ex; float l=dot(col,vec3(.25,.65,.10));col=mix(vec3(l),col,${G ? '1.0' : '.88'});col=.18*pow(max(col,0.)*${G ? '1.10' : '1.'}/.18,vec3(${G ? '1.13' : '1.07'})); // 目で見た明るさに近い、少し落ち着いた色
          col*=1.-e*(.10+.34*sp);
          // まぶた。上のほうが大きく動く
          float o=1.05-lid*1.12+.35*(1.-smoothstep(0.,.12,lid)),x=(v.x*2.-1.)*.55,u=1.-x*x,top=.5+o*.66*u-lid*.06,bot=.5-o*.60*u-lid*.05;float s=.012+.055*lid;col*=smoothstep(-s,s,top-v.y)*smoothstep(-s,s,v.y-bot);
          gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb+=(h(gl_FragCoord.xy+fract(T*7.)*vec2(311.,173.))-.5)*.016;
        }` });
    const s = new THREE.Scene(), g = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); g.frustumCulled = false; s.add(g); return { rt, m, s, w, h };
  }
  function target() { const q = new THREE.Vector2(); ren.getDrawingBufferSize(q); if (!post || post.w !== q.x || post.h !== q.y) { if (post) { post.rt.dispose(); post.m.dispose(); } post = makePost(q.x, q.y); } return post.rt; }
  function showPost(dt) { const u = post.m.uniforms, e = eyeS; e.lid += (e.to - e.lid) * Math.min(1, dt * (e.to > e.lid ? 26 : 11)); { const c = camN.position, w = world.canopy(c.x, c.y, c.z) ? 3.4 : 1; e.ex = (e.ex || 1) + (w - (e.ex || 1)) * Math.min(1, dt * (w > 1 ? 14 : 3)); u.ex.value = e.ex; } u.T.value = clock; for (const k of ['sp', 'lid', 'soft', 'wet', 'under', 'veil']) u[k].value = calm && k !== 'under' && k !== 'veil' ? e[k] * .4 : e[k]; ren.setRenderTarget(null); ren.clear(); ren.render(post.s, blurCam); }
  const blurCam = self.THREE && new THREE.Camera();
  function blurSet(real, speed) {
    const q = new THREE.Vector2(); ren.getDrawingBufferSize(q); if (!blur || blur.w !== q.x || blur.h !== q.y) { if (blur) { blur.rt.dispose(); blur.m.dispose(); } blur = makeBlur(); }
    camF.matrixWorldInverse.copy(camF.matrixWorld).invert(); blur.now.multiplyMatrices(camF.projectionMatrix, camF.matrixWorldInverse); const u = blur.m.uniforms;
    u.inv.value.copy(blur.now).invert(); u.prev.value.copy(blur.has ? blur.last : blur.now); u.k.value = calm ? 0 : clamp((lite ? .021 : .013) / Math.max(real, .004), 0, 1.6); u.tun.value = lite ? clamp(speed / 30, 0, 1) * .55 : 0; blur.last.copy(blur.now); blur.has = true;
    u.uw.value = world.sunk ? 1 : 0; u.cp.value.copy(camF.position);
  }
  function renderFall(real, speed, to = null) {
    blurSet(real, speed); ren.setRenderTarget(blur.rt); ren.clear(); if (world.sunk) world.dive(rig.all, rig.man.group, react.group); ren.render(world.scene, camF); if (world.sunk) world.rise(); ren.setRenderTarget(to); ren.clear(); ren.render(blur.s, blur.cam);
  }

  // ---- 操作 ----
  const keys = new Set(), mouse = { x: 0, y: 0 }, touch = new Map(), VIEWS = [-21, -40, -76, 0]; let view = 0;
  let cv = $('view');
  // 端末やブラウザの機能(長押しメニュー、文字の選択、ダブルタップとピンチの拡大、引っぱって更新)を止める
  const stop = e => { if (e.cancelable && !$('sharing').contains(e.target)) e.preventDefault(); };
  for (const n of ['contextmenu', 'selectstart', 'dragstart', 'dblclick', 'gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(n, stop, { passive: false });
  function bindCanvas() {
    for (const n of ['touchstart', 'touchmove', 'touchend']) cv.addEventListener(n, stop, { passive: false });
    cv.addEventListener('pointerdown', e => { if (state !== 'play') return; const tc = e.pointerType !== 'mouse'; lastTouch = tc; if (falls()) { if (lk.id === null) lookStart(e, true); return; } if (tc) { touch.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: 0, y: 0 }); } });
  }
  bindCanvas();
  // 一時停止中の背景タップ。指を離してから再開し、同じ操作で移動や落下スキップをさせない。
  let resumeTap = null;
  const onPausedScreen = e => state === 'pause' && e.target === cv && !$('qualityDialog').hasAttribute('open');
  const moved = (e, tap) => Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12;
  addEventListener('pointerdown', e => {
    resumeTap = onPausedScreen(e) && e.isPrimary && e.button === 0
      ? { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp } : null;
  });
  addEventListener('pointermove', e => {
    if (resumeTap?.id === e.pointerId && moved(e, resumeTap)) resumeTap = null;
  });
  addEventListener('pointercancel', () => { resumeTap = null; });
  addEventListener('pointerup', e => {
    const tap = resumeTap;
    resumeTap = null;
    if (tap?.id === e.pointerId && onPausedScreen(e) && !moved(e, tap) && e.timeStamp - tap.time < 600) pause(false);
  });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) stop(e); }, { passive: false });
  const REACH = 55; // 指をこの距離(px)動かすと力が1、その2倍で最大の2
  addEventListener('pointermove', e => { if (falls()) { if (e.pointerId === lk.id) lookMove(e); else if (lk.id === null && e.buttons) lookStart(e, false); return; } if (e.pointerType !== 'mouse') { const t = touch.get(e.pointerId); if (t) { t.x = (e.clientX - t.x0) / REACH; t.y = (e.clientY - t.y0) / REACH; } return; } // 円の中心は、触った場所から動かさない
    if (state !== 'play' || touch.size || e.target !== cv) return;
    lastTouch = false;
    const r = Math.min(innerWidth, innerHeight) * .40; let x = (e.clientX - innerWidth / 2) / r, y = (e.clientY - innerHeight / 2) / r; const d = Math.hypot(x, y), k = d < .05 ? 0 : 2 * Math.min(1, (d - .05) / .95) / d; mouse.x = x * k; mouse.y = y * k; });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { lookEnd(e, n === 'pointercancel'); touch.delete(e.pointerId); });
  addEventListener('keydown', e => { if (vr?.busy || $('qualityDialog').hasAttribute('open') || state === 'title' || state === 'over' || (e.target instanceof HTMLButtonElement && /^(Space|Enter)$/.test(e.code))) return; const k = e.code; if (/^(Key[WASD]|Arrow|Space)/.test(k)) e.preventDefault(); if (e.repeat) return; if (falls() && (k === 'Space' || k === 'Enter')) { e.preventDefault(); if (performance.now() - lk.since > 450) skip(); return; } keys.add(k); if (k === 'KeyV') nextView(); if (falls() && /^Digit[1-4]$/.test(k)) { fv = +k[5] - 1; viewName(); } if (k === 'KeyP' || k === 'Escape') pause(state === 'play'); });
  addEventListener('keyup', e => keys.delete(e.code));
  const dropAll = () => { keys.clear(); touch.clear(); mouse.x = mouse.y = 0; lk.id = null; resumeTap = null; };
  addEventListener('blur', dropAll);
  document.addEventListener('visibilitychange', () => { if (!vr?.busy && document.hidden && state === 'play') pause(true); });
  // 落ちている間: スワイプ(ドラッグ)した向きを見回す。動かさずに離したら、結果までとばす
  const lk = { id: null, x: 0, y: 0, x0: 0, y0: 0, t0: 0, tap: false, yaw: 0, pitch: 0, sy: 0, sp: 0, since: 0 };
  const falls = () => state === 'play' && sim.phase !== 'hold';
  const lookBy = (x, y) => { lk.yaw = clamp(lk.yaw - x, -2.7, 2.7); lk.pitch = clamp(lk.pitch - y, -1.5, 1.5); };
  function lookStart(e, tap) { Object.assign(lk, { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, tap: tap && e.timeStamp - lk.since > 450 }); }
  function lookMove(e) { const k = 2.6 / Math.min(innerWidth, innerHeight); lookBy((e.clientX - lk.x) * k, (e.clientY - lk.y) * k); lk.x = e.clientX; lk.y = e.clientY; if (Math.hypot(lk.x - lk.x0, lk.y - lk.y0) > 12) lk.tap = false; }
  function lookEnd(e, cancel) { if (e.pointerId !== lk.id) return; lk.id = null; if (!cancel && lk.tap && falls() && e.timeStamp - lk.t0 < 600) skip(); }
  function skip() { for (let i = 0; i < 600 && sim.phase !== 'down'; i++) sim.advance(.1); finish(); }
  function readInput() {
    const k = (...a) => a.some(c => keys.has(c)) ? 1 : 0; let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), z = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'); const I = sim.input;
    if (touch.size) { let a = 0, b = 0; for (const t of touch.values()) { a += t.x; b += t.y; } const m = Math.max(1, Math.hypot(a, b) / 2), sg = flip ? -1 : 1; x = sg * a / m; z = sg * b / m; } else if (!x && !z && !lastTouch) { x = mouse.x; z = mouse.y; }
    const keyed = !touch.size && k('KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft', 'KeyS', 'ArrowDown', 'KeyW', 'ArrowUp'), q = keyed ? .10 : .5; if (keyed) { x *= 1.5; z *= 1.5; } // キーは少しずつ効かせる
    I.x += (clamp(x, -2, 2) - I.x) * q; I.z += (clamp(z, -2, 2) - I.z) * q;
    if (touch.size || keyed) return; const soft = clamp((sim.t - .8) / 2.5, 0, 1); I.x *= Math.max(soft, .001) ** .3; I.z *= Math.max(soft, .001) ** .3; // マウスだけ、始まってすぐは、カーソルの位置で急に傾かないようにする
  }
  const ARW = { u: 0, r: 90, d: 180, l: 270 }, WORD = { u: 'up', d: 'down', l: 'left', r: 'right' }, OPP = { u: 'd', d: 'u', l: 'r', r: 'l' };
  const arw = k => `<svg width="26" height="26" viewBox="-13 -13 26 26" aria-hidden="true"><path transform="rotate(${ARW[k]})" d="M0-11 9 1H4V11H-4V1H-9Z" fill="currentColor"/></svg>`;
  // 今どちらへ動かせば玉が真ん中へ戻るか。指を動かす向きで返す
  const near = (x, y, m) => Math.hypot(x, y) < m ? '' : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'r' : 'l') : (y > 0 ? 'd' : 'u');
  const need = m => { const k = near(-ballAt.x / sim.safeX, -ballAt.z / sim.safeZ, m); return k && lastTouch && flip ? OPP[k] : k; };
  function guide() { // 始めの30秒は、ずれが大きいときは動かす向きを出す
    const k = state === 'play' && sim.phase === 'hold' && sim.t < 30 ? need(guide.k ? .2 : .32) : ''; if (k === guide.k) return; guide.k = k; $('guide').innerHTML = k ? `${arw(k)}<b>${tr(WORD[k])}</b>` : '';
  }
  function sticks() { // 触った所に、動かせる範囲の輪を出す
    const B = $('sticks'); while (B.children.length < touch.size) { const d = document.createElement('div'); d.className = 'stick'; d.append(document.createElement('i')); B.append(d); } while (B.children.length > touch.size) B.lastChild.remove();
    let i = 0; for (const t of touch.values()) { const d = B.children[i++], m = Math.max(1, Math.hypot(t.x, t.y) / 2); d.style.left = t.x0 + 'px'; d.style.top = t.y0 + 'px'; d.firstChild.style.transform = `translate(${t.x / m * REACH}px,${t.y / m * REACH}px)`; }
  }
  const showFlip = () => { $('bflip').textContent = tr(flip ? 'reverse' : 'direct'); }; $('bflip').hidden = !touchy && !navigator.maxTouchPoints;
  $('bflip').onclick = () => { flip = !flip; mem.set('flip3', flip); showFlip(); };
  calm = mem.get('shake', calm ? 'low' : 'std') === 'low'; const showShake = () => { $('bshake').textContent = tr(calm ? 'reduced' : 'standard'); }; $('bshake').onclick = () => { calm = !calm; mem.set('shake', calm ? 'low' : 'std'); showShake(); };
  // 落ちる間の視線は、別に選ぶ。0=自分の目
  let fv = 0; const seat = new THREE.Vector3(), seatAt = { on: false };
  const viewName = () => { $('bview').textContent = tr(falls() ? 'fall' + fv : 'view' + view); };
  function nextView() { if (falls()) { fv = (fv + 1) % 4; lk.yaw = lk.pitch = lk.sy = lk.sp = 0; } else view = (view + 1) % 4; viewName(); }
  $('bview').onclick = nextView;

  // ---- 音 (すべてその場で合成) ----
  let ac, bus, snd, noiseB, windPan, creakPan, windG, windF, rushF, rushG, soundOn = mem.get('sound', true), nextBeat = 0, lastBend = 0, creakAt = 0;
  function sound() {
    if (ac) { ac.resume(); return; }
    try {
      ac = new (self.AudioContext || self.webkitAudioContext)(); bus = ac.createBiquadFilter(); bus.type = 'lowpass'; bus.frequency.value = 20000; bus.Q.value = .5; { const c = ac.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 6; c.attack.value = .003; c.release.value = .18; bus.connect(c).connect(ac.destination); } snd = Snd.build(ac, bus); const n = ac.sampleRate * 3, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); let p = 0; for (let i = 0; i < n; i++) { p = p * .97 + (Math.random() * 2 - 1) * .1; d[i] = p * 2.2; } noiseB = b;
      const src = f => { const s = ac.createBufferSource(); s.buffer = b; s.loop = true; const q = ac.createBiquadFilter(); q.type = 'bandpass'; q.frequency.value = f; q.Q.value = .7; const g = ac.createGain(); g.gain.value = 0; s.connect(q).connect(g).connect(bus); s.start(); return [q, g]; };
      [windF, windG] = src(380);[rushF, rushG] = src(900);
    } catch { ac = null; }
  }
  // 低いうなりではなく、土や草のざらっとした音
  const thud = (f, len, vol, q = .8, delay = 0) => { if (!ac || !soundOn) return; const t = ac.currentTime + delay, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; b.type = 'lowpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(Math.max(40, f * .25), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0004, t + len); s.connect(b).connect(g).connect(bus); s.start(t, Math.random() * 2); s.stop(t + len + .02); };
  const knock = v => { const k = Math.min(1, v / 3); thud(2600, .10, .55 * k); thud(700, .12, .35 * k); }; // カツラが地面に当たる、軽い音
  const blip = (f0, f1, len, vol, type = 'sine', q, out = bus) => { if (!ac || !soundOn) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0004, t + len); if (q) { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = q; b.Q.value = 9; o.connect(b).connect(g); } else o.connect(g); g.connect(out); o.start(); o.stop(t + len + .02); };
  let pantAt = 0, groanAt = 0, muffled = false, scared = false, gaspAt = -9; const spinY = () => spin.on ? spin.y : 0;
  function soundTick(t, danger) {
    if (!ac) return; const on = soundOn && state !== 'pause' ? 1 : 0, W = sim.windNow, f = sim.phase === 'hold' ? 0 : (sim.speed() / 28) ** 2;
    windG.gain.setTargetAtTime(on * (state === 'over' ? .03 : clamp(.05 + W * W * .10, 0, .5)), ac.currentTime, .15); windF.frequency.setTargetAtTime(260 + W * 190, ac.currentTime, .2); rushG.gain.setTargetAtTime(0 * f, ac.currentTime, sim.phase === 'down' ? .01 : .08); rushF.frequency.setTargetAtTime(420 + f * 1500, ac.currentTime, .1); if (sim.phase === 'down') windG.gain.setTargetAtTime(on * .02, ac.currentTime, .02);
    if (sim.phase === 'hold') { scared = false; gaspAt = -9; } if (!on || state !== 'play') snd.hush();
    { const live = on && state === 'play' && (sim.phase === 'topple' || sim.phase === 'drop'); snd.tick(live ? sim.speed() + W * .5 : 0, live, clamp(lk.sy * .6 + spinY(), -1, 1)); if (state !== 'play' || sim.phase === 'hold') { if (muffled) { bus.frequency.cancelScheduledValues(ac.currentTime); bus.frequency.setTargetAtTime(20000, ac.currentTime, .1); muffled = false; } } else if (sim.phase === 'down') muffled = true;
      if (live && sim.phase === 'topple') { if (!scared) { scared = true; snd.gasp(.85); pantAt = t + 1.15 + Math.random() * .35; } /* 倒れ始めは、息をのんで一瞬止まる */ else if (t > pantAt) { const c = clamp(sim.rod.w * 3, 0, 1); pantAt = t + snd.pant(.42 + .33 * c, c) + (Math.random() < .2 ? .35 + Math.random() * .5 : .03 + (.10 + .22 * (1 - c)) * Math.random()); } if (t > groanAt) { groanAt = t + 1.1 + Math.random() * 1.6; snd.groan(.20 + clamp(sim.rod.w, 0, .5) * .5); } } }
    if (state === 'play' && (sim.phase === 'topple' || sim.phase === 'drop') && t > nextBeat) { nextBeat = t + .40; blip(66, 40, .15, .6); setTimeout(() => blip(54, 36, .14, .4), 120); }
    if (state !== 'play') return;
    if (danger > .45 && t > nextBeat) { nextBeat = t + clamp(1.0 - danger * .4, .42, 1); blip(62, 40, .16, .5); setTimeout(() => blip(52, 36, .16, .32), 150); }
    const s = sim.u[0][1] + sim.u[1][1] * .7; if (Math.abs(s - lastBend) > .010 && t > creakAt) { lastBend = s; creakAt = t + .5 + Math.random(); const q = 300 + Math.random() * 500; blip(70 + Math.random() * 50, 50 + Math.random() * 60, .3, .22, 'sawtooth', q, vr?.busy ? creakPan : bus); }
  }
  const showSound = () => { $('homeSound').textContent = $('bsound').textContent = tr(soundOn ? 'soundOn' : 'soundOff'); };
  $('homeSound').onclick = $('bsound').onclick = () => {
    soundOn = !soundOn;
    mem.set('sound', soundOn);
    if (state !== 'title') sound();
    showSound();
  };

  // ホームと一時停止で同じ設定ボタンを使う。
  const settings = $('settings');
  $('settingsButton').onclick = () => {
    settings.append($('prefs'));
    if (settings.showModal) settings.showModal();
    else settings.setAttribute('open', '');
  };
  $('closeSettings').onclick = () => {
    if (settings.close) settings.close();
    else settings.removeAttribute('open');
    $('settingsButton').focus();
  };
  function translateMenu() { showFlip(); showShake(); showSound(); viewName(); }
  document.addEventListener('localechange', translateMenu);
  translateMenu();

  // デモや再開は数えない。実験場の共通送信処理に渡るまで同じ開始IDを保つ。
  const countPlay = (() => {
    if (location.origin !== 'https://chameleonjp.com' ||
        !['/100m_hashigo/', '/100m_hashigo/index.html'].includes(location.pathname)) return () => {};
    const prefix = 'ladder50.play.';
    const pending = new Map();
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(prefix)) pending.set(key.slice(prefix.length), Number(localStorage.getItem(key)));
      }
    } catch { /* 保存できない場合もメモリで開始を保持する */ }

    let sender, loading;
    async function flush() {
      try {
        if (!sender) {
          loading ??= import('/chameleonjp_lab/play-start.js?v=513566cb6b75');
          sender = (await loading).recordPlayStart;
        }
        for (const [id, startedAt] of pending) {
          if (sender('100m_hashigo', { id, startedAt })) {
            pending.delete(id);
            try { localStorage.removeItem(prefix + id); } catch { /* 同じIDで再送可能 */ }
          }
        }
      } catch { loading = null; } // 通信エラーでゲームは止めない
    }
    addEventListener('online', flush);
    flush();
    return () => {
      if (!globalThis.crypto?.randomUUID) return;
      const id = crypto.randomUUID(), startedAt = Date.now();
      pending.set(id, startedAt);
      try { localStorage.setItem(prefix + id, String(startedAt)); } catch { /* 任意 */ }
      flush();
    };
  })();

  // ---- 進行 ----
  let ballAt = { x: 0, z: 0 }; // 画面に出す玉の位置(m)。物理の sim.ball をそのまま使う
  let sayT = 0, told = {}, runT = 0, blackT = 0, freeze = 0; const say = (m, s = 3) => { $('say').textContent = m; $('say').style.opacity = 1; sayT = s; };
  function start(m) {
    $('quit').before($('prefs'));
    $('hud').classList.remove('bare', 'fall', 'landed');
    offStage(); mode = m; sound(); sim = new LadderSim(m); state = 'play'; told = {}; blackT = 0; ballAt = sim.ball; dropAll(); if (view === 3) { view = -1; nextView(); }
    $('title').hidden = $('over').hidden = true; $('hud').hidden = false; $('set').hidden = true; $('black').style.opacity = 0; $('best').textContent = best[m] ? `${tr("best")} ${best[m].h.toFixed(1)}m` : ''; $('bpause').textContent = tr('pause'); document.activeElement?.blur();
    say(tr('balance'), 5);
    countPlay();
  }
  function pause(on) {
    if (state !== 'play' && state !== 'pause') return;
    state = on ? 'pause' : 'play';
    $('set').hidden = !on;
    $('bpause').textContent = tr(on ? 'resume' : 'pause');
    sayT = 0;
    $('say').style.opacity = 0;
    dropAll();
    sticks();
  }
  $('bpause').onclick = () => pause(state === 'play');
  let stage = null, stopFanfare; const miniAt = { k: '', t: 0 };
  function finish() {
    if (state === 'over') return; state = 'over'; const now = { h: sim.p.L, t: sim.t }, old = best[mode], rec = !old || now.h > old.h; if (rec) { best[mode] = now; mem.set('best12', best); }
    $('hud').hidden = true; dropAll(); sticks(); $('over').hidden = false; $('over').scrollTop = 0; $('ot').textContent = tr(rec ? (old ? 'newRecord' : 'first') : 'result');
    const score = now.h.toFixed(1);
    $('oh').children[1].textContent = score; $('os').children[1].textContent = now.t.toFixed(1); $('oh').classList.toggle('long', Number(score) >= 1000);
    $('ob').textContent = old ? `${tr(rec ? 'previous' : 'best')} ${old.h.toFixed(1)}m　${old.t.toFixed(1)}${tr('second')}` : '';
    if (!vr?.busy) showStage();
    if (soundOn && snd) stopFanfare = snd.fanfare(Number(score));
  }
  // 共有画像は通常の描画先に戻ってから作る。記録更新とファンファーレは繰り返さない。
  function showStage() {
    stage ||= Stage.build(world.env, rig.man, lite); rig.man.body3 && rig.man.body3.bald(false); stage.enter();
    ResultShare.prepare((w, h) => stage.draw(ren, 0, calm, w, h));
    stage.draw(ren, 0, calm); $('black').style.transition = 'opacity 1.1s'; $('black').style.opacity = 0; $('again').focus({ preventScroll: true });
  }
  function offStage() {
    stopFanfare?.();
    stopFanfare = null;
    ResultShare.reset();
    if (stage) stage.leave();
    $('black').style.transition = '';
  }
  $('start').onclick = () => { if (state === 'title') start('custom'); };
  $('again').onclick = () => { if (state === 'over') start(mode); };
  // 中断したプレイは finish を通さず、最高記録を変更しない。
  $('quit').onclick = $('back').onclick = home;
  function home() {
    offStage();
    dropAll();
    sticks();
    state = 'title';
    sim = demo();
    blackT = sayT = 0;
    $('hud').hidden = $('set').hidden = $('over').hidden = true;
    $('hud').classList.remove('bare', 'fall', 'landed');
    $('black').style.opacity = $('dark').style.opacity = $('say').style.opacity = 0;
    $('title').hidden = false;
    $('start').focus({ preventScroll: true });
  }

  // ---- 重心の円盤 ----
  const g = $('disc').getContext('2d');
  // 円のメーター: 磨いた金属の枠、目盛りを刻んだ暗いガラス、その中を金色の玉が動く。動かない部分は1度だけ描いておく
  const face = document.createElement('canvas'), GS = 440, trail = []; face.width = face.height = GS; let faceKey = '', heat = 0, warnT = -1; // warnT: 玉が白い輪から出ている時間。中にいる間は -1
  function plate(k, R) {
    const c = face.getContext('2d'), arc = (r, a = 0, b = 6.2832) => { c.beginPath(); c.arc(0, 0, r, a, b); }, ex = k, ez = k;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, GS, GS); c.setTransform(GS / 296, 0, 0, GS / 296, GS / 2, GS / 2);
    // 枠。光の当たり方で明暗が変わる、旋盤で削った金属
    const m = c.createConicGradient?.(-2.2, 0, 0) || c.createLinearGradient(-145, 0, 145, 0); for (const [p, v] of [[0, 250], [.07, 176], [.17, 92], [.27, 150], [.36, 214], [.45, 120], [.55, 66], [.66, 138], [.75, 208], [.84, 118], [.93, 186], [1, 250]]) m.addColorStop(p, `rgb(${v},${v + 3 | 0},${Math.min(255, v + 9)})`);
    c.fillStyle = '#05090ecc'; arc(147); c.fill(); c.fillStyle = m; arc(144.5); c.arc(0, 0, 127, 0, 6.2832, true); c.fill();
    c.lineWidth = .5; for (let i = 0; i < 5; i++) { c.strokeStyle = i % 2 ? '#ffffff30' : '#00000030'; arc(130 + i * 3); c.stroke(); }
    c.lineWidth = 2; c.strokeStyle = '#0a0f15'; arc(127); c.stroke(); c.lineWidth = 1; c.strokeStyle = '#ffffff90'; arc(144.2, 3.4, 5.6); c.stroke();
    // 文字盤のガラス
    const f = c.createRadialGradient(0, -34, 8, 0, 0, 127); f.addColorStop(0, '#22394ce8'); f.addColorStop(.62, '#101e2bee'); f.addColorStop(1, '#060c13f4'); c.fillStyle = f; arc(126); c.fill();
    // 戻せなくなる範囲は、斜めの細い線を刻んで示す
    c.save(); arc(123); c.ellipse(0, 0, ex, ez, 0, 0, 6.2832, true); c.clip(); c.fillStyle = '#c4341424'; c.fillRect(-130, -130, 260, 260); c.strokeStyle = '#ff6a4038'; c.lineWidth = 1.6; c.beginPath(); for (let x = -270; x < 270; x += 9) { c.moveTo(x, -130); c.lineTo(x + 260, 130); } c.stroke(); c.restore();
    const gl = c.createRadialGradient(0, 0, 0, 0, 0, Math.max(ex, ez)); gl.addColorStop(0, '#9fd2e81f'); gl.addColorStop(1, '#9fd2e806'); c.fillStyle = gl; c.beginPath(); c.ellipse(0, 0, ex, ez, 0, 0, 6.2832); c.fill();
    c.lineWidth = 1.1; for (const q of [1 / 3, 2 / 3]) { c.strokeStyle = '#d9ebf23d'; c.beginPath(); c.ellipse(0, 0, ex * q, ez * q, 0, 0, 6.2832); c.stroke(); }
    c.lineWidth = 2.6; c.strokeStyle = '#f3efe2'; c.beginPath(); c.ellipse(0, 0, ex, ez, 0, 0, 6.2832); c.stroke();
    for (let i = 0; i < 72; i++) { const big = i % 18 === 0, mid = i % 6 === 0, r0 = big ? 104 : mid ? 110 : 114; c.save(); c.rotate(i / 72 * 6.2832); c.strokeStyle = big ? '#f3efe2' : mid ? '#f3efe2b0' : '#f3efe260'; c.lineWidth = big ? 3.4 : mid ? 1.8 : 1; c.beginPath(); c.moveTo(r0, 0); c.lineTo(118, 0); c.stroke(); c.restore(); }
    c.lineWidth = 7; c.strokeStyle = '#ff2a1838'; arc(121); c.stroke(); c.lineWidth = 2.6; c.strokeStyle = '#ff3a26'; arc(121); c.stroke(); // 玉がこの赤い線に触れたら落下が始まる
    c.strokeStyle = '#f3efe2c8'; c.lineWidth = 1.6; c.beginPath(); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x * 23, y * 23); c.lineTo(x * 34, y * 34); } c.stroke(); c.lineWidth = 2; arc(21.5); c.stroke(); c.fillStyle = '#f3efe2'; arc(2.6); c.fill();
  }
  // 玉のずれ。白い輪(戻せる範囲)のふちが1。メーターと画面の中の玉は、どちらもこの値から置くので、必ず同じ向きと割合になる
  const BALLK = .155, RIM = LadderSim.RIM, ballN = () => { const x = ballAt.x / sim.safeX, z = ballAt.z / sim.safeZ, m = Math.min(1, RIM / Math.max(1e-6, Math.hypot(x, z))); return { x: x * m, z: z * m }; };
  function disc(danger) {
    const R = 122, k = (R - 17) / RIM, key = 'one', s = GS / 296; if (key !== faceKey) { faceKey = key; plate(k, R); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, GS, GS); g.drawImage(face, 0, 0); g.setTransform(s, 0, 0, s, GS / 2, GS / 2);
    const n = ballN(), x = n.x * k, y = n.z * k, a = Math.atan2(y, x);
    heat += (clamp((danger - .35) / .65, 0, 1) - heat) * Math.min(1, step * 8); const col = heat > .75 ? '255,58,28' : '255,176,46';
    if (heat > .01) { // ずれた側のふちが灯る
      const w = .28 + heat * .55; g.lineCap = 'round'; for (const [lw, al] of [[15, .16], [9, .30], [4, 1]]) { g.lineWidth = lw; g.strokeStyle = `rgba(${col},${al * heat})`; g.beginPath(); g.arc(0, 0, 121, a - w, a + w); g.stroke(); } }
    { // 玉が白い輪から出たら、いちばん外の範囲(白い輪から赤い線まで)を赤く点滅させる。1秒に2回。円の線の上で細かくちらつかないよう、出る線と戻る線を少しずらす
      const d = Math.hypot(x, y); warnT = state !== 'title' && sim.phase === 'hold' && d > (warnT < 0 ? k + 1 : k - 1.5) ? Math.max(0, warnT) + step : -1;
      if (warnT >= 0) { const q = warnT % .5, on = calm ? 1 : q < .27 ? 1 : Math.max(0, 1 - (q - .27) / .05); // 「画面の揺れ: 弱い」のときは、点滅させずに赤いままにする
        if (on > 0) { const f = g.createRadialGradient(0, 0, k, 0, 0, 120); f.addColorStop(0, `rgba(255,34,20,${.50 * on})`); f.addColorStop(1, `rgba(255,34,20,${.88 * on})`); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 119.6, 0, 6.2832); g.closePath(); g.moveTo(k + 1.4, 0); g.arc(0, 0, k + 1.4, 0, 6.2832); g.closePath(); g.fill('evenodd'); } } }
    // 玉の通った跡
    if (step > 0) { trail.push(x, y); if (trail.length > 44) trail.splice(0, trail.length - 44); } if (sim.t < .3) trail.length = 0;
    g.lineCap = 'round'; for (let i = 2; i < trail.length; i += 2) { const q = i / trail.length; g.strokeStyle = `rgba(255,200,92,${q * q * .55})`; g.lineWidth = 2 + 9 * q; g.beginPath(); g.moveTo(trail[i - 2], trail[i - 1]); g.lineTo(trail[i], trail[i + 1]); g.stroke(); }
    // 金色の玉。画面の中の玉と同じ金属に見えるよう、空と地面の映り込みを描く
    const r = 16.5; g.fillStyle = '#0007'; g.beginPath(); g.ellipse(x + 3, y + 6, r * 1.02, r * .96, 0, 0, 7); g.fill();
    const b = g.createLinearGradient(x, y - r, x, y + r); for (const [p, c] of [[0, '#fff3c4'], [.22, '#f6cf6a'], [.47, '#d99a26'], [.53, '#7a4a0c'], [.70, '#b87a1c'], [.92, '#f0c25a'], [1, '#a86c18']]) b.addColorStop(p, c);
    g.fillStyle = b; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); const e = g.createRadialGradient(x, y, r * .55, x, y, r); e.addColorStop(0, '#3a1f0000'); e.addColorStop(1, '#3a1f00a8'); g.fillStyle = e; g.fill();
    const h = g.createRadialGradient(x - 5, y - 7, 0, x - 5, y - 7, 8); h.addColorStop(0, '#fffffff5'); h.addColorStop(.35, '#fff8dca0'); h.addColorStop(1, '#fff8dc00'); g.fillStyle = h; g.beginPath(); g.arc(x - 5, y - 7, 8, 0, 7); g.fill();
    // ガラスの映り込み
    g.save(); g.beginPath(); g.arc(0, 0, 125, 0, 7); g.clip(); const l = g.createLinearGradient(-50, -125, 10, 0); l.addColorStop(0, '#ffffff42'); l.addColorStop(1, '#ffffff05'); g.fillStyle = l; g.beginPath(); g.arc(0, 0, 121, 0, 7); g.arc(26, 62, 146, 0, 7, true); g.fill('evenodd'); g.restore();
  }

  // ---- 毎フレーム ----
  let phoneFall = null;
  let last = 0, slow = 0, look = { p: -.36, y: 0 }, out = 0, hx = 0, clock = 0;
  const eye = self.THREE && new THREE.Vector3(), rot = self.THREE && new THREE.Quaternion(), ax = self.THREE && new THREE.Vector3(), tmp = self.THREE && new THREE.Vector3(), gq = self.THREE && new THREE.Quaternion(), lm = self.THREE && new THREE.Matrix4(), pt = self.THREE && new THREE.Vector3(), upv = self.THREE && new THREE.Vector3(), hf = self.THREE && new THREE.Vector3(0, 0, -1), real3 = self.THREE && new THREE.Vector3(), crash = { on: false, v: 0, y: 0, vy: 0, t: 0 }, cq = self.THREE && new THREE.Quaternion(), eu = self.THREE && new THREE.Euler(0, 0, 0, 'YXZ');
  const bo = self.THREE && new THREE.Vector3(); let liftT = 0, metre = 100, gaze = 0, landT = 0, land = [0, 0], rodHit = false, wasPhase = 'hold', wasFast = false, bodyY = 99, treeWas = 0, place = null; const spin = { on: false, t: 0 }, join = { on: false, t: 0, p: new THREE.Vector3(), q: new THREE.Quaternion(), lp: new THREE.Vector3(), now: new THREE.Vector3(), le: new THREE.Vector3(), b: new THREE.Vector3(), w: 0 };
  const bodyQ = self.THREE && new THREE.Quaternion(), trk = { y: 0, p: 0 }, clr = self.THREE && new THREE.Color(), lastQ = self.THREE && new THREE.Quaternion(); let step = 0;
  function aim() { tmp.set(0, 0, -1).applyQuaternion(camN.quaternion).applyQuaternion(cq.copy(rig.man.group.quaternion).slerp(bodyQ, clamp(gaze / .9, 0, 1)).invert()); rig.look.lerp(tmp, Math.min(1, step * 10)).normalize(); } // もがく手は、見回しにはつられず体の前に出す
  // 自分の外から見る視線。後ろと横は体を追いかけ、地面からは落ちる場所の近くに立って見上げる
  function outside(T, dt, drop, ph) {
    const f = sim.rod, C = drop ? pt.set(eye.x, eye.y - .72, eye.z + .1).applyQuaternion(rig.man.group.quaternion).add(rig.man.group.position) : pt.set(eye.x, eye.y - .72, eye.z + .1).applyQuaternion(rot).add(bo), top = (x, z) => { const s = world.surf(x, z); return s.k === 'water' ? world.WATER : s.y; };
    const p = camN.position, down = ph === 'down', shake = down && !calm ? Math.exp(-crash.t * 5) * .10 + crash.jolt * .02 : 0; if (down) C.y = Math.max(C.y, top(C.x, C.z) + .1); if (down && crash.kind === 'water') C.lerp(tmp.set(crash.x, world.WATER + .1, crash.z), clamp(crash.t / .25, 0, 1)); let w = fov * .92;
    if (fv < 3) {
      const base = Math.atan2(-f.dz, -f.dx) + (fv === 2 ? 1.45 : .28), e0 = down ? .42 : fv === 2 ? .12 : drop ? .92 : .55, el = clamp(e0 - lk.sp * .9, -1.2, 1.45), a = base + lk.sy * 1.15, wz = down && crash.kind === 'water' ? clamp(crash.t / .45, 0, 1) : 0, r = (fv === 2 ? 4.0 : 3.5) * (innerWidth < innerHeight ? 1.25 : 1) * (1 + 1.15 * wz * wz * (3 - 2 * wz));
      p.set(C.x + Math.cos(a) * Math.cos(el) * r, C.y + Math.sin(el) * r, C.z + Math.sin(a) * Math.cos(el) * r); p.y = Math.max(p.y, top(p.x, p.z) + .35); camN.up.set(0, 1, 0); camN.lookAt(C.x, C.y + 1.1 * wz - (down ? 0 : fv === 1 ? .35 : .1), C.z);
    } else { // 落ちる場所から7mほど離れ、木や車のない所に立つ
      if (!seatAt.on || !down && Math.hypot(land[0] - seatAt.x, land[1] - seatAt.z) > 3.5) { let ok = null; for (let i = 0; i < 24 && !ok; i++) { const a = Math.atan2(f.dz, f.dx) + (i % 2 ? -1 : 1) * (1.15 + i * .08), r = 7.5 + (i > 11 ? 4 : 0), x = land[0] + Math.cos(a) * r, z = land[1] + Math.sin(a) * r, s = world.surf(x, z); if (s.k !== 'car' && s.k !== 'water' && !world.canopy(x, s.y + 1.6, z) && !world.canopy(x, s.y + 3.5, z) || i === 23) ok = [x, top(x, z) + 1.6, z]; } seatAt.to = ok; if (!seatAt.on) seat.set(...ok); Object.assign(seatAt, { on: true, x: land[0], z: land[1] }); }
      const t = Math.min(1, dt * 3); seat.x += (seatAt.to[0] - seat.x) * t; seat.y += (seatAt.to[1] - seat.y) * t; seat.z += (seatAt.to[2] - seat.z) * t; p.copy(seat); camN.up.set(0, 1, 0); camN.lookAt(C); const d = p.distanceTo(C); w = clamp(2 * Math.atan((2.2 + d * .055) / d) * 57.3, 8, fov * .9);
      camN.quaternion.premultiply(cq.setFromAxisAngle(upv.set(0, 1, 0), lk.sy)).multiply(cq.setFromAxisAngle(upv.set(1, 0, 0), lk.sp));
    }
    if (shake) camN.quaternion.multiply(cq.setFromEuler(eu.set(Math.sin(T * 71) * shake, Math.sin(T * 57 + 1) * shake, 0)));
    for (const c of [camN, camF]) { c.fov = w; c.updateProjectionMatrix(); }
  }
  // 地面の高さ。細かい地面(PC)のでこぼこも足す
  const ground = (x, z) => world.surf(x, z).y + (world.hi && world.hi.on ? world.hi.h(x, z) : 0);
  function hitSound(kd) {
    const H = { turf: () => { thud(1500, .22, 1.6); thud(420, .9, 1.7); thud(5200, .8, .22, .8, .25); }, dirt: () => { thud(1900, .2, 1.7); thud(480, .8, 1.7); thud(6000, 1.0, .26, .8, .2); }, gravel: () => { for (let i = 0; i < 9; i++) thud(5200, .07, .7, 2, i * .035 * Math.random() * 3); thud(900, .5, 1.7); thud(7000, 1.0, .3, .8, .25); },
      pave: () => { thud(5200, .07, 1.9); thud(1100, .22, 1.8); thud(230, .5, 1.8); thud(8000, .7, .12, .8, .3); }, concrete: () => { thud(5600, .07, 1.9); thud(1000, .22, 1.8); thud(230, .5, 1.8); },
      car: () => { thud(3400, .28, 1.9); thud(520, .6, 1.8); blip(182, 96, .5, .5, 'sawtooth', 420); blip(263, 120, .35, .4, 'square', 900); for (let i = 0; i < 26; i++) setTimeout(() => blip(2400 + Math.random() * 4200, 2200, .05 + Math.random() * .08, .07, 'triangle'), 60 + Math.random() ** 2 * 1300); },
      water: () => { if (snd && soundOn) snd.plunge(.45, lite ? 55 : 110); } };
    (H[kd] || H.turf)(); if (kd !== 'water' && snd && soundOn) snd.grunt();
  }
  const pxu = () => innerHeight * ratio / 2 / Math.tan(camF.fov / 114.6); // 1m先の1mが、画面で何画素になるか
  function updateWorld(T, dt, drop) {
    const B = sim.body;
    world.update(T, dt,
      (s, y, o) => o.set(s * rig.HALF + rig.bend(0, y), y, rig.bend(1, y)).applyQuaternion(rot).add(bo),
      drop ? tmp.set(B.x, Math.max(0, B.y - .9), B.z) :
        tmp.set(eye.x, eye.y - .7, eye.z + .1).applyQuaternion(rot).add(bo), L);
  }

  // 体と同じ場所から見下ろす。画面の自動回転、揺れ、ズーム、平面用の後処理は使わない。
  const fallOrigin = new THREE.Vector3();
  function vrScene(xr, dt, falling, drop, danger) {
    if (ac && soundOn) {
      if (!windPan) {
        windPan = ac.createStereoPanner();
        creakPan = ac.createStereoPanner();
        windG.disconnect(bus);
        windG.connect(windPan).connect(bus);
        creakPan.connect(bus);
      }
      const right = xr.right;
      const wind = Math.cos(sim.dir) * right.x + Math.sin(sim.dir) * right.z;
      windPan.pan.setTargetAtTime(-wind * .65, ac.currentTime, .055);
      creakPan.pan.setTargetAtTime(-right.z * .78, ac.currentTime, .055);
    }
    if (rig.all.parent !== rig.scene) rig.scene.add(rig.all);
    if (drop) {
      // 落下中も視線と体の上下を保つ。地面を向くかどうかはプレイヤーに任せる。
      rig.man.group.quaternion.identity();
      rig.man.group.position.set(0, 0, 0);
      real3.copy(eye);
    } else real3.copy(eye).applyQuaternion(rot).add(bo);
    if (!falling) fallOrigin.copy(real3);
    else if (xr.mode === 'soft') {
      tmp.subVectors(real3, fallOrigin).clampLength(0, .75);
      real3.copy(fallOrigin).addScaledVector(tmp, .35);
    }
    world.treesEye(real3);
    if (falling && real3.y < 90 && clock > landT) {
      landT = clock + .25;
      const [x, z] = sim.landing();
      world.treesNear(x, z);
      world.place(x, z, real3.y);
    }
    if (falling) world.work(2);
    world.patchShow(falling && real3.y < 24, rig.all);
    updateWorld(clock, dt, drop);
    ballAt = sim.ball;
    const ball = ballN();
    rig.setBall(!falling, ball.x * BALLK, ball.z * BALLK, .5);
    if (!falling) disc(danger);
    soundTick(clock, danger);
    return real3;
  }

  function enableVR() {
    vr = setupVR({
      get renderer() { return ren; }, get state() { return state; }, get sim() { return sim; },
      get world() { return world; }, get rig() { return rig; },
      start, home, sound,
      pause(on) {
        pause(on);
        if (on) soundTick(clock, 0);
      },
      step: (now, dt, pad, mode, skip, right) => frame(now, {dt, pad, mode, skip, right}),
      restore() {
        if (windPan) {
          windG.disconnect(windPan);
          windPan.disconnect();
          creakPan.disconnect();
          windPan = creakPan = null;
          windG.connect(bus);
        }
        last = performance.now();
        size();
        if (state === 'over') showStage();
        else if (state !== 'title') home();
      },
    }, mem);
  }

  let firstHome = true;
  function frame(now, xr) {
    if (Home.failed) return;
    if (!xr) {
      requestAnimationFrame(frame);
      if (vr?.busy || switching) return;
    }
    const real = xr ? xr.dt : Math.min(.1, (now - last) / 1000 || 0); last = now;
    if (newScale) { scale = newScale; newScale = 0; size(); } // 描いた後に大きさを変えると、1コマだけ画面が消えるため、描く前に変える
    const dt = state === 'pause' ? 0 : real; clock += dt; step = dt;
    if (dt && state !== 'over') {
      if (xr) {
        const k = 1 - Math.exp(-42 * dt);
        sim.input.x += (xr.pad.x - sim.input.x) * k;
        sim.input.z += (xr.pad.z - sim.input.z) * k;
      } else if (state === 'play') readInput();
      else {
        const c = sim.com(), l = .3;
        sim.input.x = clamp(-(1.8 * c.x + 1.8 * c.vx / l) / sim.safeX, -1, 1);
        sim.input.z = clamp(-(1.8 * c.z + 1.8 * c.vz / l) / sim.safeZ, -1, 1);
      }
      sim.advance(dt);
    }
    if (xr && sim.phase !== 'hold' && (xr.skip || xr.mode === 'skip' ||
        sim.phase === 'down' || (xr.mode === 'soft' && sim.fallT >= 1))) {
      if (sim.phase === 'down' && xr.mode === 'full') thud(260, .38, .85);
      finish();
      soundTick(clock, 0);
      return null;
    }
    if (state === 'over' && stage) { soundTick(clock, 0); stage.draw(ren, dt, calm); return; }
    if (state === 'play' && sim.phase !== 'hold') { if (!lk.since) { lk.since = performance.now(); touch.clear(); } const k = (...a) => a.some(c => keys.has(c)) ? 1 : 0; lookBy((k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft')) * 2.2 * dt, (k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp')) * 1.8 * dt); lk.sy += (lk.yaw - lk.sy) * Math.min(1, dt * 16); lk.sp += (lk.pitch - lk.sp) * Math.min(1, dt * 16); } else if (lk.since) Object.assign(lk, { id: null, yaw: 0, pitch: 0, sy: 0, sp: 0, since: 0 });
    const T = clock, q = sim.top(), b = sim.b, ph = sim.phase, danger = sim.danger(), falling = ph !== 'hold', wind = sim.windNow;
    if (state === 'title' && falling) sim = demo();
    if (!falling) phoneFall = null;
    else if (wasPhase === 'hold') {
      phoneFall = monitorPhoneFall(navigator, sim.p.L);
      $('lookhint').textContent = tr(lastTouch ? 'lookTouch' : 'lookPC');
    }
    if (falling !== (wasPhase !== 'hold')) viewName(); if (ph === 'topple' && wasPhase !== 'topple') { blip(160, 40, .5, .6, 'sawtooth', 300); say(tr('tipping'), 1.5); } if (ph === 'drop' && wasPhase !== 'drop') { if (lite) say(tr('slipped'), 1.5); } wasPhase = ph;
    L = sim.p.L; if (state === 'play' && !falling && Math.floor(L) > metre) { blip(190, 120, .07, .25, 'square', 700); blip(75, 60, .14, .3); } metre = Math.floor(L);
    // 目の位置: 体の重心の半分ほど頭も動く。呼吸でわずかに上下する
    const br = calm || xr ? 0 : Math.sin(T * 1.7) * .004;
    rig.stance(sim, eye, br, dt);
    const drop = !!sim.body, B = sim.body; if (drop) eye.set(B.x, B.y + .80, B.z - .06); if (!falling) { gaze = 0; landT = 0; rodHit = false; crash.on = crash.aim = false; spin.on = join.on = false; treeWas = 0; placed.on = false; hf.set(0, 0, -1); }
    out += ((view === 3 && !falling || (state === 'title') ? 1 : 0) - out) * 1; const ext = out > .5;
    rig.all.quaternion.identity(); rig.all.position.set(0, 0, 0); bo.set(0, 0, 0); rot.identity();
    if (state === 'play' && ph === 'hold') { if (sim.lift >= 1 && T > liftT) { say(tr('lift'), 1.2); blip(95, 60, .16, .35, 'square', 420); liftT = T + 4; } else if (sim.lift >= 1) liftT = Math.max(liftT, T + 1.5); }
    const far = !xr && falling && !ext && fv > 0; rig.afloat = crash.on && crash.kind === 'water' ? crash.t : -1; rig.update(sim, eye, T, dt, ext || far, drop);
    if (sim.rod) { const f = sim.rod; ax.set(f.dz, 0, -f.dx); rot.setFromAxisAngle(ax, f.th - f.th0 + (ph === 'down' ? 0 : f.w * sim.acc)); bo.set(f.dx * f.s, f.y, f.dz * f.s); rig.all.quaternion.copy(rot); rig.all.position.copy(bo); if (!drop) rig.shift(rot, bo); if (f.down && !rodHit) { rodHit = true; blip(120, 45, .5, .8, 'sawtooth', 220); blip(60, 30, .4, .8); thud(900, .7, 1.1); if (ph === 'down' && crash.on) { crash.jolt = crash.kind === 'water' ? .3 : 1; const c = crash.x * f.dx + crash.z * f.dz, x = f.dx * c, z = f.dz * c; if (Math.hypot(x - crash.x, z - crash.z) < 14) react.spray(x, z, .55, .35, world.surf(x, z).k); } } }
    if (xr) return vrScene(xr, dt, falling, drop, danger);
    if (falling && ph !== 'down' && T > landT) { landT = T + .12; land = sim.landing(); world.treesNear(land[0], land[1]); if (bodyY < (drop ? 80 : 45)) { const m = Math.hypot(land[0] - placed.x, land[1] - placed.z); if (bodyY > 28 || m > 5 || !placed.on) { world.place(land[0], land[1], bodyY); if (m > 1.2 || !placed.on) Object.assign(placed, { x: land[0], z: land[1], on: true }); } } }
    // 地面の準備を先に済ませ、同じ素材での二重の事前描画を避ける。
    if (!firstHome && world.hi && !falling && !warmed) {
      warmed = true;
      world.hi.warm(rig.all);
      cold = true;
      Home.progress('warm', 97);
    } else if (!firstHome && cold && ph !== 'drop' && ph !== 'down') warmAll();
    if (!phoneFall && ph === 'topple' && wasFast !== (slow > .021)) { wasFast = slow > .021; if (wasFast) world.hi && world.hi.slim(); } // 重いパソコンでは、草の数を減らしておく
    if (drop && ph === 'drop' && B.tree > treeWas + .035) { treeWas = B.tree; world.hi !== undefined && react.leaves(B.x, B.y, B.z, B.vy); thud(3800, .09, 1.0, 1.5); blip(310, 140, .05, .4, 'square', 800); crash.branch = .5; spin.vz += (Math.random() - .5) * 5; spin.vx += (Math.random() - .5) * 3; } // 枝を折りながら落ちる
    if (falling) world.work(ph === 'down' ? 0 : 5);
    // 視線
    const portrait = innerWidth < innerHeight; const tp = (falling ? -18 : VIEWS[view % 3]) / 57.3, sway = calm ? 0 : 1; look.p += (tp - look.p) * Math.min(1, dt * 5); look.y += ((touch.size ? 0 : mouse.x * -.10) - look.y) * Math.min(1, dt * 4);
    hx += (b[0] - hx) * Math.min(1, dt * 6); const tre = sway * clamp(danger - .5, 0, 1) * .0016;
    if (ext) {
      const side = state === 'title', a = side ? (portrait ? .42 : .62) + (1 - Math.cos(T * .22)) * .95 : .85, r = side ? (portrait ? 3.1 : 2.8) : 3.3; tmp.set(eye.x * .5 + Math.sin(a) * r, L + (side ? 1.0 : .7), eye.z * .5 + Math.cos(a) * r); camN.position.copy(tmp); camN.up.set(0, 1, 0); { const w = side && !portrait ? -.78 : 0; camN.lookAt(q.x * .5 + Math.cos(a) * w, L - (side ? (portrait ? 1.12 : .92) : .55), .2 - Math.sin(a) * w); }
    } else {
      // 体を寄せても、顔ははしごの先の真ん中へ向け続ける(玉がいつも画面に入る)
      let ty = 0, tp2 = 0; if (!falling && view < 2) { const mx = eye.x - q.x, mz = Math.max(.14, eye.z - q.z); ty = Math.atan2(mx, mz) * .9; tp2 = (Math.atan2(L - .19 - eye.y, Math.hypot(mx, mz)) + .83) * .85; }
      if (falling) { trk.y *= Math.exp(-dt * 3); trk.p *= Math.exp(-dt * 3); } else { trk.y += (ty - trk.y) * Math.min(1, dt * 12); trk.p += (tp2 - trk.p) * Math.min(1, dt * 12); }
      eu.set(look.p + trk.p + Math.sin(T * 31) * tre + br * .6, look.y + trk.y + Math.sin(T * 27) * tre, -hx * .45 - q.sx * .75); cq.setFromEuler(eu);
      if (drop) { ax.set(B.ax, 0, B.az); const ahead = ph === 'down' ? 0 : sim.acc; gq.setFromAxisAngle(ax, B.ph + B.w * ahead); if (sim.rod.dz > .5 && crash.q && crash.aim) gq.slerp(crash.q, gaze); real3.set(0, .80, -.06).applyQuaternion(gq).add(pt.set(B.x + B.vx * ahead, B.y + B.vy * ahead, B.z + B.vz * ahead)); camN.quaternion.copy(gq).multiply(cq); } else { real3.copy(eye).applyQuaternion(rot).add(bo); camN.quaternion.copy(rot).multiply(cq); }
      if (falling) { // 落ちる先の地面へ目が向く。着く直前は、向きを変えずにそのまま地面を見る
        let gy = LadderSim.ground(land[0], land[1]); if (ph === 'down' && crash.on) gy = crash.gy; const hgt = real3.y - gy, ahead = drop ? clamp(hgt - 5, 0, 60) * .42 : 0; pt.set(land[0] + hf.x * ahead, gy, land[1] + hf.z * ahead); { const k = drop ? clamp((22 - hgt) / 8, 0, 1) * .45 * hgt / World.SUN.y : 0; pt.x -= World.SUN.x * k; pt.z -= World.SUN.z * k; } // 地面が近づくと、自分の影のほうも目に入る
        if (ph !== 'down' && drop) { const tti = hgt / Math.max(4, -B.vy); eyeS.to = 0; if (tti < 1.1 && !told.br) { told.br = 1; snd && soundOn && T - gaspAt > 1.5 && snd.gasp(1.0, 1.02); } } // ぶつかる直前に息をのむ
        const sky = sim.rod && sim.rod.dz > .5 ? 1 : 0, back = !!sim.rod && sim.rod.dz > 0; crash.sky = sky; // 後ろへ倒れるときは仰向けになり、はしごと空が見える
        if (back && drop) { // 背中の側へ落ちるとき: 目の向きを無理に変えない。手が離れたときの見え方のまま、体の回転だけが少し残って止まる
          if (ph !== 'down') { if (!join.on) { crash.q = (crash.q || new THREE.Quaternion()).copy(lastQ0); crash.aim = true; crash.w = Math.min(.8, B.w); if (sky) gaze = 0; } crash.q.premultiply(cq.setFromAxisAngle(ax.set(B.ax, 0, B.az), crash.w * dt)); crash.w *= Math.exp(-3 * dt); }
        } else if (!sky && hgt > 2.6 && ph !== 'down') { tmp.subVectors(pt, real3).normalize(); const k = clamp((-tmp.y - .55) / .4, 0, 1), s = k * k * (3 - 2 * k); upv.set(0, 1 - s, 0).addScaledVector(hf, s); lm.lookAt(real3, pt, upv); cq.setFromRotationMatrix(lm); if (!crash.q || !crash.aim) { crash.q = (crash.q || new THREE.Quaternion()).copy(cq); crash.aim = true; } else crash.q.slerp(cq, 1 - Math.exp(-dt * 9)); }
        let want = sky ? (drop ? 1 : 0) : drop ? .93 : clamp((sim.rod.th - .10) / .55, 0, .85); { const g = drop ? 0 : Math.max(0, Math.sin(clamp((sim.fallT - 2.4) / 1.9, 0, 1) * Math.PI), Math.sin(clamp((sim.fallT - 7.2) / 2.2, 0, 1) * Math.PI)); want = Math.max(want, g * .62 * (1 - sky)); } gaze += (want - gaze) * Math.min(1, dt * (drop ? sky ? 5 : 2.6 : 2)); if (back && drop) { if (ph !== 'down') camN.quaternion.copy(crash.q); } else if (crash.q && !sky) camN.quaternion.slerp(crash.q, gaze);
        // 手が離れた瞬間に、目の位置と向きが1コマで飛ばないよう、直前の見え方から少しずつ移す
        if (drop && ph !== 'down') {
          if (!join.on) { join.on = true; join.t = 0; join.p.copy(join.lp).addScaledVector(tmp.set(B.vx, B.vy, B.vz), dt).sub(real3); join.b.copy(join.le).addScaledVector(tmp, dt).sub(real3); join.q.copy(camN.quaternion).invert().multiply(lastQ0); } else join.t += dt;
          const k = clamp(join.t / .75, 0, 1), w = 1 - k * k * (3 - 2 * k); join.w = w; join.now.copy(join.p).multiplyScalar(w); real3.add(join.now); camN.quaternion.multiply(cq.identity().slerp(join.q, w));
        }
        // 手が離れた瞬間に体が回り、景色が振られる。目は地面を追うが、行きすぎては戻る
        if (drop && !spin.on) { spin.on = true; spin.t = 0; const s = sim.rand() < .5 ? -1 : 1; Object.assign(spin, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s }); gaspAt = T; snd && soundOn && snd.gasp(1.0, .96); }
        if (spin.on && ph !== 'down') { spin.t += dt; { const a = Math.min(dt, Math.max(0, .22 - spin.t + dt)) / .22; spin.vx -= 1.6 * a; spin.vy += spin.s * 1.6 * a; spin.vz -= spin.s * 3.3 * a; } const k = 2 + 13 * clamp((spin.t - .35) / .7, 0, 1), d = Math.exp(-2.1 * dt); for (const a of ['x', 'y', 'z']) { spin['v' + a] = (spin['v' + a] - k * spin[a] * dt) * d; spin[a] += spin['v' + a] * dt; } const m = back ? .10 : calm ? .15 : 1; camN.quaternion.multiply(cq.setFromEuler(eu.set(spin.x * m, spin.y * m, spin.z * m))); }
        if (ph === 'topple' && !calm) { const a = clamp(sim.rod.w * 1.6, 0, 1) * .022; camN.quaternion.multiply(cq.setFromEuler(eu.set(Math.sin(T * 5.1) * a + Math.sin(T * 8.7 + 1) * a * .6, Math.sin(T * 4.3 + 2) * a, Math.sin(T * 3.7) * a * 1.4))); }
        if (ph !== 'down') { if (drop) aim(); camN.quaternion.multiply(cq.setFromAxisAngle(upv.set(0, 1, 0), lk.sy)).multiply(cq.setFromAxisAngle(upv.set(1, 0, 0), lk.sp)); }
        if (ph !== 'down' && !calm) { const v2 = (sim.speed() / 28) ** 2, a = v2 * .0065; eu.set((Math.sin(T * 21) + Math.sin(T * 12.7 + 1)) * a, (Math.sin(T * 18.3 + 2) + Math.sin(T * 10.9)) * a, (Math.sin(T * 7.3) * 2 + Math.sin(T * 16.1 + 4)) * a); camN.quaternion.multiply(cq.setFromEuler(eu)); } // 風を受けて頭が揺れる
        if (ph === 'down') { // ぶつかった直後: 頭が地面の高さまで落ちて、強く揺れる
          if (!crash.on) { const S0 = drop ? world.surf(B.x, B.z) : world.surf(real3.x, real3.z), kd = S0.k; crash.on = true; crash.t = 0; crash.kind = kd; crash.car = S0.car; const gy = crash.gy = S0.y, wet = kd === 'water'; crash.y = Math.max(.14 + gy, Math.min(gy + 1.7, real3.y)); crash.v = -sim.impact; crash.from = lastQ.clone(); crash.x = real3.x; crash.z = real3.z;
            { const bx = drop ? (B.x + real3.x) / 2 : real3.x, bz = drop ? (B.z + real3.z) / 2 : real3.z, f = sim.rod, back = crash.sky > .5; crash.side = back ? new THREE.Vector3(-f.dz, 0, f.dx) : hf.clone().setY(0).normalize(); crash.roll = Math.random() < .5 ? -1 : 1; crash.jolt = 0; crash.hits = 0; crash.beep = 0; crash.breath = 1.5;
              if (wet) world.splash.hit(bx, bz, sim.impact, pxu());
              if (kd === 'turf' || kd === 'dirt') world.crush(bx, bz, rig.all); if (kd === 'car') { world.dent(S0.car); crash.x += (B.x - crash.x) * .8; crash.z += (B.z - crash.z) * .8; }
              react.hit({ x: kd === 'car' ? B.x : bx, z: kd === 'car' ? B.z : bz, y: gy + .8, ground: gy, floor: ground, dir: crash.side, kind: kd, v: sim.impact, sky: crash.sky > .5, px: ren.domElement.height }); hitSound(kd); }
            eyeS.lid = wet ? 0 : .4; eyeS.to = wet ? 0 : .5; eyeS.soft = wet ? .25 : 1; if (bus) { bus.frequency.cancelScheduledValues(ac.currentTime); bus.frequency.setValueAtTime(20000, ac.currentTime); bus.frequency.setTargetAtTime(wet ? 760 : 900, ac.currentTime + (wet ? .20 : .16), wet ? .10 : .12); if (!wet) bus.frequency.setTargetAtTime(6500, ac.currentTime + 1.1, 1.1); }
            tmp.set(hf.x, .10, hf.z).normalize(); upv.set(-hf.z, .32, hf.x).normalize(); lm.lookAt(pt.set(0, 0, 0), tmp, upv); crash.to = new THREE.Quaternion().setFromRotationMatrix(lm);
            // 背中の側へ落ちたとき: 見えていた向きのまま止まる。顔が地面に埋まる向きのときだけ、あごを上げる分だけ起こす
            crash.back = back; if (back) { const a = tmp.set(0, 0, -1).applyQuaternion(crash.from).y; crash.to.copy(crash.from); if (a < .12) { const F = new THREE.Vector3(0, 0, -1).applyQuaternion(crash.from), up = pt.set(0, 1, 0).applyQuaternion(crash.from), w = up.y > -.25 ? .5 : 0; tmp.set(F.x + up.x * w, 0, F.z + up.z * w).normalize().setY(.12).normalize(); crash.to.premultiply(cq.setFromUnitVectors(F, tmp)); } } }
          crash.t += dt; const wet = crash.kind === 'water', hard = crash.kind === 'pave' || crash.kind === 'concrete', onCar = crash.kind === 'car', t0 = crash.t;
          if (wet) { // 水の中: 勢いは水に止められ、沈んでから、ゆっくり浮き上がる
            const inW = crash.y < world.WATER + .5; if (inW) crash.v = crash.v / (1 + world.splash.K * Math.abs(crash.v) * dt) + (t0 > .7 ? (.55 - crash.v) * 1.1 : 0) * dt; crash.y = Math.max(world.WATER - 4.1, crash.y + crash.v * dt); if (t0 > .5) crash.y = Math.min(crash.y, world.WATER - .30); crash.x += .20 * dt; const u = !far && crash.y < world.WATER - .02; world.under(u); react.under(u); eyeS.under = u ? 1 : 0; eyeS.veil = u ? Math.exp(-Math.max(0, t0 - .05) * 3.4) : 0;
          } else { // 一度はずみ、少し滑って止まる
            crash.v -= 9.81 * dt; crash.y += crash.v * dt; const fl = (onCar ? crash.gy - .16 : ground(crash.x, crash.z)) + .115; if (crash.y < fl) { crash.y = fl; if (crash.v < -.7) { const v = -crash.v; crash.hits++; if (crash.hits > 1) { crash.jolt = Math.max(crash.jolt, .30); thud(hard ? 1400 : 700, .3, .7); react.spray(crash.x, crash.z, .22, .10); } crash.v = crash.hits > 1 ? .25 * v : onCar ? .4 : Math.min(hard ? 3.0 : 2.7, .085 * v); } else crash.v = 0; }
            const s = (onCar ? .1 : hard ? 2.3 : 1.5) * Math.exp(-crash.t * 2.6) * dt; crash.x += crash.side.x * s; crash.z += crash.side.z * s; }
          crash.jolt *= Math.exp(-6 * dt); real3.set(crash.x, crash.y, crash.z);
          // 目: 一瞬だけ細め、ぼやけたまま開く。真っ暗になるまで閉じると、映像が切れたように見える
          eyeS.to = wet ? 0 : t0 < .12 ? .5 : t0 < .7 ? .18 : 0; eyeS.soft = wet ? .05 + .45 * Math.exp(-t0 * 1.9) : Math.exp(-Math.max(0, t0 - .2) * 1.25);
          if (snd && soundOn && t0 > crash.breath && !wet) { crash.breath += 1.75; snd.sigh(.42); }
          if (onCar && t0 > .75 + crash.beep * .62 && crash.beep < 8) { crash.beep++; for (const f of [415, 523]) blip(f, f * .995, .34, .16, 'square', f * 2.2); } // 車の防犯ブザー
          const k0 = clamp(crash.t / (crash.back ? 1.1 : .42), 0, 1), k = k0 * k0 * (3 - 2 * k0), a = calm ? 0 : Math.exp(-crash.t * 6.5) * .10 + crash.jolt * .05; camN.quaternion.copy(crash.from).slerp(crash.to, k);
          if (wet) { const s = clamp((crash.t - .30) / 1.5, 0, 1), e = s * s * (3 - 2 * s), f = calm ? 0 : e * .07; tmp.copy(world.splash.S).addScaledVector(crash.side, .34); tmp.x += Math.sin(T * .62) * f; tmp.z += Math.cos(T * .47) * f; tmp.normalize(); upv.copy(crash.side).negate(); lm.lookAt(pt.set(0, 0, 0), tmp, upv); camN.quaternion.slerp(cq.setFromRotationMatrix(lm), e * .96); } else // 水の中では、明るい水面を見上げる
          if (crash.sky > .5) { const s = clamp((crash.t - .9) / 1.8, 0, 1), e = s * s * (3 - 2 * s) * .12; tmp.copy(crash.side).setY(.06).normalize(); upv.set(sim.rod.dx, .25, sim.rod.dz).normalize(); lm.lookAt(pt.set(0, 0, 0), tmp, upv); camN.quaternion.slerp(cq.setFromRotationMatrix(lm), e); } // 仰向けでは、空を見たまま、頭が少しだけ横へ傾く
          else if (!calm) camN.quaternion.multiply(cq.setFromAxisAngle(upv.set(0, 0, 1), crash.roll * (crash.back ? .2 : 1.1) * Math.sin(Math.min(1, crash.t / 1.0) * Math.PI) * Math.exp(-crash.t * .6))); eu.set(Math.sin(crash.t * 47) * a, Math.sin(crash.t * 36) * a, Math.sin(crash.t * 41) * a * 1.4); camN.quaternion.multiply(cq.setFromEuler(eu)); // 横倒しになり、草の高さから地面を見る
        }
      }
      if (!falling) { const k = clamp((-look.p - trk.p - .55) / .7, 0, 1); tmp.set(0, -.03 * k, -.13 * k).applyQuaternion(rot); real3.add(tmp); } // 下をのぞくときは、首を前へ出す
      if (!drop) join.le.copy(real3);
      if (falling && !drop && ph !== 'down') { const k = clamp(sim.fallT / 1.6, 0, 1) * (1 - (crash.sky || 0)); tmp.set(0, .13 * k, -.20 * k).applyQuaternion(rot); real3.add(tmp); }
      camN.position.copy(real3); if (!drop) { join.lp.copy(real3); lastQ0.copy(camN.quaternion); if (falling) lastQ0.multiply(cq.setFromAxisAngle(upv.set(1, 0, 0), -lk.sp)).multiply(cq.setFromAxisAngle(upv.set(0, 1, 0), -lk.sy)); } // 見回した分は除いて覚える(後で足すので、二重にならないように)
      if (drop && crash.q) { // 落ちる間は、顔の向く先へ胸も向け、うつ伏せで手足を広げる。目の位置に頭を合わせる
        if (ph !== 'down') bodyQ.copy(crash.q).multiply(cq.setFromAxisAngle(upv.set(1, 0, 0), .14)); else if (crash.kind === 'water') bodyQ.slerp(cq.copy(camN.quaternion).multiply(gq.setFromAxisAngle(upv.set(1, 0, 0), .16)), 1 - Math.exp(-real * 3.2)); else { const back = crash.sky > .5 && sim.rod; if (back) upv.set(sim.rod.dx, .05, sim.rod.dz).normalize(); else upv.set(hf.x, .05, hf.z).normalize(); lm.lookAt(pt.set(0, 0, 0), tmp.set(0, back ? 1 : -1, 0), upv); bodyQ.slerp(cq.setFromRotationMatrix(lm), 1 - Math.exp(-real * 14)); }
        const g = rig.man.group; const kj = clamp(join.t / .8, 0, 1); g.quaternion.slerp(bodyQ, ph === 'down' ? 1 : clamp(gaze / .9, 0, 1) * kj * kj * (3 - 2 * kj)); tmp.set(eye.x, eye.y, eye.z).applyQuaternion(g.quaternion); g.position.copy(real3).sub(tmp); if (ph !== 'down') g.position.sub(join.now).addScaledVector(join.b, join.w); }
    }
    zoom += ((view === 1 && !falling && !ext ? .62 : view === 2 && !falling && !ext ? .72 : falling ? .80 + (calm ? 0 : (lite ? .22 : .34) * clamp(sim.speed() / 34, 0, 1)) : 1) - zoom) * Math.min(1, dt * (falling ? 1.6 : 5)); for (const c of [camN, camF]) { c.fov = fov * zoom; c.updateProjectionMatrix(); }
    if (ph !== 'down') lastQ.copy(camN.quaternion); bodyY = real3.y;
    const remaining = falling && ph !== 'down' ? Math.max(0, bodyY - LadderSim.ground(land[0], land[1])) : 0;
    const simpleFall = phoneFall?.(remaining, dt) ?? false;
    if (far) outside(T, dt, drop, ph); else seatAt.on = false;
    camN.updateMatrixWorld(); camF.position.copy(camN.position); camF.quaternion.copy(camN.quaternion); { const h = crash.on ? camF.position.y : Math.max(.1, camF.position.y), nr = far ? .12 : crash.on ? .02 : clamp(h * .12, .02, drop ? .15 : 1.2); if (Math.abs(camN.near - (far ? .1 : .025)) > .001) { camN.near = far ? .1 : .025; camN.updateProjectionMatrix(); } camF.position.y = h; if (Math.abs(camF.near - nr) > .002) camF.near = nr; camF.updateProjectionMatrix(); } camF.updateMatrixWorld(); world.patchShow(falling && (bodyY < 24 || ph === 'down'), rig.all); if (dt) react.step(Math.min(.05, dt), [Math.cos(sim.dir) * wind * .3, Math.sin(sim.dir) * wind * .3]); if (dt) world.splash.step(dt, T, pxu(), crash.on ? tmp.set(0, -.10, -.14).applyQuaternion(camN.quaternion).add(camN.position) : null); if (!falling) { world.calmDown(rig.all); react.clear(); }
    { const home = drop || crash.on && crash.kind === 'water' ? world.scene : rig.scene; if (rig.all.parent !== home) home.add(rig.all); if (drop && crash.on && crash.kind === 'water') world.scene.add(rig.man.group); } // 水に落ちたら、体も水の側に置く。水面に隠れ、水の色がかかる // 落ちる間は、はしごも景色と一緒にぶれさせる
    updateWorld(T, dt, drop);
    if (rig.man.body3) world.bodyShadow(ren, rig.man.body3, rig.man.group, drop ? tmp.set(eye.x, eye.y - .72, eye.z + .1).applyQuaternion(rig.man.group.quaternion).add(rig.man.group.position) : tmp.set(eye.x, eye.y - .72, eye.z + .1).applyQuaternion(rot).add(bo), falling);
    ballAt = sim.ball;
    const nb = ballN(); rig.setBall(!falling && state !== 'title', nb.x * BALLK, nb.z * BALLK, view < 3 ? clamp(-(look.p + trk.p), 0, 1.45) : .35);
    air.step(camN.position, dt, !simpleFall && drop && ph !== 'down' && fv < 3, innerWidth * ratio, innerHeight * ratio);
    { const to = lite && !crash.on ? null : target(), // スマートフォンでは、着地した後だけ仕上げの描画を使う
       v = falling && ph !== 'down' ? clamp(sim.speed() / 36, 0, 1.2) : 0; if (far) { eyeS.to = eyeS.lid = eyeS.soft = eyeS.wet = 0; } eyeS.sp += (v * (far ? .25 : 1) - eyeS.sp) * Math.min(1, dt * 6); eyeS.wet += (clamp((v - .45) * 1.6, 0, 1) - eyeS.wet) * Math.min(1, dt * (ph === 'down' ? .8 : 2)); if (!falling) { eyeS.to = eyeS.lid = eyeS.soft = eyeS.wet = eyeS.under = eyeS.veil = 0; }
      ren.autoClear = false;
      if (world.gfx) {
        world.treesEye(camF.position);
        drawPC(real, dt, falling, simpleFall);
      } else {
        ren.setRenderTarget(to);
        if (falling && !simpleFall) renderFall(real, sim.speed(), to);
        else {
          if (blur) blur.has = false;
          ren.clear();
          ren.render(world.scene, camF);
        }
        ren.clearDepth();
        ren.render(rig.scene, camN);
        if (to) showPost(dt);
      }
    }
    const mini = $('mini'); mini.hidden = innerHeight <= 560 || state !== 'play' || falling || ext;
    if (!mini.hidden) { // 斜め後ろから見た自分の体。はしごの先端を画面の中に止めて、体の動きだけを見せる
      const k = innerWidth + 'x' + innerHeight + (state === 'play'); if (miniAt.k !== k || T > miniAt.t) { const r = mini.getBoundingClientRect(); Object.assign(miniAt, { k, t: T + 1, left: r.left, bottom: r.bottom, width: r.width, height: r.height }); } const c = miniAt, y = innerHeight - c.bottom; camI.aspect = c.width / c.height; camI.updateProjectionMatrix(); camI.position.set(q.x + 1.25, L + .35, q.z + 4.1); camI.lookAt(q.x, L - .50, q.z + .25);
      rig.man.draw(true, eye); ren.setScissorTest(true); ren.setScissor(c.left, y, c.width, c.height); ren.setViewport(c.left, y, c.width, c.height); ren.getClearColor(clr); ren.setClearColor(0x24384a, 1); ren.clear(); ren.shadowMap.autoUpdate = false; ren.render(rig.scene, camI); ren.shadowMap.autoUpdate = true; ren.setClearColor(clr); ren.setScissorTest(false); ren.setViewport(0, 0, innerWidth, innerHeight); rig.man.draw(false, eye);
    }

    // 画面の表示
    soundTick(T, danger);
    if (state === 'play' || state === 'pause') {
      const height = L.toFixed(1);
      $('time').firstChild.data = height;
      $('time').classList.toggle('long', height.length >= 6);
      $('hg').textContent = sim.t.toFixed(1); $('ws').textContent = wind.toFixed(1); $('arrow').setAttribute('transform', `rotate(${(sim.dir * 57.2958 + 90).toFixed(0)}) scale(${clamp(.6 + wind * .35, .6, 1.2).toFixed(2)})`); disc(danger); $('hud').classList.toggle('fall', falling); $('hud').classList.toggle('landed', ph === 'down' && blackT > .5); $('hud').classList.toggle('bare', state === 'play' && falling && !lite && sim.fallT > 3); if (falling) { $('fh').textContent = remaining.toFixed(remaining < 10 ? 1 : 0); $('fn').hidden = ph === 'down'; $('fallbox').classList.toggle('red', ph !== 'down' && (calm || T % .5 < .25)); $('fv').textContent = Math.round(sim.speed() * 3.6); } guide(); sticks();
      $('dark').style.opacity = falling ? .25 : clamp((danger - .55) * .7, 0, .6);
      if (sayT > 0 && dt) { sayT -= dt; if (sayT <= 0) $('say').style.opacity = 0; }
      if (state === 'play' && !falling) { const one = (k, c, m) => { if (c && !told[k]) { told[k] = 1; say(m); } }; if (sim.t >= 30 && !told.g) { told.g = 1; say(tr('solo')); } const hm = Math.floor(L / 50) * 50; if (hm >= 150) one('h' + hm, true, hm + 'm'); if (best[mode]) one('rec', L > best[mode].h, tr('newRecord')); }
      if (ph === 'down') { if (!blackT) { blip(70, 24, .5, .95); blip(140, 40, .12, .7, 'square'); blip(3300, 3100, 1.6, .10); } blackT += dt; const E = crash.kind === 'water' ? (lite ? 4.0 : 6.0) : lite ? 2.6 : 3.8; $('black').style.opacity = clamp((blackT - E) / .7, 0, 1); if (blackT > E + 1.0) finish(); }
    } else $('dark').style.opacity = 0;
    // 最初の景色を画面に出した後のフレームで、落下時の描画を準備する。
    if (firstHome) {
      firstHome = false;
      $('poster').remove();
      Home.progress('warm', 95);
    } else if ($('start').disabled && !cold) { Home.ready(); enableVR(); }
    // 重いときは解像度を下げる
    if (!phoneFall && state === 'play' && real > 0) { slow = slow * .97 + real * .03; seen2 += real; // 電池を節約する設定では1秒30コマに抑えられる。それは重いのではないので、下げない。下げても速くならなければ、そこでやめる
      if (slow > .039 && ratio > .75 && cuts < 3 && seen2 > 2.5 && sim.t > 2 && (sim.phase === 'hold' || sim.phase === 'topple' && sim.fallT < 9)) { if (gp && !gp.light) { gp.cut(); slow = .03; seen2 = 0; } /* パソコンは、まず重なりのかげの計算をやめる */ else if (cuts && slow > before * .92) cuts = 9; else { if (world.hi && falling) world.hi.slim(); before = slow; newScale = scale * .82; cuts++; seen2 = 0; } } }
  }
  // 低画質で起動した端末では、高画質を決定した時点で初めて追加素材を取得する。
  async function loadGraphics() {
    if (self.Gfx?.on) return;
    let timer;
    const load = async () => {
      if (!self.Gfx) await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'js/scene/gfx.js';
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
      await Gfx.load();
      if (!Gfx.on) throw new Error('Graphics assets unavailable');
    };
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Graphics timeout')), 20000);
    });
    try { await Promise.race([load(), timeout]); }
    finally { clearTimeout(timer); }
  }

  // 重い同期処理の前に進捗を描画させる。
  const paint = () => new Promise(done => requestAnimationFrame(() => setTimeout(done, 0)));
  async function buildGraphics(ren, lite) {
    Home.progress('scene', 52);
    await paint();
    ren.outputColorSpace = THREE.SRGBColorSpace; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = .82; ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
    const world = World.build(ren, lite);
    Home.progress('scene', 62);
    await paint();
    const rig = Rig.build(world.env, World.SUN, World.grain, lite);
    const air = Air.build(rig.scene, lite ? 160 : 520);
    const react = Crash.build(world.scene, lite, rig.man.body3.wig(), knock, v => rig.man.body3.bald(v));
    world.sun.shadow.autoUpdate = false; world.sun.shadow.needsUpdate = true;
    // 画像は未取得でも単色で描ける。遅い回線でもプレイを妨げない。
    const manager = THREE.DefaultLoadingManager;
    Home.progress('scene', 70);
    await new Promise(done => {
      const timer = setTimeout(done, 15000);
      manager.onProgress = (_, loaded, total) => Home.progress('scene', 70 + 18 * loaded / total);
      manager.onLoad = () => { clearTimeout(timer); cold = true; done(); };
      world.photos().then(() => { cold = true; });
    });
    manager.onProgress = undefined;
    Home.progress('scene', 90);
    await paint();
    world.patch(0, 3);
    return { ren, lite, world, rig, air, react };
  }

  function installGraphics(graphics) {
    ({ ren, lite, world, rig, air, react } = graphics);
    LadderSim.terrain = (x, z) => world.surf(x, z).y;
    LadderSim.canopy = world.canopy;
    LadderSim.water = (x, z) => world.surf(x, z).k === 'water';
    blur = post = gp = gBg = gBuf = stage = null;
    cold = true;
    warmed = placed.on = false;
    scale = 1;
    if (phoneFall) phoneFall = monitorPhoneFall(navigator, sim.p.L);
    cuts = before = seen2 = slow = newScale = landT = 0;
    size();
    last = performance.now();
  }

  function release(renderer, high) {
    // 空のテクスチャは高画質に戻すとき再利用する。古い描画先への参照だけ外す。
    if (high) self.Gfx?.U.uSky.value?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  // 古い画面は新しい景色が準備できるまで残す。物理、記録、音、一時停止はそのまま。
  async function changeGraphics(nextLite) {
    switching = true;
    let next;
    try {
      await paint();
      if (!nextLite) await loadGraphics();
      const canvas = cv.cloneNode(false);
      next = renderer(canvas);
      if (hdr && !hasHDR(next)) throw new Error('Graphics context unavailable');
      const graphics = await buildGraphics(next, nextLite);
      if (next.getContext().isContextLost()) throw new Error('Graphics context lost');
      const old = ren, oldHigh = !lite;
      cv.replaceWith(canvas);
      cv = canvas;
      bindCanvas();
      installGraphics(graphics);
      next = null;
      release(old, oldHigh);
    } finally {
      switching = false;
      if (next) release(next, !nextLite);
    }
    await paint();
  }

  async function init() {
    Home.progress('models', 30);
    const extra = lite ? null : loadGraphics().catch(() => {
      quality.fallback();
      lite = quality.lite;
    });
    let completed = 0;
    await Promise.all([Models.ready, extra].map(async part => {
      await part;
      Home.progress('models', 30 + ++completed * 10);
    }));
    if (Home.failed || !self.BODYDATA) return Home.fail();
    installGraphics(await buildGraphics(ren, lite));
    addEventListener('resize', () => { dropAll(); size(); });
    requestAnimationFrame(frame);
    self.__game = { get world() { return world; }, get ren() { return ren; }, get react() { return react; }, get rig() { return rig; },
      crash, cam: camN, eyeS, get snd() { return snd; }, get sim() { return sim; }, get state() { return state; }, get stage() { return stage; }, finish, view: i => { view = i - 1; nextView(); } }; // 動作確認用
  }
  if (!fail && !Home.failed) init().catch(error => {
    console.error(error);
    Home.fail();
  });
}

// 遠くの景色。空・川・街・山・地面の影。three.js のグローバル THREE を使う。
(root => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z);
  const SUN = V(-0.20, 0.86, 0.47).normalize(); // 昼前の太陽。高さはおよそ59度
  const FOG = new T.Color(0.60, 0.71, 0.82);
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rr = (a, b) => a + (b - a) * R(), pick = a => a[Math.floor(R() * a.length)];
  const riverZ = x => -238 + 30 * Math.sin(x / 330 + 0.5);
  const RIVER = 58, LEVEE = 200, WATER = -2.2; // 川の半幅、街側の堤防の位置、水面の高さ
  const LOT = { x: 98, z: 16, w: 62, d: 36 }; // 駐車場。倒れたはしごの先が届く距離に置く

  const BARS = [[-62, 74, 11, 38], [210, 110, 12, -30], [-560, 120, 14, 26]]; // 川の中州 [中心x, 半分の長さ, 半分の幅, 川の中心からのずれ]

  const NOISE = `
    float gh(vec3 p){p=fract(mod(p,1021.)*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
    float gn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
      return mix(mix(mix(gh(i),gh(i+vec3(1,0,0)),f.x),mix(gh(i+vec3(0,1,0)),gh(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(gh(i+vec3(0,0,1)),gh(i+vec3(1,0,1)),f.x),mix(gh(i+vec3(0,1,1)),gh(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  // 地面に近づくほど、草の向き・土の粒・小さなでこぼこが順に見えてくる
  const FINE = `
          float isG=smoothstep(.0,.05,diffuseColor.g-diffuseColor.r);
          for(int i=0;i<4;i++){float fs=i==0?9.:i==1?31.:i==2?105.:340.;vec3 p=vec3(vGP.x*fs,float(i)*7.3,vGP.z*fs);
            float fw=length(fwidth(p.xz)),ff=clamp(1.5-fw*1.3,0.,1.);if(ff<=0.)break;
            vec3 pg=vec3(p.x*(1.+.9*isG)+p.z*.35*isG,p.y,p.z*(1.-.62*isG));float n=gn(pg)-.5;
            float fk=i==0?.22:i==1?.38:i==2?.7:.8;diffuseColor.rgb*=1.+ff*n*fk;
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.35,1.12,.72),ff*fk*smoothstep(.18,.42,n)*.6);
            fg+=ff*fk*vec2(gn(pg+vec3(.4,0.,0.))-.5-n,gn(pg+vec3(0.,0.,.4))-.5-n);}`;
  // 写真はすべて実寸で貼る: 芝2.5m、土2.2m、舗装4m、上空から撮った芝15m、上空から撮った舗装30m
  const PHOTO_HEAD = `uniform float uPh;uniform sampler2D tG,tGn,tD,tDn,tP,tPn,tW,tV;uniform vec3 mG,mD,mP,mW,mV;
    float lum(vec3 c){return dot(c,vec3(.3,.55,.15));}
    // 同じ模様の繰り返しが目立たないよう、向きと位置を変えた2枚をまだらに混ぜる
    vec4 two(sampler2D t,vec2 p,float k){vec2 q=mat2(.79,-.61,.61,.79)*p+vec2(.37,.71);return mix(texture2D(t,p),texture2D(t,q),k);}`;
  const PHOTO = `
          if(vGP.y<.5&&abs(vGP.z+238.-30.*sin(vGP.x/330.+.5))<${RIVER.toFixed(1)})discard; // 川の所は掘り下げる
          vec2 fg=vec2(0.);
          if(uPh>.5){
            vec2 w=vGP.xz;vec3 mc=diffuseColor.rgb;float hi=max(mc.r,max(mc.g,mc.b)),lo=min(mc.r,min(mc.g,mc.b)),sat=(hi-lo)/max(hi,.001);
            float gW=smoothstep(.0,.05,mc.g-mc.r),pW=(1.-gW)*(1.-smoothstep(.20,.42,sat)),dW=max(0.,1.-gW-pW);
            float k=smoothstep(.40,.60,gn(vec3(w*.42,3.))),k2=smoothstep(.40,.60,gn(vec3(w*.035,9.))),px=length(fwidth(w)),nr=1.-smoothstep(.004,.04,px);
            vec3 dt=vec3(0.),ab=vec3(0.),nm=vec3(0.);
            if(gW>.01){vec3 a=two(tG,w*.4,k).rgb,b=two(tW,w/15.,k2).rgb/mW,b2=two(tW,mat2(.36,.93,-.93,.36)*w/37.+.3,k2).rgb/mW;float l=1.+(lum(b)-1.)*.55+(lum(b2)-1.)*.75;dt+=gW*mix(vec3(1.),a/mG,.95)*mix(1.,l,.62)*mix(vec3(1.),vec3(1.16,1.0,.86),clamp((l-1.)*1.3,-.6,1.));ab+=gW*a;nm+=gW*(two(tGn,w*.4,k).xyz*2.-1.);}
            if(dW>.01){vec3 a=two(tD,w*.45,k).rgb;dt+=dW*a/mD;ab+=dW*a;nm+=dW*(two(tDn,w*.45,k).xyz*2.-1.);}
            if(pW>.01){vec3 a=two(tP,w*.25,k).rgb,b=texture2D(tV,w/30.).rgb/mV;dt+=pW*a/mP*mix(vec3(1.),b,.85);ab+=pW*a;nm+=pW*(two(tPn,w*.25,k).xyz*2.-1.);}
            float tone=lum(mc)/max(.02,lum(gW*mG+dW*mD+pW*mP));
            diffuseColor.rgb=mix(mc*dt,ab*clamp(tone,.5,1.7),mix(.10,.42-.14*gW,nr));
            // 数mから数十mの、ゆるやかな色むら
            float v1=gn(vec3(w*.11,21.))-.5,v2=gn(vec3(w*.027,5.))-.5;diffuseColor.rgb*=1.+gW*(v1*.22+v2*.34)+(1.-gW)*(v1*.10+v2*.12);
            fg=vec2(-nm.x,nm.y)*mix(.30,1.0,nr);gBump=.12+.88*gW*(1.-pW);
          }else{`;
  // パソコンの芝: 株のまとまり、クローバー、刈りあと、踏まれた所を、見える細かさに合わせて足す
  const CRISP = `{vec2 w=vGP.xz;float g=smoothstep(.0,.05,diffuseColor.g-diffuseColor.r),px=length(fwidth(w));if(g>.01){float s=0.;
          for(int i=0;i<4;i++){float f=i==0?.55:i==1?1.45:i==2?3.7:9.1;float a=clamp(1.5-px*f*1.4,0.,1.);if(a<=0.)break;s+=a*(gn(vec3(w.x*f+w.y*.2*f,float(i)*9.+2.,w.y*f))-.5)*(i<2?.34:.44);}
          float cl=smoothstep(.62,.74,gn(vec3(w*.23,31.))+(gn(vec3(w*1.1,12.))-.5)*.3),dry=smoothstep(.56,.76,gn(vec3(w*.052,44.))+(gn(vec3(w*.6,15.))-.5)*.35);
          vec3 c=diffuseColor.rgb*(1.+s);c=mix(c,c*vec3(.62,.86,.72),cl*.7);c=mix(c,c*vec3(1.32,1.10,.95),dry*.45);
          float mow=sin(w.x*.714+sin(w.y*.013)*2.);c*=1.+.055*clamp(mow*3.,-1.,1.)*step(-165.,w.y);diffuseColor.rgb=mix(diffuseColor.rgb,c,g);}}`;
  // 素材に細かい凹凸と色むらを足す
  function grain(mat, { scale = 100, amp = 0.3, tint = 0.15, flow = 0, fine = 0, PH }) {
    mat.onBeforeCompile = s => {
      if (fine) Object.assign(s.uniforms, PH);
      s.uniforms.uT = grain.time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;uniform float uT;' + NOISE + (fine ? PHOTO_HEAD : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 gq=vGP*${scale.toFixed(3)}+vec3(uT*${flow.toFixed(3)},0.,uT*${(flow * 0.6).toFixed(3)});
          float gBump=1.;float gw=length(fwidth(gq)), gf=clamp(1.4-gw,0.,1.), g0=gn(gq);
          float gb=gn(gq*.13)*.6+gn(gq*.031)*.4;
          diffuseColor.rgb*=1.+${tint.toFixed(3)}*((g0-.5)*gf+(gb-.5)*1.6);
          ${fine ? PHOTO + FINE + '}' : ''}${fine === 2 ? CRISP : ''}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          vec3 gg=vec3(gn(gq+vec3(.35,0,0)),gn(gq+vec3(0,.35,0)),gn(gq+vec3(0,0,.35)))-g0;
          normal=normalize(normal-${amp.toFixed(3)}*gBump*gf*(gg-dot(gg,normal)*normal)*2.8);
          ${fine ? 'normal=normalize(normal-(viewMatrix*vec4(fg.x,0.,fg.y,0.)).xyz);' : ''}`);
    };
    mat.customProgramCacheKey = () => 'g' + [scale, amp, tint, flow, fine];
    return mat;
  }
  grain.time = { value: 0 };

  function photos(lite, PH) { // 8枚そろったら切り替える。平均の色も測っておき、地面の絵の色合いに合わせる
    const L = new T.TextureLoader(), one = (k, f, srgb) => new Promise((ok, no) => L.load(f, t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; PH[k].value = t;
      if (srgb) { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) m[j] += (d[i + j] / 255) ** 2.2 / 1024; PH['m' + k[1]].value.set(...m); } ok(); }, undefined, no));
    return Promise.all([one('tG', lite ? 'assets/textures/ground/turf_d.jpg' : 'assets/textures/ground/hi_turf2.jpg', 1), one('tGn', 'assets/textures/ground/turf_n.jpg'), one('tD', 'assets/textures/ground/dirt_d.jpg', 1), one('tDn', 'assets/textures/ground/dirt_n.jpg'), one('tP', lite ? 'assets/textures/ground/pave_d.jpg' : 'assets/textures/ground/hi_pave2.jpg', 1), one('tPn', 'assets/textures/ground/pave_n.jpg'), one('tW', 'assets/textures/ground/wide_grass.jpg', 1), one('tV', 'assets/textures/ground/wide_pave.jpg', 1)]).then(() => { PH.uPh.value = 1; return true; }, () => false);
  }

  function sky() {
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { sun: { value: SUN }, t: grain.time },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun;uniform float t;${NOISE}
        float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*gn(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.5;}return s;}
        void main(){vec3 v=normalize(d);float h=max(v.y,0.),s=max(dot(v,sun),0.);
          vec3 c=mix(vec3(.60,.71,.82),vec3(.085,.235,.56),1.-exp(-h*3.4));
          c+=vec3(1.,.86,.62)*(pow(s,8.)*.12+pow(s,90.)*.35)+vec3(1.,.95,.85)*smoothstep(.99985,.99995,s)*30.;
          if(v.y>.012){
            vec2 p=v.xz/(v.y+.07);vec3 q=vec3(p*1.15+vec2(t*.004,0.),2.);
            float n=fbm(q)+.25*gn(q*.35)-.12, k=smoothstep(.52,.80,n);
            float lit=clamp((n-fbm(q+vec3(sun.x,sun.z,0.)*.16))*3.2+.62,0.,1.);
            vec3 w=mix(vec3(.55,.63,.74),vec3(1.18,1.13,1.05),lit);
            c=mix(c,w,k*smoothstep(.012,.20,v.y)*.88);
            float ci=fbm(vec3(p.x*.5,p.y*2.6,7.));c=mix(c,vec3(1.),smoothstep(.55,.9,ci)*.25*smoothstep(.1,.5,v.y));
          }
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const s = new T.Mesh(new T.SphereGeometry(24000, 48, 32), m); s.frustumCulled = false; return s;
  }

  // 地面の絵。同じ関数を、広い範囲と足元の細かい範囲の両方に使う
  function paintGround(px, S, cx, cz, roads, asp = '#8c8f84') {
    const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d');
    g.scale(px / S, px / S); g.translate(S / 2 - cx, S / 2 - cz);
    const rect = (x, z, w, d, f) => { g.fillStyle = f; g.fillRect(x, z, w, d); };
    rect(-2000, -2000, 4000, 4000, asp);
    for (const b of roads.blocks) { rect(b.x, b.z, b.w, b.d, b.c); }
    if (roads.yard) { let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (const b of roads.blocks) { g.fillStyle = 'rgba(210,208,198,.55)'; g.fillRect(b.x - 1.1, b.z - 1.1, b.w + 2.2, 1.1); g.fillRect(b.x - 1.1, b.z + b.d, b.w + 2.2, 1.1); g.fillRect(b.x - 1.1, b.z, 1.1, b.d); g.fillRect(b.x + b.w, b.z, 1.1, b.d); }
      for (const [x, , z, w, , d] of roads.yard) { const m = Math.max(w, d) / 2 + 1.6; rect(x - m, z - m, 2 * m, 2 * m, ['#8b8f74', '#98927e', '#a5a197', '#7d8a5c'][Math.floor(r() * 4)]); for (let i = 0; i < 7; i++) { g.fillStyle = ['rgba(74,98,48,.8)', 'rgba(96,118,58,.7)', 'rgba(150,140,118,.7)'][Math.floor(r() * 3)]; const s = r() < .5 ? -1 : 1, t = (r() * 2 - 1) * m; g.beginPath(); r() < .5 ? g.arc(x + s * (m - .5), z + t, .5 + r(), 0, 7) : g.arc(x + t, z + s * (m - .5), .5 + r(), 0, 7); g.fill(); } rect(x + (r() - .5) * m, z + m - 1.5, 2.8, 3.2, '#9b9a96'); } }
    g.strokeStyle = '#fff'; g.lineWidth = 0.35; g.setLineDash([5, 5]); g.beginPath();
    for (const z of roads.main) { g.moveTo(-1200, z); g.lineTo(1200, z); } g.stroke(); g.setLineDash([]);
    // 河川敷
    const band = (off0, off1, f) => { g.fillStyle = f; g.beginPath(); for (let x = -1300; x <= 1300; x += 20) g.lineTo(x, riverZ(x) + off0); for (let x = 1300; x >= -1300; x -= 20) g.lineTo(x, riverZ(x) + off1); g.fill(); };
    band(-RIVER - 60, 460, '#687c43');
    rect(-1300, LEVEE + 20, 2600, 400, asp); for (const b of roads.blocks) if (b.z > 60) rect(b.x, b.z, b.w, b.d, b.c);
    band(-RIVER - 9, RIVER + 9, '#7f8450'); band(-RIVER - 3.2, RIVER + 3.2, '#aaa79d');
    // 芝の刈りあと(刈り取り機の幅は約2m)と、草の色むら
    for (let i = -80; i < 80; i++) rect(i * 4.4, -165, 2.2, 335, 'rgba(178,200,108,.055)');
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${pick(['176,168,104', '66,94,40', '150,140,92', '84,112,46'])},${rr(.03, .13)})`; g.beginPath(); g.ellipse(rr(-180, 180), rr(-172, 170), rr(.5, 7), rr(.4, 4), rr(0, 3), 0, 7); g.fill(); }
    // 人が歩いて草のはげた道
    g.lineCap = g.lineJoin = 'round'; for (const [a, c, d, e] of [[[12, 9], [30, -10], [60, -30], [80, -40]], [[-13, 9], [-40, 2], [-70, -20], [-92, -54]], [[24, 40], [10, 46], [-30, 60], [-60, 150]], [[0, 2], [30, 8], [60, 26], [90, 34]]]) for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(150,126,92,${rr(.02, .07)})`; g.lineWidth = rr(.2, 1.1); const j = () => rr(-.5, .5); g.beginPath(); g.moveTo(a[0] + j(), a[1] + j()); g.bezierCurveTo(c[0] + j(), c[1] + j(), d[0] + j(), d[1] + j(), e[0] + j(), e[1] + j()); g.stroke(); }
    // 野球場
    const field = (x, z, a, k) => { g.save(); g.translate(x, z); g.rotate(a); g.scale(k, k);
      g.fillStyle = '#6f8944'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 92, -Math.PI * .75, -Math.PI * .25); g.fill();
      g.fillStyle = '#b08d62'; g.beginPath(); g.moveTo(0, 5); g.arc(0, 0, 44, -Math.PI * .77, -Math.PI * .23); g.fill(); g.beginPath(); g.arc(0, 0, 8, 0, 7); g.fill();
      g.save(); g.rotate(-Math.PI / 4); g.fillStyle = '#7f9a4c'; g.fillRect(3.5, -24, 20.5, 20.5); g.restore();
      g.fillStyle = '#b08d62'; g.beginPath(); g.arc(0, -18.4, 2.7, 0, 7); g.fill();
      g.strokeStyle = '#f4f1e8'; for (let i = 0; i < 500; i++) { const a = rr(-2.4, -.74), d = rr(4, 43); g.globalAlpha = rr(.02, .10); g.fillStyle = pick(['#8d6c48', '#c9a67c']); g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, rr(.2, 2.2), rr(.1, .8), a, 0, 7); g.fill(); } g.globalAlpha = .9;
      g.lineWidth = 0.12; g.beginPath(); g.moveTo(-64, -64); g.lineTo(0, 0); g.lineTo(64, -64); g.stroke();
      g.fillStyle = '#fff'; for (const [a, b] of [[0, -.3], [19.4, -19.4], [0, -38.8], [-19.4, -19.4]]) g.fillRect(a - .19, b - .19, .38, .38); g.globalAlpha = 1; g.restore(); };
    field(-96, -64, -0.12, 1); field(-330, -40, 0.1, 1);
    // サッカー場
    g.save(); g.translate(112, -78); g.rotate(0.05); g.fillStyle = 'rgba(118,147,74,.35)'; g.fillRect(-36, -54, 72, 108); g.strokeStyle = 'rgba(248,248,240,.9)'; g.lineWidth = 0.12; for (const s of [-1, 1]) { const q = g.createRadialGradient(0, s * 47, .5, 0, s * 47, 7); q.addColorStop(0, 'rgba(150,126,90,.85)'); q.addColorStop(1, 'rgba(150,126,90,0)'); g.fillStyle = q; g.fillRect(-9, s * 47 - 8, 18, 16); }
    g.strokeRect(-32, -50, 64, 100); g.beginPath(); g.moveTo(-32, 0); g.lineTo(32, 0); g.stroke(); g.beginPath(); g.arc(0, 0, 9.15, 0, 7); g.stroke(); for (const s of [-1, 1]) { g.strokeRect(-20, s > 0 ? 33.5 : -50, 40, 16.5); g.strokeRect(-9, s > 0 ? 44.5 : -50, 18, 5.5); } g.restore();
    // 園路と駐車場
    g.lineCap = 'round'; const path = (w, f) => { g.strokeStyle = f; g.lineWidth = w; g.beginPath(); g.moveTo(-600, 62); g.bezierCurveTo(-200, 50, -60, 40, 12, 9); g.bezierCurveTo(50, -12, 58, -80, 60, -140); g.stroke(); g.beginPath(); g.moveTo(-600, -152); g.bezierCurveTo(-200, -166, 200, -138, 700, -150); g.stroke(); };
    path(4.6, '#8f8b72'); path(3.6, '#a3a19a'); path(3.0, '#8d8e8a');
    g.setLineDash([2, 2]); path(.10, '#d9d8cf'); g.setLineDash([]);
    rect(LOT.x, LOT.z, LOT.w, LOT.d, '#838582'); rect(LOT.x - 9, LOT.z + 14, 9.2, LOT.d - 28, '#838582');
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(28,28,30,${rr(.05, .28)})`; g.beginPath(); g.ellipse(LOT.x + rr(2, 60), LOT.z + (R() < .5 ? rr(1.5, 4) : LOT.d - rr(1.5, 4)), rr(.08, .45), rr(.08, .35), 0, 0, 7); g.fill(); } // 油のしみ
    g.fillStyle = 'rgba(52,54,55,.28)'; for (const [x, z, w, d] of [[34, 27, 9, 1.4], [58, 38, 1.2, 9], [70, 29, 5, 3.4]]) g.fillRect(x, z, w, d); // 舗装を直した跡
    // はしごの足元: 踏まれて土が出た所とコンクリート
    const d = g.createRadialGradient(0, 0, 1, 0, 0, 9); d.addColorStop(0, 'rgba(146,122,90,.9)'); d.addColorStop(.45, 'rgba(146,122,90,.45)'); d.addColorStop(1, 'rgba(146,122,90,0)'); g.fillStyle = d; g.fillRect(-12, -12, 24, 24);
    for (let i = 0; i < 260; i++) { const a = rr(0, 6.28), q = 11 * R() ** .8; g.fillStyle = `rgba(${pick(['120,98,70', '160,136,102', '96,112,56'])},${rr(.08, .35)})`; g.beginPath(); g.ellipse(Math.cos(a) * q, Math.sin(a) * q, rr(.05, .7), rr(.05, .4), a, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(112,92,66,.35)'; g.lineWidth = .18; for (const s of [-.6, .6]) { g.beginPath(); g.moveTo(13 + s, 22); g.bezierCurveTo(11 + s, 14, 12 + s, 10, 11 + s, 3); g.stroke(); } // 軽トラックのわだち
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; return tex;
  }

  function facade(kind) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    const win = (x, y, w, h) => { g.fillStyle = '#c9ccce'; g.fillRect(x - 3, y - 3, w + 6, h + 6); const l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, '#2b3640'); l.addColorStop(1, '#5d6e7c'); g.fillStyle = l; g.fillRect(x, y, w, h); g.fillStyle = '#d8dbdc'; g.fillRect(x + w / 2 - 1, y, 2, h); };
    if (!kind) { win(30, 40, 70, 56); win(160, 44, 58, 48); win(28, 150, 86, 90); win(170, 158, 44, 40); g.fillStyle = '#0002'; g.fillRect(0, 122, 256, 5); g.fillStyle = '#0003'; g.fillRect(0, 246, 256, 10); }
    else { const n = kind, h = 256 / n; for (let i = 0; i < n; i++) { for (let k = 0; k < 6; k++) win(8 + k * 42, i * h + h * .16, 28, h * .5); g.fillStyle = '#b8babb'; g.fillRect(0, i * h + h * .62, 256, h * .3); g.fillStyle = '#0003'; g.fillRect(0, i * h + h * .92, 256, h * .08); } }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }

  function inst(geo, mat, list, shadow = true) { // list: [x,y,z, sx,sy,sz, ry, color]
    const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D(), c = new T.Color();
    list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.scale.set(a[3], a[4], a[5]); o.rotation.set(0, a[6] || 0, 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c.set(a[7] || '#fff')); });
    m.castShadow = m.receiveShadow = shadow; m.frustumCulled = false; return m;
  }
  function prism() { // 切妻屋根
    const g = new T.BufferGeometry(), a = .5, p = [-a, 0, a, a, 0, a, a, 1, 0, -a, 1, 0, a, 0, -a, -a, 0, -a, -a, 1, 0, a, 1, 0, a, 0, a, a, 0, -a, a, 1, 0, -a, 0, -a, -a, 0, a, -a, 1, 0];
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 11, 12, 13]); g.computeVertexNormals(); return g;
  }
  function blob(detail = 3) { // 木の葉のかたまり
    const g = new T.IcosahedronGeometry(1, detail), p = g.attributes.position, col = [], v = V();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 5.1 + v.y * 3) * Math.sin(v.y * 6.3 + 1) * Math.sin(v.z * 5.7 + 2) * .22 + Math.sin(v.x * 11 + v.z * 9) * Math.sin(v.y * 12) * .09; v.multiplyScalar(1 + n); p.setXYZ(i, v.x, v.y, v.z); const s = Math.max(.25, .62 + v.y * .38 + n * 1.3); col.push(s, s, s); }
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  }
  function strip(f, x0, x1, step, prof, mat) { // x方向に伸びる帯。prof: [zずれ, 高さ]
    const p = [], idx = [], n = prof.length; let k = 0;
    for (let x = x0; x <= x1; x += step, k++) for (const [dz, y] of prof) p.push(x, y, f(x) + dz);
    for (let i = 0; i < k - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new T.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; return m;
  }

  function build(renderer, lite) {
    seed = 7; // 画質を切り替えても同じ配置で作り直す
    // 撮影した素材。読み込めるまでは FINE の計算模様で代わりをする
    const PH = { uPh: { value: 0 } }; for (const k of ['tG', 'tGn', 'tD', 'tDn', 'tP', 'tPn', 'tW', 'tV']) PH[k] = { value: null }; for (const k of 'GDPWV') PH['m' + k] = { value: new T.Vector3(1, 1, 1) };
    const G = !lite && root.Gfx && root.Gfx.on ? root.Gfx : null; // パソコンだけの描画(gfx.js)。読み込めないときは、これまでの描き方にする
    const sc = new T.Scene(); if (!G) sc.fog = new T.FogExp2(FOG, 0.00030);
    const dome = G ? G.sky(SUN) : sky(); sc.add(dome);
    const pm = new T.PMREMGenerator(renderer), es = new T.Scene(); es.add(G ? G.sky(SUN, true) : sky()); const gd = new T.Mesh(new T.CircleGeometry(20000, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x4d5a35 })); gd.position.y = -40; es.add(gd);
    const env = pm.fromScene(es, 0, 1, 50000).texture; sc.environment = env;
    const sun = new T.DirectionalLight(0xfff0d8, 3.4); sun.position.copy(SUN).multiplyScalar(700).add(V(0, 0, -130)); sun.target.position.set(0, 0, -130); sc.add(sun, sun.target);
    sun.castShadow = true; const q = sun.shadow; q.mapSize.setScalar(lite ? 2048 : 4096); Object.assign(q.camera, { left: -430, right: 430, top: 400, bottom: -400, near: 50, far: 1500 }); q.bias = -0.0006; q.normalBias = 0.5;
    sc.add(new T.HemisphereLight(0xbcd4f0, 0x6b6a4a, 0.55));

    // 街の区画
    const blocks = [], main = [], walls = [], roofs = [], flats = [[], [], []], trees = [], trunks = [], treeP = [];
    const tree = (x, z, s) => { if (G && Math.abs(x - 262) < 7 + s * .8 && z < LEVEE + 30) x = 262 + (x < 262 ? -1 : 1) * (7 + s * .8); /* 橋と大通りを木が突き抜けないように、わきへずらす */ const near = Math.hypot(x, z), c = pick(['#4d6b2c', '#5b7734', '#3f5d2b', '#6d8038', '#7d7a35']); if (near < 158) return; // はしごが倒れて届く所には植えない
      const t0 = trees.length;
      trees.push([x, s * .95, z, s * .55, s * .62, s * .55, rr(0, 6), c]); if (R() < .6) trees.push([x + rr(-.35, .35) * s, s * .7, z + rr(-.35, .35) * s, s * .38, s * .4, s * .38, rr(0, 6), c]); trunks.push([x, 0, z, s * .06, s * .7, s * .06, 0, '#5b4a38']); treeP.push([x, z, s, t0, trees.length]); };
    const town = (z0, z1) => { let row = 0;
      for (let z = z0; z < z1; z += 38, row++) { if (row % 4 === 0) main.push(z - 3.5);
        for (let x = -1150; x < 1150; x += 74) { if (Math.abs(x + 34 - 262) < 45) continue;
          const kind = R(), far = riverZ(x) - RIVER - 62; if (z < 0 && z + 34 > far) continue;
          blocks.push({ x, z, w: 68, d: 31, c: kind < .12 ? '#8a9a56' : kind < .2 ? '#a58d62' : pick(['#a3a08f', '#9d9b8a', '#a8a494']) });
          if (kind < .2) { if (R() < .5) for (let i = 0; i < 6; i++) tree(x + rr(3, 65), z + rr(3, 28), rr(3, 6)); continue; }
          if (kind < .32) { const k = Math.floor(R() * 3), h = [15, 24, 36][k]; flats[k].push([x + 34, h / 2, z + 15, rr(34, 56), h, 13, 0, pick(['#e9e4da', '#d9d2c6', '#cfc6b8', '#e4e6e6'])]); for (let i = 0; i < 4; i++) tree(x + rr(2, 66), z + rr(25, 30), rr(3, 6)); continue; }
          for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { if (R() < .06) continue;
            const w = rr(8, 10.5), d = rr(7.5, 10), h = R() < .85 ? rr(5.4, 6.2) : 3.2, a = (R() < .5 ? 0 : Math.PI / 2) + rr(-.03, .03), hx = x + 7 + i * 13.4 + rr(-.8, .8), hz = z + 7.5 + j * 15.5 + rr(-.8, .8);
            walls.push([hx, h / 2, hz, w, h, d, a, pick(['#ece7dc', '#ddd5c6', '#cbbfae', '#e8e9e7', '#b9b2a6', '#d6cdbb', '#a89c8c'])]);
            roofs.push([hx, h, hz, w + 1.3, rr(1.6, 2.5), d + 1.3, a, pick(['#4c545c', '#5b6167', '#3f464d', '#6d4b3b', '#7b5a45', '#54606b', '#4a4038', '#8a4a36'])]); if (R() < .35) tree(hx + 6, hz + rr(-5, 5), rr(2, 4)); } } } };
    town(-1160, -300); town(LEVEE + 30, LEVEE + 470);
    for (let i = 0; i < 230; i++) { const x = rr(-900, 900); tree(x, riverZ(x) + RIVER + rr(12, 24), rr(3, 7)); if (i < 150) tree(x, riverZ(x) - RIVER - rr(10, 24), rr(3, 8)); }
    for (let i = 0; i < 46; i++) tree(-640 + i * 26 + rr(-2, 2), LEVEE - 22 + rr(-2, 2), rr(6, 9));
    for (let i = 0; i < 60; i++) { const s = R() < .5 ? -1 : 1; tree(s * rr(172, 420), rr(-140, 120), rr(4, 9)); }

    if (G) { let q = 19; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let z = -1160; z < -335; z += 38) { const k = r(); blocks.push({ x: 279, z, w: 47, d: 33, c: k < .6 ? '#71854a' : k < .85 ? '#7c7e7e' : '#a58d62' }); if (k < .6) for (let i = 0; i < 9; i++) treeP.push([281 + 43 * r(), z + 1.5 + 30 * r(), 3 + 4 * r(), 0, 0]); } } // 大通りのわきの空き地: 緑地と駐車場
    // 地面
    const gm = tex => grain(new T.MeshStandardMaterial({ map: tex, roughness: 1, envMapIntensity: .5 }), { scale: 2.6, amp: .28, tint: .16, PH, fine: G ? 2 : 1 });
    const far = new T.Mesh(new T.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), gm(paintGround(lite ? 2048 : 4096, 2400, 0, 0, { blocks, main, yard: G && walls }, G ? '#6f7275' : undefined))); far.receiveShadow = true;
    const NG = 344, NZ = -4, nt = paintGround(lite ? 3072 : 4096, NG, 0, NZ, { blocks, main });
    const map = document.createElement('canvas'); map.width = map.height = 688; const mg = map.getContext('2d', { willReadFrequently: true }); mg.drawImage(nt.image, 0, 0, 688, 688); const px = mg.getImageData(0, 0, 688, 688).data;
    const groundAt = (x, z) => { const i = Math.floor((x + NG / 2) * 2), j = Math.floor((z - NZ + NG / 2) * 2); if (i < 0 || j < 0 || i > 687 || j > 687) return [111, 135, 69]; const k = (j * 688 + i) * 4; return [px[k], px[k + 1], px[k + 2]]; };
    const near = new T.Mesh(new T.PlaneGeometry(NG, NG).rotateX(-Math.PI / 2), gm(nt)); near.geometry.translate(0, .02, NZ); near.receiveShadow = true; far.position.y = -.07;
    const out = new T.Mesh(new T.RingGeometry(1150, 26000, 64).rotateX(-Math.PI / 2), G ? G.land(NOISE) : grain(new T.MeshStandardMaterial({ color: 0x7d8478, roughness: 1 }), { scale: .05, amp: 0, tint: .5 })); out.position.y = -1.5;
    sc.add(far, near, out);
    const lm = c => grain(new T.MeshStandardMaterial({ color: c, roughness: 1, side: T.DoubleSide, envMapIntensity: .5 }), { scale: 2.6, amp: .28, tint: .16, PH, fine: 1 }), grass = lm(0x687c43), road = lm(0x7b7c7a);
    const lev = [[17, 0], [5, 5], [-5, 5], [-17, 0]], lz = x => riverZ(x) - RIVER - 38, l2 = () => LEVEE;
    sc.add(strip(lz, -1200, 1200, 20, lev, grass), strip(l2, -1200, 1200, 100, lev, grass), strip(lz, -1200, 1200, 20, [[3.0, 5.06], [-3.0, 5.06]], road), strip(l2, -1200, 1200, 100, [[3.0, 5.06], [-3.0, 5.06]], road));
    // 川。流れる波、深さで変わる色、風で荒れた所となめらかな所、岸ぎわの濁りを計算する
    const hitU = { value: new T.Vector4(0, 0, -1, 0) }; // 水に落ちた所 (x, z, 落ちてからの秒, 勢い)
    const water = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .08, side: T.DoubleSide, envMapIntensity: 1.15 });
    water.onBeforeCompile = q => { q.uniforms.uT = grain.time; q.uniforms.uHit = hitU; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP=position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vGP;uniform float uT;uniform vec4 uHit;float wRough;vec2 wN;${NOISE}
        vec3 wv(vec2 p,float f,vec2 dir,float sp,float px){float a=clamp(1.6-px*f*1.5,0.,1.);if(a<=0.)return vec3(0.);vec3 q=vec3(p*f+dir*uT*sp,uT*sp*.55);float e=.22,h=gn(q);return vec3(gn(q+vec3(e,0.,0.))-h,gn(q+vec3(0.,e,0.))-h,h-.5)*a;}`)
        .replace('#include <color_fragment>', `vec2 wp=vGP.xz;float s=(wp.y+238.-30.*sin(wp.x/330.+.5))/${(RIVER - 3).toFixed(1)},px=length(fwidth(wp));
          float ruff=smoothstep(.34,.66,gn(vec3(wp.x*.013+uT*.02,wp.y*.034,uT*.03))),bed=gn(vec3(wp*.022,2.))*.6+gn(vec3(wp*.07,8.))*.4;
          float dep=clamp((1.-abs(s))*1.9+(bed-.5)*1.1,0.,1.);vec3 col=mix(vec3(.118,.118,.066),vec3(.018,.044,.042),smoothstep(.0,.75,dep));
          col*=.86+.28*gn(vec3(wp.x*.05-uT*.1,wp.y*.16,4.));float edge=smoothstep(.955,1.,abs(s)+(gn(vec3(wp*.7,uT*.4))-.5)*.03);col=mix(col,vec3(.20,.20,.16),edge*.6);diffuseColor.rgb=col;
          vec2 dr=vec2(-1.,.12);vec3 w0=wv(wp*vec2(.8,1.25),.16,dr,.35,px)*2.2+wv(wp*vec2(.75,1.3),.52,dr+vec2(0.,.3),.8,px)*2.0+wv(mat2(.8,-.6,.6,.8)*wp,1.55,dr,1.5,px)*1.7+wv(mat2(.6,.8,-.8,.6)*wp,4.6,vec2(1.,.4),2.6,px)*1.4;
          wN=w0.xy*mix(.10,.34,ruff);wRough=mix(.05,.13,ruff)+.13*smoothstep(.15,3.,px);
          if(uHit.z>=0.){ // 落ちた所から広がる波と、白い泡
            float ht=uHit.z;vec2 hd=wp-uHit.xy;float r=length(hd),ph=9.81*ht*ht/(4.*max(r,.3)),wk=ph/max(r,.3);wN-=hd/max(r,.1)*sin(ph)*.95*uHit.w*smoothstep(24.,6.,wk)*smoothstep(.25,.9,wk)*exp(-r*.10)*step(.12,ht);
            float R=uHit.w*(1.0+2.8*(1.-exp(-ht*1.3))),fn=gn(vec3(wp*1.7,ht*.5))*.5+gn(vec3(wp*4.9,ht*.8))*.32+gn(vec3(wp*13.,ht))*.18;
            wN+=(vec2(gn(vec3(wp*2.6,ht*2.4)),gn(vec3(wp*2.6+9.,ht*2.4)))-.5)*2.2*smoothstep(R*1.5,R*.4,r)*exp(-ht*.55);
            float fm=smoothstep(R,R*.30,r+(fn-.5)*R*1.2)*smoothstep(.34+.20*(1.-exp(-ht*.4)),.60,fn+.10)*exp(-ht*.09);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.66,.72,.70)*(.7+.6*fn),fm*.95);wRough=mix(wRough,.85,fm);}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=wRough;').replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(normalize(vec3(-wN.x,1.,-wN.y)),0.)).xyz);'); };
    sc.add(strip(riverZ, -1200, 1200, 20, [[RIVER, WATER], [0, WATER], [-RIVER, WATER]], water));
    // コンクリートの護岸。1.5m角のブロックの目地と、水ぎわの黒ずみをつける
    const bank = new T.MeshStandardMaterial({ color: 0xa9a69c, roughness: .95, side: T.DoubleSide, envMapIntensity: .5 });
    bank.onBeforeCompile = q => { Object.assign(q.uniforms, PH); q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP=position;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP;' + NOISE + PHOTO_HEAD).replace('#include <color_fragment>', `float bs=vGP.z+238.-30.*sin(vGP.x/330.+.5);vec2 bp=vec2(vGP.x,abs(bs));if(uPh>.5)diffuseColor.rgb*=two(tP,bp*.25,.3).rgb/mP*mix(vec3(1.),texture2D(tV,bp/30.).rgb/mV,.8);
        vec2 jt=abs(fract(vec2(bp.x/1.5,(vGP.y-.03)/.62))-.5),jw=fwidth(vec2(bp.x/1.5,vGP.y/.62));float jn=max(smoothstep(.485-jw.x,.5,jt.x)*clamp(.05/jw.x,0.,1.),smoothstep(.47-jw.y,.5,jt.y)*clamp(.08/jw.y,0.,1.))*step(vGP.y,.0);
        diffuseColor.rgb*=1.-.45*jn;float wet=smoothstep(-1.1,-2.0,vGP.y+(gn(vec3(bp*.8,1.))-.5)*.7);diffuseColor.rgb*=mix(vec3(1.),vec3(.34,.36,.29),wet);diffuseColor.rgb*=.78+.44*gn(vec3(bp*vec2(.35,1.6),6.));`); };
    for (const s of [-1, 1]) sc.add(strip(riverZ, -1200, 1200, 10, [[s * (RIVER + 1.2), .035], [s * (RIVER - .1), .035], [s * (RIVER - 4.2), WATER - .5]], bank));
    // 中州。川の流れで積もった砂利
    { const g = new T.PlaneGeometry(2, 2, 60, 24).rotateX(-Math.PI / 2), mt = grain(new T.MeshStandardMaterial({ color: 0x8d8674, roughness: 1, envMapIntensity: .5 }), { scale: 2.2, amp: .5, tint: .55 });
      { const L = new T.TextureLoader(), f = (n, k) => L.load('assets/textures/ground/' + n + '.jpg', t => { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (k === 'map') { t.colorSpace = T.SRGBColorSpace; mt.color.set(0xe3d3b2); } mt[k] = t; mt.needsUpdate = true; }); f('pave_d', 'map'); f('pave_n', 'normalMap'); mt.normalScale.set(1.4, 1.4); } for (const [x, w, d, o] of BARS) { const q = g.clone(), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getZ(i), X = x + u * w, n = .5 + .5 * Math.sin(X * .11 + v * 2) * Math.cos(X * .043 + 1), h = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v); p.setXYZ(i, X, WATER - .35 + h * (.65 + .5 * n), riverZ(X) + o + v * d * (.7 + .3 * n)); q.attributes.uv.setXY(i, p.getX(i) * .5, p.getZ(i) * .5); } q.computeVertexNormals(); const m = new T.Mesh(q, mt); m.receiveShadow = true; sc.add(m); } }

    // 建物と木。遠くの木は形を粗くして軽くする
    const std = o => new T.MeshStandardMaterial({ roughness: .9, envMapIntensity: .6, ...o }), leaf = grain(std({ vertexColors: true, roughness: 1 }), { scale: 7.5, amp: 1.1, tint: .75 });
    const box = new T.BoxGeometry(1, 1, 1);
    sc.add(inst(box, G ? G.wall(std, facade(0)) : std({ map: facade(0) }), walls), inst(prism(), G ? G.roof(std) : std({ roughness: .6 }), roofs)); if (!G) sc.add((l => lite ? inst(blob(3), leaf, l) : inst(...root.HiGround.crown(), l))(trees.filter(t => Math.hypot(t[0], t[2]) < 270)));
    // 遠い木は面の少ない形で描く。落ちる先の近くにある木だけ、細かい形に差し替える(スマートフォンは270m、パソコンは600mより先)
    const FAR = G ? 1e9 : lite ? 270 : 600, mid = trees.filter(t => { const d = Math.hypot(t[0], t[2]); return d >= 270 && d < FAR; }), farL = trees.filter(t => Math.hypot(t[0], t[2]) >= FAR), farM = inst(blob(0), leaf, farL), farAll = farM.instanceMatrix.array.slice(), NT = 260, closeM = inst(blob(1), leaf, farL.slice(0, NT)); closeM.count = 0; closeM.castShadow = false; if (mid.length && !G) sc.add(inst(blob(1), leaf, mid)); if (!G) sc.add(farM, closeM);
    const treeC = [NaN, NaN], treesNear = (x, z) => { if (G) { gt.near(x, z); return; } // 落ちる先(x,z)のまわり130mの木を細かくする。大きく動いたときだけ作り直す
      if (Math.hypot(x - treeC[0], z - treeC[1]) < 45) return; const first = treeC[0] !== treeC[0]; treeC[0] = x; treeC[1] = z; if (first && Math.hypot(x, z) < FAR - 130) return; const a = farM.instanceMatrix.array, c = new T.Color(); a.set(farAll); let n = 0;
      farL.forEach((t, i) => { if (n < NT && Math.hypot(t[0] - x, t[2] - z) < 130) { closeM.instanceMatrix.array.set(farAll.subarray(i * 16, i * 16 + 16), n * 16); farM.getColorAt(i, c); closeM.setColorAt(n++, c); a.fill(0, i * 16, i * 16 + 15); } });
      closeM.count = n; farM.instanceMatrix.needsUpdate = closeM.instanceMatrix.needsUpdate = closeM.instanceColor.needsUpdate = true; };
    const tg = new T.CylinderGeometry(1, 1.3, 1, 6); tg.translate(0, .5, 0); if (!G) sc.add(inst(tg, std({}), trunks));
    const ft = G && G.farTown(inst, box, prism(), std, [facade(0), facade(5), facade(8), facade(12)]); if (G) { sc.add(...ft.M); const far = (x, z) => Math.abs(x) > 415 || z < -500 || z > 240, b = l => l.filter(t => far(t[0], t[2]));
      sc.add(G.groundShade(SUN, [...b(walls).map(t => [...t.slice(0, 7), .03, 1.2]), ...flats.flatMap(b).map(t => [...t.slice(0, 7), .03, .9]), ...ft.W.map(t => [...t.slice(0, 7), -1.42, 1.2]), ...ft.F.flat().map(t => [...t.slice(0, 7), -1.42, .6])], [...treeP.filter(t => far(t[0], t[1])).map(t => [t[0], t[1], t[2], .03]), ...ft.Tr.map(t => [t[0], t[1], t[2], -1.42])])); }
    if (G) { let q = 77; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, l = [], C = ['#e9eaea', '#c9ccce', '#23262a', '#8d9399', '#7a2a2c', '#2d4a78', '#d8d2c2', '#4c5a50']; for (let i = 0; i < 1500 && l.length < 620; i++) { const b = blocks[Math.floor(r() * blocks.length)], s = r() < .5; l.push(s ? [b.x + r() * b.w, .02, b.z + (r() < .5 ? -1.6 : b.d + 1.6), 1, 1, 1, Math.PI / 2, C[Math.floor(r() * 8)]] : [b.x - 1.8, .02, b.z + r() * b.d, 1, 1, 1, 0, C[Math.floor(r() * 8)]]); } for (let z = -330; z > -1150; z -= 9 + 40 * r()) l.push([262 + (r() < .5 ? -1 : 1) * (2.6 + 3.4 * Math.floor(r() * 2)), .06, z, 1, 1, 1, 0, C[Math.floor(r() * 8)]]); for (let z = -345; z > -1150; z -= 17) for (const e of [-15, 15]) treeP.push([262 + e + r() * 1.5, z + r() * 4, 3.6 + 1.6 * r(), 0, 0]);
      G.street(sc, inst, 262, -316, -1160, l); }
    const gt = G && G.grove(sc, SUN, treeP.concat(ft.Tr), { inst, trees, trunks, crown: root.HiGround.crown(), trunk: [tg, std({})] });
    [5, 8, 12].forEach((n, i) => sc.add(inst(box, G ? G.wall(std, facade(n), 1) : std({ map: facade(n) }), flats[i])));
    sc.add(inst(box, grain(std({ roughness: .95 }), { scale: 1.2, amp: .2, tint: .08 }), flats.flat().flatMap(b => { const y = b[1] + b[4] / 2, e = '#b9b6ad'; return [[b[0], y + .15, b[2], b[3], .3, b[5], 0, '#8f908c'], ...[-1, 1].flatMap(s => [[b[0], y + .55, b[2] + s * (b[5] / 2 - .1), b[3], 1.1, .22, 0, e], [b[0] + s * (b[3] / 2 - .1), y + .55, b[2], .22, 1.1, b[5], 0, e]])]; }))); // 屋上の床と、ふちの低い壁

    // 橋
    const parts = [], bx = 262, z0 = LEVEE, z1 = lz(bx); parts.push([bx, 7.2, (z0 + z1) / 2, 11, 1.2, z0 - z1 + 30, 0, '#a9abab'], [bx - 5.3, 8.4, (z0 + z1) / 2, .25, 1.1, z0 - z1 + 30, 0, '#dfe3e2'], [bx + 5.3, 8.4, (z0 + z1) / 2, .25, 1.1, z0 - z1 + 30, 0, '#dfe3e2'], [bx, 7.83, (z0 + z1) / 2, 9.6, .08, z0 - z1 + 30, 0, '#5b5d60']);
    for (let z = LEVEE - 38; z > z1; z -= 48) parts.push([bx, 2.2, z, 8, 9.4, 2.2, 0, '#989a98']);
    sc.add(inst(box, std({ roughness: .55 }), parts)); if (G) G.deck(sc, bx, z0 + 15, z1 - 15);
    // 実寸の車・人・道具(props.js)
    const bez = (p, t) => { const q = 1 - t, f = i => q * q * q * p[0][i] + 3 * q * q * t * p[1][i] + 3 * q * t * t * p[2][i] + t * t * t * p[3][i], d = i => 3 * (q * q * (p[1][i] - p[0][i]) + 2 * q * t * (p[2][i] - p[1][i]) + t * t * (p[3][i] - p[2][i])); return [f(0), f(1), Math.atan2(-d(0), -d(1))]; };
    const pathAt = t => { const u = .72 + (t - .42) * 2.1; return u < 1 ? bez([[-600, 62], [-200, 50], [-60, 40], [12, 9]], u) : bez([[12, 9], [50, -12], [58, -80], [60, -140]], u - 1); };
    const fieldAt = (x, z) => [-96 + x * Math.cos(.12) + z * Math.sin(.12), -64 - x * Math.sin(.12) + z * Math.cos(.12)];
    const prop = root.Props.build(sc, { inst, std, SUN, rr, pick, path: pathAt, field: fieldAt, LOT, lite });

    // 送電線の鉄塔
    const pyl = [], P = []; const bar = (a, b, w) => { const d = b.clone().sub(a), l = d.length(), g = new T.BoxGeometry(w, l, w); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); pyl.push(g); };
    const W = y => 4.2 * (1 - y / 62) + .5; for (let y = 0; y < 48; y += 6) { const a = W(y), b = W(y + 6), k = [[1, 1], [1, -1], [-1, -1], [-1, 1]]; k.forEach(([x, z], i) => { const [u, w] = k[(i + 1) % 4]; bar(V(x * a, y, z * a), V(x * b, y + 6, z * b), .28); bar(V(x * a, y, z * a), V(u * b, y + 6, w * b), .14); bar(V(u * a, y, w * a), V(x * b, y + 6, z * b), .14); }); }
    for (const y of [32, 39, 46]) for (const s of [-1, 1]) { bar(V(0, y, 0), V(0, y + .3, s * 9), .26); bar(V(0, y + 2.5, 0), V(0, y + .3, s * 9), .16); }
    const merged = (() => { const pos = [], nor = []; for (const g of pyl) { const n = g.toNonIndexed(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g; })();
    for (let i = 0; i < 7; i++) P.push([-1050 + i * 320, 0, -395 - i * 18, 1, 1, 1, .06, '#a7aeb2']); sc.add(inst(merged, std({ metalness: .4, roughness: .5 }), P));
    const wire = []; for (let i = 0; i < 6; i++) for (const y of [32, 39, 46]) for (const s of [-9, 9]) for (let k = 0; k < 16; k++) for (const t of [k / 16, (k + 1) / 16]) wire.push(P[i][0] + 320 * t, y - 34 * t * (1 - t), P[i][2] - 18 * t + s);
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.Float32BufferAttribute(wire, 3)); sc.add(new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0x4a5258, transparent: true, opacity: .6 })));

    // 山
    const mount = (r, h, col, s) => { const p = [], id = [], n = 260; for (let i = 0; i <= n; i++) { const a = -Math.PI + i / n * 6.2832; let y = 0, k = 1; for (let o = 0; o < 6; o++) { y += Math.abs(Math.sin(a * 2.3 * k * 1.7 + s * (o + 1))) / k; k *= 2; } y = h * (.25 + y * .42) * (.55 + .45 * Math.cos(a - .5)); p.push(Math.sin(a) * r, -60, -Math.cos(a) * r, Math.sin(a) * r, y, -Math.cos(a) * r); if (i) { const b = i * 2; id.push(b - 2, b, b - 1, b, b + 1, b - 1); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(id); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: col, side: T.DoubleSide, fog: false })); m.frustumCulled = false; return m; };
    if (G) sc.add(G.mountains(grain)); else sc.add(mount(19000, 1900, new T.Color(.45, .57, .72), 1.3), mount(13000, 950, new T.Color(.34, .46, .58), 4.1), mount(8000, 380, new T.Color(.25, .36, .42), 2.2));

    // 車
    const cars = []; for (let i = 0; i < 30; i++) cars.push({ k: i % 3, s: rr(0, 2400), v: rr(10, 16) * (R() < .5 ? 1 : -1) });
    const [cb, ct] = prop.car('hatch'), cl = cars.map(() => [0, 0, 0, 1, 1, 1, 0, pick(['#f1f1f1', '#d8dadb', '#1f2226', '#8d9399', '#a3282b', '#2d5488'])]), carM = inst(cb, prop.paint, cl, false), carT = inst(ct, prop.part, cl.map(c => [...c.slice(0, 7), '#fff']), false); carT.instanceMatrix = carM.instanceMatrix; sc.add(carM, carT);
    // 鳥
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.25, 0, 0, .25, -.75, 0, .1, 0, 0, -.25, .75, 0, .1, 0, 0, .25], 3));
    const birds = Array.from({ length: 9 }, (_, i) => { const m = new T.Mesh(bg.clone(), new T.MeshBasicMaterial({ color: 0x2a2d30, side: T.DoubleSide })); m.userData = { r: rr(45, 120), a: rr(0, 6), y: rr(.45, .95), w: rr(.05, .1), p: rr(0, 6) }; sc.add(m); return m; });

    // 着地点のまわりだけに生やす草と小石
    const NB = lite ? 20000 : 42000, NS = lite ? 1000 : 2400, NF = lite ? 260 : 520, bp = [], bcA = [], bi = [], bn = [];
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + .3, l = .35 + .3 * ((k * 7) % 5) / 5, w = .055, ox = Math.cos(a * 2.3) * .22, oz = Math.sin(a * 1.7) * .22, dx = Math.cos(a), dz = Math.sin(a), o = bp.length / 3;
      for (const [h, t] of [[0, 1], [.5, .8], [.85, .45]]) for (const s of [-1, 1]) { bp.push(ox + dx * l * h * h - dz * w * t * s, h * (1 - l * .3 * h), oz + dz * l * h * h + dx * w * t * s); const q = .55 + .55 * h; bcA.push(q, q, q * .9); bn.push(dx * .3, 1, dz * .3); }
      bp.push(ox + dx * l, 1 - l * .3, oz + dz * l); bcA.push(1.2, 1.2, 1); bn.push(dx * .3, 1, dz * .3); bi.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4, o + 4, o + 5, o + 6); }
    const bgeo = new T.BufferGeometry(); bgeo.setAttribute('position', new T.Float32BufferAttribute(bp, 3)); bgeo.setAttribute('normal', new T.Float32BufferAttribute(bn, 3)); bgeo.setAttribute('color', new T.Float32BufferAttribute(bcA, 3)); bgeo.setIndex(bi);
    const blades = new T.InstancedMesh(bgeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide, envMapIntensity: .5 }), NB), stones = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshStandardMaterial({ roughness: .95, envMapIntensity: .5, flatShading: true }), NS);
    // 落ち葉・シロツメクサ・タンポポ
    const lg = new T.CircleGeometry(1, 7).rotateX(-Math.PI / 2); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * .55, .18 * (p.getX(i) ** 2) + .12 * p.getZ(i) * p.getZ(i), p.getZ(i)); lg.computeVertexNormals(); }
    const leaves = new T.InstancedMesh(lg, new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .85, envMapIntensity: .5 }), NF), flowers = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ roughness: .9, flatShading: true, envMapIntensity: .6 }), NF);
    // 草や葉は薄いので、裏から見ても黒くならないようにする
    for (const m of [blades, leaves]) m.material.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal*=faceDirection;'); };
    const patchG = new T.Group(); for (const m of [blades, stones, leaves, flowers]) { m.frustumCulled = false; m.receiveShadow = false; patchG.add(m); } patchG.visible = false; sc.add(patchG); let patchAt = null;
    function patch(x, z) {
      if (patchAt && Math.hypot(x - patchAt[0], z - patchAt[1]) < 2) return; patchAt = [x, z]; const c = new T.Color(), o = new T.Object3D(); let sd = 12345; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const pad = () => false;
      for (let i = 0; i < NB; i++) { const a = r() * 6.2832, d = .03 + 10 * Math.pow(r(), .85), edge = Math.min(1, (10.1 - d) / 3.5), gx = x + Math.cos(a) * d, gz = z + Math.sin(a) * d, q = groundAt(gx, gz), green = (q[1] - q[0]) / 40, ok = !pad(gx, gz) && r() < Math.max(.05, green), h = ok ? (.030 + .045 * r()) * (green < .3 ? .7 : 1) * edge : 0;
        o.position.set(gx, .012, gz); o.rotation.set((r() - .5) * .5, r() * 6.28, (r() - .5) * .5); const w = h ? .045 + .045 * r() : 0; o.scale.set(w, h, w); o.updateMatrix(); blades.setMatrixAt(i, o.matrix); const v = .72 + .42 * r(), dry = r() < .10; c.setRGB(q[0] / 255 * v * (dry ? 1.45 : 1.12), q[1] / 255 * v * 1.04, q[2] / 255 * v * (dry ? 1.15 : 1.05), T.SRGBColorSpace); blades.setColorAt(i, c); }
      for (let i = 0; i < NS; i++) { const a = r() * 6.2832, d = 9 * Math.sqrt(r()), gx = x + Math.cos(a) * d, gz = z + Math.sin(a) * d, q = groundAt(gx, gz), bare = q[1] < q[0] + 6, k = pad(gx, gz) || (!bare && r() < .85) ? 0 : .004 + .016 * r() ** 3; o.position.set(gx, .02 + k * .3, gz); o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.set(k, k * (.5 + .4 * r()), k * (.7 + .5 * r())); o.updateMatrix(); stones.setMatrixAt(i, o.matrix); const v = .55 + .6 * r(); c.setRGB(q[0] / 255 * v, q[0] / 255 * v * .96, q[0] / 255 * v * .88, T.SRGBColorSpace); stones.setColorAt(i, c); }
      for (let i = 0; i < NF; i++) { const a = r() * 6.2832, d = 10 * Math.pow(r(), .7), gx = x + Math.cos(a) * d, gz = z + Math.sin(a) * d, q = groundAt(gx, gz), g = q[1] > q[0] + 8 && !pad(gx, gz), s = pad(gx, gz) ? 0 : .012 + .022 * r();
        o.position.set(gx, g ? .035 + .02 * r() : .024, gz); o.rotation.set((r() - .5) * .9, r() * 6.28, (r() - .5) * .9); o.scale.set(s, s, s); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix); leaves.setColorAt(i, c.set(['#8a5a2b', '#a8793a', '#6e4a28', '#b58f4a', '#7c6a35'][Math.floor(r() * 5)]));
        const b = Math.floor(i / 9) * 2.399, e = 9 * Math.sqrt((Math.floor(i / 9) + .5) / (NF / 9)), fx = x + Math.cos(b) * e + (r() - .5) * .9, fz = z + Math.sin(b) * e + (r() - .5) * .9, fq = groundAt(fx, fz), ok = fq[1] > fq[0] + 12 && !pad(fx, fz), k = ok ? .008 + .006 * r() : 0; o.position.set(fx, .06 + .03 * r(), fz); o.rotation.set(0, r() * 6, 0); o.scale.set(k, k * .75, k); o.updateMatrix(); flowers.setMatrixAt(i, o.matrix); flowers.setColorAt(i, c.set(Math.floor(i / 9) % 4 === 0 ? '#f2c21c' : '#efeee6')); }
      for (const m of [blades, stones, leaves, flowers]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    }

    // はしごと人の影。太陽には見かけの大きさがあるので、高い所の影ほど幅広く薄くなる
    const SN = 110, sg = new T.BufferGeometry(), sp = new Float32Array(SN * 2 * 4 * 3), sa = new Float32Array(SN * 2 * 4 * 4), si = [];
    for (let k = 0; k < 2; k++) for (let i = 0; i < SN - 1; i++) for (let j = 0; j < 3; j++) { const a = (k * SN + i) * 4 + j; si.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
    sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('color', new T.BufferAttribute(sa, 4)); sg.setIndex(si);
    const smat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16 });
    const shade = new T.Mesh(sg, smat); shade.frustumCulled = false; shade.renderOrder = 3; sc.add(shade);
    const bc = document.createElement('canvas'); bc.width = bc.height = 64; const b2 = bc.getContext('2d'), rg = b2.createRadialGradient(32, 32, 4, 32, 32, 32); rg.addColorStop(0, 'rgba(12,18,26,.62)'); rg.addColorStop(.45, 'rgba(12,18,26,.45)'); rg.addColorStop(1, 'rgba(12,18,26,0)'); b2.fillStyle = rg; b2.fillRect(0, 0, 64, 64);
    const man = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: new T.CanvasTexture(bc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -9, polygonOffsetUnits: -18 })); man.rotation.y = Math.atan2(-SUN.x, -SUN.z); man.renderOrder = 4; sc.add(man);
    // 地面が近づいたら、丸い影を、今の姿勢どおりの人の形の影に替える。太陽の向きから見た体の形を小さな絵に描き、地面へ写す。
    // ふちのぼけは、太陽の見かけの大きさ(約0.53度)と体の高さから決まる。近づくほど、くっきりする
    const HB = 1.3, shT = new T.WebGLRenderTarget(320, 320, { depthBuffer: false }), shC = new T.OrthographicCamera(-HB, HB, HB, -HB, .1, 12), shG = new T.BufferGeometry(), shP = new Float32Array(12); shG.setAttribute('position', new T.BufferAttribute(shP, 3)); shG.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); shG.setIndex([0, 1, 2, 1, 3, 2]);
    const shM = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: shT.texture }, r: { value: .05 }, a: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform float r,a;void main(){float s=0.;for(int i=0;i<40;i++){float f=float(i)+.5,k=sqrt(f/40.)*r,g=f*2.399963;s+=texture2D(t,u+vec2(cos(g),sin(g))*k).r;}gl_FragColor=vec4(.012,.018,.028,a*s/40.);}' }), shQ = new T.Mesh(shG, shM); shQ.frustumCulled = false; shQ.renderOrder = 5; shQ.visible = false; sc.add(shQ); const sR = V(), sU = V(), clr = new T.Color();
    const pj = (p, o) => { const k = Math.max(0, p.y) / SUN.y; return o.set(p.x - SUN.x * k, .06, p.z - SUN.z * k); };
    let hi = null; if (!lite) root.HiGround.build({ ren: renderer, sc, sun, SUN, groundAt, surf, near, NG, NZ, time: grain.time }).then(h => { hi = h; }, e => console.warn('細かい地面を読み込めませんでした', e));
    // その場所が何で、高さがいくつか。落ちたときの当たりと、反応の作り分けに使う
    // 屋根と屋上。高く伸びると街にも届くので、近くの建物だけを区画ごとの表から探す
    const CELL = 40, cells = new Map(), cellOf = (x, z) => Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
    const lay = (b, gable) => { const r = Math.hypot(b[3], b[5]) / 2, e = { x: b[0], z: b[2], y: gable ? b[1] : b[1] + b[4] / 2 + .3, w: b[3] / 2, d: b[5] / 2, rise: gable ? b[4] : 0, c: Math.cos(b[6]), s: Math.sin(b[6]) }; for (let i = Math.floor((e.x - r) / CELL); i <= Math.floor((e.x + r) / CELL); i++) for (let j = Math.floor((e.z - r) / CELL); j <= Math.floor((e.z + r) / CELL); j++) { const k = i * 1000 + j; cells.has(k) ? cells.get(k).push(e) : cells.set(k, [e]); } };
    roofs.forEach(b => lay(b, true)); flats.forEach(f => f.forEach(b => lay(b, false)));
    const roofAt = (x, z) => { let best = null; for (const e of cells.get(cellOf(x, z)) || []) { const dx = x - e.x, dz = z - e.z, u = dx * e.c - dz * e.s, v = dx * e.s + dz * e.c; if (Math.abs(u) > e.w || Math.abs(v) > e.d) continue; const y = e.y + e.rise * (1 - Math.abs(v) / e.d); if (!best || y > best.y) best = { k: 'concrete', y, roof: e.rise ? 'house' : 'flat' }; } return best; };
    function surf(x, z) {
      if (Math.abs(x - bx) < 5.5 && z < z0 + 15 && z > z1 - 15) return { k: 'pave', y: 7.87, roof: 'bridge' };
      { const b = roofAt(x, z); if (b) return b; }
      const dz = z - riverZ(x), s = Math.abs(dz);
      if (s < RIVER - .1) { for (const [X, w, d, off] of BARS) { const u = (x - X) / w; if (Math.abs(u) >= 1) continue; const e = dz - off, nn = v => .5 + .5 * Math.sin(x * .11 + v * 2) * Math.cos(x * .043 + 1), v = e / (d * (.7 + .3 * nn(e / d))); if (Math.abs(v) >= 1) continue; const y = WATER - .35 + (1 - u * u) * (1 - v * v) * (.65 + .5 * nn(v)); if (y > WATER + .03) return { k: 'gravel', y }; } const y = .035 - (RIVER - .1 - s) / 4.1 * 2.735; return y > WATER ? { k: 'concrete', y } : { k: 'water', y: WATER }; }
      if (s < RIVER + 1.2) return { k: 'concrete', y: .035 };
      for (const c of [LEVEE, lz(x)]) { const d = Math.abs(z - c); if (d < 17) return { k: d < 3 ? 'pave' : 'turf', y: d < 3 ? 5.06 : Math.max(.02, Math.min(5, (17 - d) / 12 * 5)), hill: true }; }
      if (x > LOT.x - .5 && x < LOT.x + LOT.w + .5 && z > LOT.z - .5 && z < LOT.z + LOT.d + .5) { const c = prop.rideAt(x, z); return c ? { k: 'car', y: c.y, car: c } : { k: 'pave', y: .02 }; }
      const q = groundAt(x, z), hi_ = Math.max(...q), sat = (hi_ - Math.min(...q)) / Math.max(1, hi_); return { k: q[1] > q[0] - 1 && sat > .16 ? 'turf' : sat < .17 ? 'pave' : 'dirt', y: .02 };
    }
    const canopy = (x, y, z) => { for (const t of trees) { const a = (x - t[0]) / t[3], b = (y - t[1]) / t[4], c = (z - t[2]) / t[5]; if (a * a + b * b + c * c < .92) return true; } return false; };
    const splash = root.Splash.build(sc, { lite, SUN, WATER, hit: hitU }), hid = [];
    const A = V(), B = V(), o = new T.Object3D(), deep = new T.Color(.010, .070, .068); let sunk = false;
    return {
      scene: sc, sun, env, SUN, gfx: G, treesEye(p) { if (gt) gt.eye(p); }, patch, photos: () => photos(lite, PH), treesNear, get hi() { return hi; }, surf, canopy, dent: c => prop.dent(c), WATER,
      under(v) { if (v === sunk) return; sunk = v; dome.visible = !v; sc.background = v ? deep : null; splash.under(v); }, deep, splash, get sunk() { return sunk; },
      // 水の中を描く間だけ、水の上の物を隠す(自分の体とカツラは残す)
      dive(...keep) { for (const o of sc.children) if (o.visible && !o.isLight && o !== splash.sea && !keep.includes(o)) { o.visible = false; hid.push(o); } }, rise() { for (const o of hid) o.visible = true; hid.length = 0; },
      // 細かい地面(PC)が用意できていればそれを、なければ軽い草を使う
      place(x, z, y) { if (hi) { if (hi.place(x, z)) prop.away(x, z, 17); } else if (y < 26) patch(x, z); }, work(ms) { if (hi && ms) hi.work(ms); },
      patchShow(v, hide) { patchG.visible = v && !hi; if (hi) hi.show(v, hide); }, crush(x, z, hide) { if (hi && hi.on) hi.crush(x, z, hide); },
      bodyShadow(ren, body, group, c, on = true) { // c: 体の中心の位置
        const k = on ? Math.max(0, Math.min(1, (16.5 - c.y) / 8)) : 0; shQ.visible = k > 0; if (!k) return; man.material.opacity *= 1 - k;
        group.updateWorldMatrix(true, false); body.silSync(group.matrixWorld); shC.position.copy(c).addScaledVector(SUN, 6); shC.up.set(0, 0, -1); shC.lookAt(c); shC.updateMatrixWorld(); sR.setFromMatrixColumn(shC.matrixWorld, 0); sU.setFromMatrixColumn(shC.matrixWorld, 1);
        ren.getClearColor(clr); const al = ren.getClearAlpha(), ac = ren.autoClear, au = ren.shadowMap.autoUpdate; ren.shadowMap.autoUpdate = false; ren.setClearColor(0, 1); ren.setRenderTarget(shT); ren.clear(); ren.autoClear = false; ren.render(body.sil, shC); ren.setRenderTarget(null); ren.setClearColor(clr, al); ren.autoClear = ac; ren.shadowMap.autoUpdate = au;
        for (let i = 0; i < 4; i++) { A.copy(c).addScaledVector(sR, i % 2 ? HB : -HB).addScaledVector(sU, i > 1 ? HB : -HB); const y = .10, q = (A.y - y) / SUN.y; shP.set([A.x - SUN.x * q, y, A.z - SUN.z * q], i * 3); } shG.attributes.position.needsUpdate = true;
        shM.uniforms.a.value = .74 * k; shM.uniforms.r.value = Math.max(.006, .0046 * Math.max(0, c.y - .4) / SUN.y / (2 * HB));
      },
      calmDown(hide) { shQ.visible = false; prop.mend(); this.under(false); splash.clear(); if (hi && hi.reset(hide)) prop.away(0, 0, -1); },
      update(t, dt, at, manPos, H = 100) { // at(side, y, out): はしごの側面の世界座標
        grain.time.value = t;
        for (let k = 0; k < 2; k++) for (let i = 0; i < SN; i++) {
          const y = H * i / (SN - 1); at(k ? 1 : -1, y, A); pj(A, B); const pen = .0046 * A.y / SUN.y, w = .03 + pen * .5, al = Math.min(.62, .62 * .063 / (w * 1.4) * 1.9) /* 見やすさのため濃さを1.9倍 */;
          for (let j = 0; j < 4; j++) { const q = ((k * SN + i) * 4 + j), s = [-1.5, -.5, .5, 1.5][j] * w; sp[q * 3] = B.x + s * .78; sp[q * 3 + 1] = B.y; sp[q * 3 + 2] = B.z + s * .63; sa[q * 4] = .03; sa[q * 4 + 1] = .05; sa[q * 4 + 2] = .08; sa[q * 4 + 3] = j === 1 || j === 2 ? al : 0; }
        }
        sg.attributes.position.needsUpdate = sg.attributes.color.needsUpdate = true;
        pj(manPos, man.position); { const w = .0046 * Math.max(0, manPos.y) / SUN.y; man.scale.set(.75 + w * 1.9, 1, 1.9 + w * 3.6); man.material.opacity = Math.min(1, .72 + .5 * Math.exp(-manPos.y / 9)); man.position.y = Math.max(.06, manPos.pad || 0); }
        cars.forEach((c, i) => { c.s = (c.s + c.v * dt + 2400) % 2400; const lane = c.v > 0 ? 1.7 : -1.7, x = c.s - 1200; if (c.k === 0) { o.position.set(bx + lane, 7.88, z0 - (c.s / 2400) * (z0 - z1)); o.rotation.y = c.v > 0 ? Math.PI : 0; } else if (c.k === 1) { o.position.set(x, 5.08, lz(x) + lane * .8); o.rotation.y = Math.sign(c.v) * Math.PI / 2; } else { o.position.set(x, 5.08, LEVEE + lane * .8); o.rotation.y = Math.sign(c.v) * Math.PI / 2; } o.scale.set(1, 1, 1); o.updateMatrix(); carM.setMatrixAt(i, o.matrix); }); carM.instanceMatrix.needsUpdate = true;
        for (const m of birds) { const u = m.userData, a = u.a + t * u.w; m.position.set(Math.cos(a) * u.r, u.y * H + Math.sin(t * .4 + u.p) * 3, -40 + Math.sin(a) * u.r); m.rotation.y = -a + Math.PI; const f = Math.sin(t * 9 + u.p) * .35 * (Math.sin(t * .5 + u.p) > -.2 ? 1 : .1), p = m.geometry.attributes.position; p.setY(2, f); p.setY(4, f); p.needsUpdate = true; }
      },
    };
  }
  Object.assign(root, { World: { build, grain, SUN } });
})(globalThis);

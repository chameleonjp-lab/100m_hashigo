// 水に落ちたとき: しぶきの冠、飛び散る水、水柱、水の中の景色、浮き上がる泡。
// 位置はどれも「落ちてからの秒数」だけで決まる式にして、GPUで計算する。lite(スマートフォン)は数を減らし、重い計算を省く。
(root => {
  const T = THREE, rr = (a, b) => a + (b - a) * Math.random();
  const NZ = `float h1(float x){return fract(sin(x*127.1)*43758.5453);}float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
  // 水の中を満たす光の色。d: 見る向き, dp: 深さ。uS は水面で曲がった後の太陽の向き
  const VOL = `uniform vec3 uS;vec3 vol(vec3 d,float dp){float up=d.y*.5+.5,s=max(0.,dot(d,uS));return (mix(vec3(.004,.021,.019),vec3(.070,.200,.155),pow(up,2.4))+vec3(.13,.21,.13)*pow(s,5.)*.7+vec3(.40,.50,.32)*pow(s,42.)*.5)*exp(-dp*.24);}
    float caus(vec2 p,float t){vec2 w=vec2(n2(p*.9+t*.31),n2(p*.9-t*.27+7.))*1.5;float a=n2(p*2.3+w+vec2(t*.6,0.)),b=n2(p*2.9-w-vec2(0.,t*.7)+4.);return pow(1.-min(1.,abs(a-b)*2.1),4.);}
    const vec3 SIG=vec3(.62,.30,.37);`; // SIG: 1m進むごとに、赤・緑・青の光がどれだけ失われるか(にごった川)
  const K = 1.1; // 水の抵抗。沈んだ深さは log(1+K*v*t)/K になる
  function build(sc, { lite, SUN, WATER, hit }) { // hit: 水面の絵と共有する (x, z, 落ちてからの秒, 勢い)
    const sx = SUN.x / 1.33, sz = SUN.z / 1.33, S = new T.Vector3(sx, Math.sqrt(1 - sx * sx - sz * sz), sz);
    const U = { uH: hit, uT: { value: 0 }, uS: { value: S }, uW: { value: WATER }, uV: { value: 34 }, uC: { value: new T.Vector3() }, uPx: { value: 900 } };
    const air = new T.Group(), sea = new T.Group(); air.visible = sea.visible = false; sc.add(air, sea);
    const quad = n => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n; return g; };
    const inst = (g, name, k, n, f) => { const a = new Float32Array(n * k); for (let i = 0; i < n; i++) a.set(f(i), i * k); g.setAttribute(name, new T.InstancedBufferAttribute(a, k)); };
    const mat = (vertexShader, fragmentShader, o = {}) => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, ...(o.uniforms || {}) }, side: T.DoubleSide, forceSinglePass: true, vertexShader, fragmentShader, defines: { LITE: lite ? 1 : 0 } });
    const add = (g, m, geo, order) => { const q = new T.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = order; g.add(q); return q; };

    // ---- 水の上 ----
    // 飛び散る水の粒。速いほど長いすじに見える。粒が細かいほど、空気に早く止められる
    { const n = lite ? 900 : 5200, g = quad(n), V = [], B = [];
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, jet = i % 6 === 0; if (jet) { const s = rr(2, 9.5) * Math.sqrt(Math.random()); V.push([Math.cos(a) * rr(0, .7), s, Math.sin(a) * rr(0, .7), rr(0, .12)]); B.push([rr(.48, .74), rr(.004, .015), Math.random(), 0]); }
        else { const el = rr(.45, 1.40), s = (2 + 11 * Math.random() ** 1.5); V.push([Math.cos(a) * Math.cos(el) * s, Math.sin(el) * s, Math.sin(a) * Math.cos(el) * s, rr(.25, .75)]); B.push([rr(0, .16) + (Math.random() < .25 ? rr(0, .2) : 0), .0028 + .013 * Math.random() ** 2.8, Math.random(), 0]); } }
      inst(g, 'v', 4, n, i => V[i]); inst(g, 'b', 4, n, i => B[i]);
      add(air, mat(`attribute vec4 v,b;varying vec2 k;varying float a;uniform vec4 uH;uniform float uW;void main(){float t=uH.z-b.x;k=position.xy;a=0.;gl_Position=vec4(2.,2.,2.,1.);if(t<=0.||uH.z<0.)return;
        float q=.0035/b.y+.05,e=exp(-q*t);vec3 v0=v.xyz*uH.w,g=vec3(0.,9.81/q,0.);vec3 p=vec3(uH.x,uW,uH.y)+vec3(normalize(v.xz+1e-4)*v.w,0.).xzy+(v0+g)*(1.-e)/q-g*t,V=(v0+g)*e-g;if(p.y<uW)return;
        vec4 m=viewMatrix*vec4(p,1.);vec3 u=mat3(viewMatrix)*V;float s=length(u.xy);vec2 d=s>.01?u.xy/s:vec2(0.,1.);float w=max(b.y*(.8+b.z*.5),-m.z*.0013),l=w+min(s*.010,w*5.);a=min(1.,b.y/w*1.3)*smoothstep(.12,.5,-m.z);m.xy+=d*position.y*l+vec2(-d.y,d.x)*position.x*w;gl_Position=projectionMatrix*m;}`,
        `varying vec2 k;varying float a;void main(){float r=length(k);if(r>1.)discard;float h=smoothstep(.75,0.,length(k-vec2(-.25,.3)));gl_FragColor=vec4(mix(vec3(.42,.52,.53),vec3(1.05,1.10,1.10),h*.8+.2*(1.-r)),a*(1.-smoothstep(.55,1.,r))*.92);}`), g, 9); }
    // 細かいしぶきの霧。粒が集まったざらつきを残して、煙に見えないようにする
    { const n = lite ? 16 : 54, g = quad(n), V = [], B = []; for (let i = 0; i < n; i++) { const a = i * 2.39996, s = rr(.8, 3.6); V.push([Math.cos(a) * s, rr(1.6, 6.8) * (1.15 - s * .16), Math.sin(a) * s, rr(0, .12) + (i % 5 === 0 ? .5 : 0)]); B.push([rr(.16, .34), Math.random(), rr(.7, 1.3), 0]); } inst(g, 'v', 4, n, i => V[i]); inst(g, 'b', 4, n, i => B[i]);
      add(air, mat(`attribute vec4 v,b;varying vec2 k;varying vec3 q;uniform vec4 uH;uniform float uW;void main(){float t=uH.z-v.w;k=position.xy;q=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);if(t<=0.||uH.z<0.||t>2.5)return;float e=(1.-exp(-2.2*t))/2.2;vec3 p=vec3(uH.x,uW+.1,uH.y)+v.xyz*uH.w*e-vec3(0.,2.1*t*t*.5,0.);float s=b.x+.85*b.z*(1.-exp(-t*2.2)),h=p.y+s*.5-uW;if(h<0.)return;
        vec4 m=viewMatrix*vec4(p,1.);q=vec3(smoothstep(0.,.05,t)*exp(-t*2.3)*smoothstep(0.,.3,h)*smoothstep(.3,1.2,-m.z),b.y,s);m.xy+=position.xy*s;gl_Position=projectionMatrix*m;}`,
        `varying vec2 k;varying vec3 q;${NZ}void main(){float r=length(k);if(r>1.||q.x<.01)discard;vec2 p=k*q.z*4.+q.y*50.;float f=n2(p)*.5+n2(p*2.9)*.3+n2(p*7.3)*.2,g=n2(p*19.+k*3.);float a=(1.-smoothstep(.15,1.,r+(f-.5)*.9))*q.x*(.30+.70*smoothstep(.38,.72,g))*smoothstep(.2,.6,f);gl_FragColor=vec4(vec3(.80,.87,.88)*(.72+.35*k.y*.5+.2*f),a*.78);}`), g, 10); }
    // しぶきの冠(J=0)と、その後に真ん中から立つ水柱(J=1)。どちらも「いつ水面を離れた水か」で高さが決まる
    const sheet = (J, na, ns) => { const g = new T.BufferGeometry(), p = [], ix = []; for (let j = 0; j <= ns; j++) for (let i = 0; i <= na; i++) p.push(i / na, j / ns, 0); for (let j = 0; j < ns; j++) for (let i = 0; i < na; i++) { const a = j * (na + 1) + i, b = a + na + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
      add(air, mat(`uniform vec4 uH;uniform float uW,J;varying vec3 P;varying vec2 k;varying float age,up;${NZ}
        void main(){k=position.xy;float A=k.x*6.28318,s=k.y,t=uH.z-J*.52;age=9.;P=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);if(t<=0.||t>2.6)return;vec2 c=vec2(cos(A),sin(A));float n=n2(c*2.1+5.),n3=n2(c*9.+2.),T0=min(t,J>.5?.55:.42)*(1.-s),e=t-T0;
          float vy,vr,r0;if(J<.5){float nf=n2(c*5.3+11.);vy=(3.4+3.6*n+3.4*n3*n3*s+1.6*nf)*exp(-T0*3.0);vr=(2.6+2.2*nf+1.2*n3)*exp(-T0*1.3);r0=.40+.16*n3+1.5*(1.-exp(-T0*2.8));}else{vy=(7.4+.8*n+.5*n3)*exp(-T0*4.4);vr=.16+.26*n3;r0=(.40*(1.-s)*(1.-s)+.085+.05*n3)*(1.+.42*sin(s*17.+n*4.+t*5.)*s);}
          vy*=uH.w;float y=vy*e-4.905*e*e;vec2 q=c*(r0+vr*e*(J<.5?1.:.6));if(J>.5)q+=vec2(sin(s*3.+t),cos(s*2.3+t*.7))*.10*s;up=vy-9.81*e;age=e;P=vec3(uH.x+q.x,uW+max(y,-.06),uH.y+q.y);gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);}`,
        `uniform float J;uniform vec3 uS;varying vec3 P;varying vec2 k;varying float age,up;${NZ}
        void main(){if(age>8.)discard;vec2 c=vec2(cos(k.x*6.28318),sin(k.x*6.28318));vec3 N=normalize(cross(dFdx(P),dFdy(P))),V=normalize(cameraPosition-P);
          vec2 kq=J>.5?vec2(k.x*7.,k.y*15.):vec2(k.x*46.,k.y*5.);float a=n2(kq-vec2(0.,age*1.4))*.55+n2(kq*2.6+vec2(3.,age*2.))*.30+n2(kq*7.1)*.13+n2(c*13.+k.y*3.)*.12;
          float th=mix(-.05,.98,smoothstep(.02,J>.5?1.05:.80,age))+k.y*k.y*(J>.5?.24:.22),m=smoothstep(th,th+.14,a);if(m<.02)discard; // 薄い水の膜は、広がるほど破れて粒になる
          N=normalize(N+vec3(a-.55,n2(vec2(k.x*70.,k.y*9.))-.5,n2(vec2(k.x*60.+9.,k.y*11.))-.5)*1.3);if(dot(N,V)<0.)N=-N;float F=.04+.96*pow(1.-max(0.,dot(N,V)),4.);vec3 R=reflect(-V,N);
          float sun=pow(max(0.,dot(R,uS)),60.)*6.,back=pow(max(0.,dot(-V,uS)),3.),w=clamp(.10+age*1.15+(a-.45)*1.5+k.y*.25,0.,1.);
          vec3 col=mix(vec3(.09,.19,.18),vec3(.84,.91,.92)*(.50+.34*max(0.,N.y)+.34*max(0.,dot(N,uS))),w)+back*vec3(.35,.42,.38);col=mix(col,mix(vec3(.45,.52,.52),vec3(.50,.68,.92),clamp(R.y,0.,1.)),F*.8)+sun;
          gl_FragColor=vec4(col,m*mix(.42,.93,w)*(1.-smoothstep(J>.5?1.0:.62,J>.5?1.7:1.05,age)));}`, { uniforms: { J: { value: J } } }), g, 8); };
    sheet(0, lite ? 90 : 220, lite ? 12 : 26); sheet(1, lite ? 16 : 34, lite ? 20 : 46);

    // ---- 水の中 ----
    // 見渡すかぎりの水。上には水面が見え、そのまわりは水の中の景色を映す。下は川底
    add(sea, Object.assign(mat(`varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*20.,1.);gl_Position=p.xyww;}`,
      `varying vec3 d;uniform vec4 uH;uniform float uT,uW;${NZ}${VOL}
      vec2 slope(vec2 p,float t){float e=.10;vec2 w=vec2(t*.5,-t*.35);float a=n2(p*1.1+w),ax=n2(p*1.1+w+vec2(e,0.)),ay=n2(p*1.1+w+vec2(0.,e));vec2 q=vec2(ax-a,ay-a)*1.5;w=vec2(-t*.9,t*.6);a=n2(p*3.7+w);q+=vec2(n2(p*3.7+w+vec2(e,0.))-a,n2(p*3.7+w+vec2(0.,e))-a)*.95;
        #if LITE==0
        w=vec2(t*1.6,t*1.2);a=n2(p*11.+w);q+=vec2(n2(p*11.+w+vec2(e,0.))-a,n2(p*11.+w+vec2(0.,e))-a)*.42;
        #endif
        return q;}
      vec3 sky(vec3 r){vec3 c=mix(vec3(.80,.90,.95),vec3(.24,.46,.86),pow(max(r.y,0.),.6));c=mix(c,vec3(1.05),smoothstep(.45,.75,n2(r.xz/(r.y+.3)*1.6+3.))*.7);vec3 s=normalize(vec3(uS.x*1.33,sqrt(max(0.,1.-1.7689*dot(uS.xz,uS.xz))),uS.z*1.33));float q=max(0.,dot(r,s));return c+vec3(1.,.93,.78)*(pow(q,24.)*1.6+pow(q,500.)*26.);}
      void main(){vec3 D=normalize(d),O=cameraPosition;float dp=max(0.,uW-O.y),t=uH.z;vec3 col=vol(D,dp);
        if(D.y>.02){float L=dp/D.y;vec2 q=O.xz+D.xz*L,h=q-uH.xy;float r=length(h),near=exp(-r*.35);
          vec2 g=slope(q,uT)*(1.+1.6*near*exp(-t*.5));{float ph=9.81*t*t/(4.*max(r,.25));g+=h/max(r,.1)*sin(ph)*.35*smoothstep(26.,7.,ph/max(r,.25))*exp(-r*.16)*step(.15,t);} // 落ちた所から広がる波
          vec3 N=normalize(vec3(g.x,-1.,g.y));vec3 R=refract(D,N,1.33);vec3 s;float F=1.;if(dot(R,R)>0.){float ci=abs(dot(D,N));F=.02+.98*pow(1.-clamp((ci-.66)/.34,0.,1.),5.);s=sky(R);}else s=vec3(0.);
          s=mix(s,vol(reflect(D,N),dp)*1.15,F);
          float Rf=uH.w*(1.1+2.4*(1.-exp(-t*1.4))),fn=n2(q*2.4+uT*.12)*.55+n2(q*6.3-uT*.2)*.30+n2(q*15.)*.15,fm=smoothstep(Rf,Rf*.3,r+(fn-.5)*Rf)*smoothstep(.30+.22*(1.-exp(-t*.45)),.62,fn+.12)*exp(-t*.10);
          s=mix(s,vec3(.34,.46,.42)*(.55+.9*fn),fm*.93); // 水面をおおう泡
          float ho=.62*sqrt(max(0.,1.-t/.50));s=mix(s,vec3(1.5,1.65,1.7),smoothstep(ho+.02,ho-.10,r)*step(.001,ho)); // 体が通った後の、空気の穴。すぐにふさがる
          vec3 e=exp(-SIG*L*.80);col=s*e*.86+col*(1.-e);}
        else{float L=(O.y-uW+4.7)/max(.02,-D.y);vec2 q=O.xz+D.xz*L;float b=n2(q*3.1)*.5+n2(q*9.)*.3+n2(q*23.)*.2;vec3 e=exp(-SIG*(L+dp*.4));col=mix(col,vec3(.20,.19,.12)*(.3+b)*(1.+caus(q,uT)*1.2),e*.9);}
        vec3 X=normalize(cross(uS,vec3(.3,.1,1.))),Y=cross(uS,X);float an=atan(dot(D,X),dot(D,Y));float ry=n2(vec2(an*5.,uT*.30))*n2(vec2(an*13.+4.,-uT*.42));col+=vec3(.30,.40,.27)*smoothstep(.20,.62,ry)*pow(max(0.,dot(D,uS)),2.2)*exp(-dp*.22)*(LITE==1?.55:.80);
      #if LITE==0 // 光のすじ: 視線に沿って進みながら、水面の波で集まった光を足していく
        float j=h2(gl_FragCoord.xy+fract(uT)*61.),sh=0.;for(int i=0;i<14;i++){float z=(float(i)+j)*.42;vec3 p=O+D*z;float y=uW-p.y;if(y<0.)break;vec2 b0=p.xz+uS.xz/uS.y*y;sh+=pow(n2(b0*1.25+vec2(uT*.21,-uT*.16))*.6+n2(b0*3.1-uT*.3)*.4,5.)*exp(-(z+y)*.28);}
        col+=vec3(.40,.58,.42)*sh*.50*(.10+2.0*pow(max(0.,dot(D,uS)*.5+.5),5.));
      #endif
        col=max(vec3(0.),mix(vec3(dot(col,vec3(.3,.6,.1))),col,1.18));gl_FragColor=vec4(col,1.);}`), { transparent: false, depthTest: false, side: T.BackSide }), new T.SphereGeometry(1, 24, 16), -100);
    // 泡。体の後ろに引きこまれた空気が、ちぎれて昇っていく。大きい泡ほど平たくつぶれ、ふらふら揺れる
    const trail = `float dep(float t){return log(1.+${K.toFixed(2)}*uV*t)/${K.toFixed(2)};}`;
    const swarm = (n, puff) => { const g = quad(n), A = [], B = [];
      for (let i = 0; i < n; i++) { const mouth = !puff && i % 9 === 0 && i < (lite ? 300 : 620), a = Math.random() * 6.283, q = Math.sqrt(Math.random()), late = Math.random() < .3; A.push([Math.cos(a) * q, rr(-.5, .5), Math.sin(a) * q, mouth ? 2.0 + Math.floor(Math.random() * 3) * .85 + rr(0, .4) : late ? rr(.3, 1.5) : .55 * Math.random() ** 1.6]);
        B.push([puff ? rr(.16, .42) : mouth ? .0014 + .012 * Math.random() ** 2.2 : .0011 + .017 * Math.random() ** 4.6, Math.random(), mouth ? 1 : 0, rr(.7, 1.3)]); }
      inst(g, 'a', 4, n, i => A[i]); inst(g, 'b', 4, n, i => B[i]);
      add(sea, mat(`attribute vec4 a,b;varying vec2 k;varying vec4 q;varying vec3 w;varying float px;uniform vec4 uH;uniform float uW,uV,uT,uPx;uniform vec3 uC;${NZ}${trail}
        void main(){float t=uH.z-a.w;k=position.xy;q=vec4(0.);gl_Position=vec4(2.,2.,2.,1.);if(t<=0.||uH.z<0.)return;float s=b.x,sp;vec3 p;
          ${puff ? `sp=.34+.4*b.y;s*=1.+1.7*(1.-exp(-t*1.7));p=vec3(uH.x,uW-dep(a.w)-.25*(1.-exp(-t*5.)),uH.y)+a.xyz*(.24+.55*(1.-exp(-t*1.8)));p.y+=sp*(t-(1.-exp(-t*2.))*.5);float al=smoothstep(0.,.06,t)*exp(-t*(.72+b.y*.6));`
        : `sp=(s<.003?.11+s*30.:.21+min(s,.02)*6.)*b.w+.55*exp(-t*.8)*(1.-b.z);p=b.z>.5?uC+a.xyz*.045:vec3(uH.x,uW-dep(a.w)-.45*(1.-exp(-t*6.)),uH.y)+a.xyz*vec3(.22,.6,.22);p.xz+=a.xz*.60*(1.-exp(-t*1.6))*(1.-b.z*.8);p.y+=sp*(t-(1.-exp(-t*3.))/3.);float wb=min(1.,s*90.);p.xz+=vec2(sin(t*(5.+4.*b.y)+b.y*40.),cos(t*(4.4+3.*b.y)+b.y*23.))*.035*wb;float al=1.;`}
          float top=uW-p.y;if(top<0.)return;al*=smoothstep(0.,.05,top);vec4 m=viewMatrix*vec4(p,1.);float z=-m.z;if(z<.05)return;al*=smoothstep(${puff ? '.10,.70' : '.07,.22'},z)*exp(-z*.34);px=s/z*uPx;if(px<1.1){al*=px/1.1;s=1.1*z/uPx;}
          vec2 o=position.xy*s;${puff ? 'float r=b.y*6.28+uT*.12;o=mat2(cos(r),sin(r),-sin(r),cos(r))*o;' : 'float f=smoothstep(.004,.016,s);o*=vec2(1.+.28*f+.12*f*sin(t*13.+b.y*30.),1.-.34*f+.10*f*sin(t*11.+b.y*50.));'}
          m.xy+=o;q=vec4(al,b.y,uW-p.y,t);w=normalize(transpose(mat3(viewMatrix))*vec3(m.xy,m.z));gl_Position=projectionMatrix*m;}`,
        puff ? `varying vec2 k;varying vec4 q;varying vec3 w;uniform float uT;${NZ}${VOL}void main(){float r=length(k);if(r>1.||q.x<.004)discard;vec2 p=k*1.9+q.y*37.;p+=vec2(n2(p*1.3+uT*.5),n2(p*1.3-uT*.4+9.))*1.1;float f=n2(p*1.4)*.5+n2(p*3.3)*.28+n2(p*7.7)*.15+n2(p*17.)*.07;float a=(1.-smoothstep(.25,1.,r+(f-.5)*1.0))*smoothstep(.16,.62,f+.14)*q.x;
          vec3 c=vec3(.66,.84,.78)*(.40+.95*f+.22*k.y)*exp(-SIG*q.z*.55)+vol(w,q.z)*.4;gl_FragColor=vec4(c,min(.95,a*1.7));}`
        : `varying vec2 k;varying vec4 q;varying vec3 w;varying float px;${NZ}${VOL}void main(){float r=length(k);if(r>1.||q.x<.004)discard;vec3 L=exp(-SIG*q.z*.5);
          if(px<2.6){gl_FragColor=vec4(vec3(.62,.80,.74)*L,q.x*.62*(1.-smoothstep(.4,1.,r)));return;}
          float nz=sqrt(max(0.,1.-r*r));vec3 n=vec3(k,nz);float up=k.y; // 泡のふちは鏡のように明るい水面を映し、真ん中は向こうが透ける
          float rim=smoothstep(.62,.93,r)*(1.-smoothstep(.95,1.,r)),hi=smoothstep(.20,.04,length(k-vec2(-.30,.44)))+.45*smoothstep(.13,.03,length(k-vec2(.26,-.50))),edge=1.-smoothstep(.93,1.,r);
          vec3 c=mix(vec3(.05,.13,.11),vec3(.80,1.0,.93),smoothstep(-.5,.95,up+.25*n2(k*3.+q.y*20.)))*L*1.15+hi*vec3(1.7,1.9,1.8)*L;gl_FragColor=vec4(c,q.x*edge*clamp(.10+rim*.88+hi,0.,1.));}`), g, puff ? 5 : 6); };
    swarm(lite ? 15 : 74, true); swarm(lite ? 460 : 3000, false);
    // 水に浮いた細かいごみ。目のまわりの箱の中を、くり返し使う
    { const n = lite ? 90 : 420, g = quad(n); inst(g, 'a', 4, n, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
      add(sea, mat(`attribute vec4 a;varying vec2 k;varying float o;uniform float uT,uPx,uW;void main(){k=position.xy;vec3 B=vec3(3.6),p=a.xyz*B+vec3(uT*.09,-uT*.02+sin(uT*.7+a.w*9.)*.03,uT*.05);p=cameraPosition+mod(p-cameraPosition,B)-B*.5;vec4 m=viewMatrix*vec4(p,1.);float z=-m.z,s=.0006+.0022*a.w*a.w*a.w;o=smoothstep(.12,.45,z)*exp(-z*.8)*step(p.y,uW);float q=max(s,1.*z/uPx);o*=min(1.,s/q*1.6);m.xy+=position.xy*q;gl_Position=projectionMatrix*m;}`,
        `varying vec2 k;varying float o;void main(){gl_FragColor=vec4(vec3(.34,.42,.30),o*.75*(1.-smoothstep(.3,1.,length(k))));}`), g, 4); }
    return {
      GLSL: NZ + VOL, S, K, air, sea, U, warm: [air, sea],
      depth: (v, t) => Math.log(1 + K * v * t) / K,
      hit(x, z, v, px) { hit.value.set(x, z, 0, Math.min(1.15, v / 34)); U.uV.value = v; U.uPx.value = px; },
      step(dt, time, px, face) { if (hit.value.z < 0) return; hit.value.z += dt; U.uT.value = time; U.uPx.value = px; if (face) U.uC.value.copy(face); air.visible = hit.value.z < 3.4; },
      under(v) { sea.visible = v; }, clear() { hit.value.z = -1; air.visible = sea.visible = false; },
    };
  }
  root.Splash = { build };
})(globalThis);

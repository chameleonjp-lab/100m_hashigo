// WebXRの入出力だけを模擬し、実際のThree.js・WebGL・物理・記録処理を通す。
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:3100/';

function mockXR() {
  localStorage.setItem('ladder50.quality', '"low"');
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = fn => {
    if (fn.name !== 'frame') return raf(fn);
    window.flatFrame = () => fn(performance.now());
  };
  const xr = new EventTarget();
  Object.defineProperty(navigator, 'xr', {value: xr});
  xr.isSessionSupported = async type => type === 'immersive-vr';
  window.pad = {axes:[0,0,0,0], buttons:Array.from({length:6}, () => ({pressed:false}))};
  window.device = {gamepad:pad};
  window.requests = 0;
  xr.requestSession = async type => {
    requests++;
    if (type !== 'immersive-vr' || window.rejectVR) throw new DOMException('denied', 'NotAllowedError');
    const s = window.session = new EventTarget();
    s.visibilityState = 'visible';
    s.renderState = window.layers ? {layers:[]} : {};
    s.inputSources = [device];
    s.updateRenderState = values => Object.assign(s.renderState, values);
    s.requestReferenceSpace = async type => {
      if (type !== 'local' || window.badSpace) throw Error('No reference space');
      return new EventTarget();
    };
    s.requestAnimationFrame = fn => { s.frame = fn; return 1; };
    s.cancelAnimationFrame = () => {};
    s.end = async () => s.dispatchEvent(new Event('end'));
    return s;
  };
  WebGL2RenderingContext.prototype.makeXRCompatible = async () => {};
  window.XRWebGLLayer = class {
    constructor(s, gl) {
      this.framebufferWidth = 640;
      this.framebufferHeight = 320;
      this.framebuffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
      for (const [fmt, target] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
        gl.bindRenderbuffer(gl.RENDERBUFFER, gl.createRenderbuffer());
        gl.renderbufferStorage(gl.RENDERBUFFER, fmt, 640, 320);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, target, gl.RENDERBUFFER, gl.getParameter(gl.RENDERBUFFER_BINDING));
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    getViewport(view) { return {x:view.eye === 'left' ? 0 : 320, y:0, width:320, height:320}; }
  };
  // 新しいブラウザで使われる投影レイヤーにも、両眼分の実テクスチャを渡す。
  window.XRWebGLBinding = class {
    constructor(s, gl) { this.gl = gl; }
    createProjectionLayer({colorFormat, depthFormat}) {
      const gl = this.gl;
      const make = format => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texStorage2D(gl.TEXTURE_2D, 1, format, 640, 320);
        gl.bindTexture(gl.TEXTURE_2D, null);
        return tex;
      };
      this.colorTexture = make(colorFormat);
      this.depthStencilTexture = make(depthFormat);
      return {textureWidth:640, textureHeight:320, ignoreDepthValues:false};
    }
    getViewSubImage(layer, view) {
      return {viewport:{x:view.eye==='left'?0:320,y:0,width:320,height:320},
        colorTexture:this.colorTexture, depthStencilTexture:this.depthStencilTexture};
    }
  };
  let now = 0;
  window.head = window.yaw = 0;
  window.tick = (ms = 14) => {
    const T = THREE, cam = new T.PerspectiveCamera(90, 1, .045, 40000);
    const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0), yaw);
    const pose = {transform:{position:new T.Vector3(head, 1.35, 0),orientation:q}};
    pose.views = ['left','right'].map((eye,i) => ({
      eye, transform:{matrix:new T.Matrix4().compose(pose.transform.position,q,new T.Vector3(1,1,1)).multiply(new T.Matrix4().makeTranslation(i ? .032 : -.032,0,0)).elements},
      projectionMatrix: cam.projectionMatrix.elements
    }));
    session.frame(now += ms, {getViewerPose:() => window.trackingLost ? null : pose});
    return __game.state;
  };
  window.trigger = () => session.dispatchEvent(Object.assign(new Event('select'), {inputSource:device}));
}

test('WebXR 両眼描画、コントローラー、落下3種類と終了後の復帰', async t => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH});
  t.after(() => browser.close());
  const page = await browser.newPage({ locale:'ja', viewport:{width:540, height:360} });
  page.setDefaultTimeout(210000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log(msg.text().slice(0,160));
  });
  await page.addInitScript(mockXR);
  await page.goto(base);
  await page.waitForFunction(() => window.__game);
  for (let i=0; i<6 && await page.isDisabled('#start'); i++) await page.evaluate(() => flatFrame());
  console.log('home');
  await page.click('#vrPlay');
  assert.ok(await page.isChecked('[value=full]'));
  await page.evaluate(() => { window.rejectVR = true; });
  await page.click('#vrEnter');
  await page.waitForFunction(() => document.getElementById('vrStatus').textContent);
  assert.ok(await page.isVisible('#vrSettings'));
  await page.evaluate(() => { window.rejectVR = false; window.badSpace = true; });
  await page.click('#vrEnter');
  await page.waitForFunction(() => document.getElementById('vrStatus').textContent && !document.getElementById('vrEnter').disabled);
  await page.evaluate(() => { window.badSpace = false; });
  await page.click('#vrEnter');
  await page.waitForFunction(() => __game.ren.xr.isPresenting);
  assert.equal(await page.evaluate(() => tick()), 'title');
  assert.equal(await page.evaluate(() => requests), 3);
  const run = async fn => {
    const value = await page.evaluate(fn);
    assert.deepEqual(errors, []);
    return value;
  };
  assert.equal(await run(() => { trigger(); return tick(); }), 'play');
  assert.equal(await run(() => JSON.parse(localStorage.getItem('ladder50.vrFall'))), 'full');
  console.log('started');
  const stereo = await run(() => {
    const ren = __game.ren, gl = ren.getContext();
    const pixels = new Uint8Array(640*320*4);
    gl.readPixels(0,0,640,320,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const [a,b] = ren.xr.getCamera().cameras;
    const samples = [new Set(),new Set()];
    for (let i=0;i<640*320;i++) samples[Number(i%640>=320)].add(pixels[i*4]);
    return [b.matrixWorld.elements[12]-a.matrixWorld.elements[12], ...samples.map(s=>s.size),gl.getError()];
  });
  console.log('stereo',stereo);
  assert.ok(Math.abs(stereo[0]-.064)<.0001 && stereo[1]>50 && stereo[2]>50 && stereo[3]===0);
  const control = await run(() => {
    pad.axes = [0,0,.6,-.5];
    head = .12;
    tick();
    const input = {...__game.sim.input};
    const time = __game.sim.t;
    session.inputSources = [];
    const state = tick();
    session.inputSources = [device];
    tick();
    return [state,time===__game.sim.t,input.x>0,input.z<0];
  });
  assert.deepEqual(control,['pause',true,true,true]);
  assert.equal(await run(() => { trigger(); return tick(); }), 'play');
  const tracking = await run(() => {
    trackingLost = true;
    tick();
    trigger(); // 追跡できない間は再開しない
    const stopped = __game.state;
    trackingLost = false;
    yaw = Math.PI / 2;
    tick();
    const matrix = __game.ren.xr.getCamera().cameras[0].matrixWorld.elements;
    const turned = Math.abs(matrix[8] - 1) < .001;
    yaw = 0;
    trigger();
    return [stopped,turned,tick()];
  });
  assert.deepEqual(tracking,['pause',true,'play']);
  assert.equal(await run(() => {
    session.visibilityState='visible-blurred';
    session.dispatchEvent(new Event('visibilitychange'));
    session.visibilityState='visible';
    return tick();
  }), 'pause');
  assert.equal(await run(() => {
    trigger();
    pad.axes.fill(0);
    __game.sim.startTopple('test',{x:1,z:0});
    __game.sim.release();
    for (let i=0; i<20; i++) __game.sim.advance(.1);
    return tick();
  }), 'play');
  assert.equal(await run(() => { trigger(); return tick(); }), 'over');
  console.log('full + trigger');
  for (const mode of ['soft','skip']) {
    assert.equal(await run(() => { trigger(); return tick(); }), 'title');
    assert.equal(await run(() => {
      pad.axes[2]=1;
      tick(); trigger(); tick(); tick();
      const x = __game.sim.input.x;
      pad.axes[2]=0;
      tick();
      return x;
    }), 0);
    assert.equal(await run(() => JSON.parse(localStorage.getItem('ladder50.vrFall'))),mode);
    const state = await run(() => { __game.sim.startTopple('test',{x:1,z:0}); return tick(); });
    if (mode === 'soft') {
      assert.equal(state, 'play');
      assert.equal(await run(() => { for (let i=0; i<11; i++) __game.sim.advance(.1); return tick(); }), 'over');
    } else assert.equal(state, 'over');
    console.log(mode);
  }
  await run(() => { pad.buttons[5].pressed=true; tick(); });
  await page.waitForFunction(() => !document.body.inert && document.getElementById('card').naturalWidth === 1200);
  assert.ok(await page.isVisible('#over'));
  await page.click('#back');
  await page.click('#vrPlay');
  assert.ok(await page.isChecked('[value=skip]'));
  await page.check('[value=full]');
  await page.evaluate(() => { window.layers = true; });
  await page.click('#vrEnter');
  const full = await run(() => {
    pad.buttons[5].pressed=false;
    tick(); trigger(); tick();
    const sim = __game.sim;
    sim.startTopple('test',{x:1,z:0});
    sim.release();
    for (let i=0;i<30;i++) sim.advance(.1);
    const mid = tick();
    for (let i=0;i<300 && sim.phase!=='down';i++) sim.advance(.1);
    const end = tick();
    return [mid, end, sim.phase, __game.ren.getContext().getError()];
  });
  assert.deepEqual(full,['play','over','down',0]);
  await run(() => { trigger(); tick(); trigger(); tick(); return session.end(); });
  await page.waitForFunction(() => !document.body.inert && !__game.ren.xr.isPresenting);
  assert.ok(await page.isVisible('#start'));
  await page.click('#start');
  assert.equal(await run(() => { flatFrame(); return __game.state; }), 'play');
  assert.deepEqual(errors, []);
});

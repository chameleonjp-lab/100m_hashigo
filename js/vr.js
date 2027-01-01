// WebXR。通常画面と同じ Three.js の描画先を、セッション中だけ両眼用に切り替える。
function setupVR(game, mem) {
  const $ = id => document.getElementById(id);
  const play = $('vrPlay'), dialog = $('vrSettings'), enter = $('vrEnter'), cancel = $('vrCancel');
  const options = [...dialog.querySelectorAll('input')];
  const defaultFall = options.find(o => o.defaultChecked);
  const xr = navigator.xr;
  let busy = false, probe = 0;
  async function detect() {
    const id = ++probe;
    play.hidden = true;
    let supported = false;
    try { supported = await xr.isSessionSupported('immersive-vr'); }
    catch { /* ブラウザのポリシーで利用できない場合も非表示。 */ }
    if (id !== probe) return;
    play.hidden = supported !== true;
    if (play.hidden && dialog.open && !busy) dialog.close();
  }
  if (isSecureContext && xr?.isSessionSupported && xr.requestSession) {
    detect();
    xr.addEventListener?.('devicechange', detect);
  }
  play.onclick = () => {
    if (busy || play.hidden || game.state !== 'title') return;
    const saved = mem.get('vrFall', defaultFall.value);
    const selected = options.find(o => o.value === saved) || defaultFall;
    selected.checked = true;
    $('vrStatus').textContent = '';
    dialog.showModal();
    selected.focus();
  };
  cancel.onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  function lock(value) {
    busy = value;
    for (const el of [...options, enter, cancel]) el.disabled = value;
  }
  enter.onclick = async () => {
    if (busy || !dialog.open || play.hidden || game.state !== 'title') return;
    const renderer = game.renderer, manager = renderer.xr;
    const shadows = renderer.shadowMap.enabled;
    const fall = (options.find(o => o.checked) || defaultFall).value;
    let session, view, failed = false, closed = false;
    function leave() {
      if (closed) return;
      closed = true;
      renderer.setAnimationLoop(null);
      manager.enabled = false;
      renderer.shadowMap.enabled = shadows;
      view?.dispose();
      document.body.inert = false;
      lock(false);
      game.restore();
      if (failed && game.state === 'title' && !play.hidden) {
        $('vrStatus').textContent = Home.t('vrError');
        if (!dialog.open) dialog.showModal();
      } else dialog.close();
      detect();
    }
    async function abort(error) {
      if (closed) return;
      console.warn(error);
      failed = true;
      try { await session?.end(); } catch { /* 終了済み */ }
      leave();
    }
    lock(true);
    $('vrStatus').textContent = '';
    try {
      // ボタンを押した瞬間のユーザー操作が必要。事前に非同期処理を挟まない。
      const request = xr.requestSession('immersive-vr');
      game.sound();
      session = await request;
      // ブラウザが発火する end では、リスナー間でマイクロタスクが動く場合がある。
      // Three.js が通常の描画先に戻してからリサイズ・共有用の描画を行う。
      session.addEventListener('end', () => setTimeout(leave, 0), { once: true });
      // Three r160 は初期化途中で終了すると未設定のフレームをキャンセルする。
      // 描画先の切り替え前に、座位の基準空間とGLの互換性を確認する。
      await session.requestReferenceSpace('local');
      if (closed) return;
      const gl = renderer.getContext();
      if (!gl.getContextAttributes()?.xrCompatible) await gl.makeXRCompatible();
      if (closed) return;
      manager.enabled = true;
      manager.setReferenceSpaceType('local');
      manager.setFramebufferScaleFactor(.78);
      manager.setFoveation(.55);
      renderer.shadowMap.enabled = false;
      renderer.setAnimationLoop((now, frame) => {
        if (closed || failed || !view || !frame) return;
        try { view.draw(now, frame); } catch (error) { abort(error); }
      });
      await manager.setSession(session);
      if (closed) return;
      dialog.close();
      document.body.inert = true;
      view = vrView(game, session, fall, mem);
    } catch (error) { abort(error); }
  };
  return { get busy() { return busy; } };
}

// 左右のうち強く倒したスティックを採用。xr-standard の axes[0,1] はタッチパッド。
function vrInput(sources) {
  let x = 0, z = 0, size = 0, exit = false, connected = false;
  for (const source of sources) {
    const pad = source.gamepad;
    if (!pad || pad.connected === false) continue;
    exit ||= !!pad.buttons[5]?.pressed; // Quest の B / Y
    const offset = pad.axes.length >= 4 ? 2 : 0;
    if (pad.axes.length < 2 || source.hand) continue;
    const a = pad.axes[offset], b = pad.axes[offset + 1], d = Math.hypot(a, b);
    if (!Number.isFinite(d)) continue;
    connected = true;
    if (d > Math.max(.13, size)) {
      size = d;
      const k = 2 * Math.min(1, (d - .13) / .87) / d;
      x = a * k;
      z = b * k;
    }
  }
  return { x, z, exit, connected };
}

function vrView(game, session, initial, mem) {
  const T = THREE, renderer = game.renderer, manager = renderer.xr;
  const origin = new T.Group(), camera = new T.PerspectiveCamera(75, 1, .045, 40000);
  origin.add(camera);
  const rotation = new T.Quaternion();
  const center = new T.Vector3(), offset = new T.Vector3(), direction = new T.Vector3();
  const sky = new T.Scene(), hud = vrPanel();
  sky.background = new T.Color(0x10283e);
  const modes = ['full', 'soft', 'skip'];
  let mode = initial, ready = true, latched = false, quitting = false;
  let then, centered = false, skip = false, tracked = false, waitForCenter = false;
  const visible = () => session.visibilityState === 'visible';
  const reset = () => { centered = false; pause(); };
  function pause() {
    then = undefined;
    if (game.state === 'play') game.pause(true);
  }
  const visibility = () => {
    if (!visible()) { tracked = false; pause(); }
  };
  const space = manager.getReferenceSpace();
  space.addEventListener('reset', reset);
  session.addEventListener('visibilitychange', visibility);
  session.addEventListener('select', select);
  function select(event) {
    if (quitting || !visible() || !centered || !tracked || event.inputSource?.hand) return;
    if (!vrInput(session.inputSources).connected) return;
    if (ready) {
      mem.set('vrFall', mode);
      ready = false;
      waitForCenter = latched;
      then = undefined;
      skip = false;
      game.start('custom');
    } else if (game.state === 'over') {
      game.home();
      ready = true;
      centered = false;
    } else if (game.state === 'pause') {
      then = undefined;
      game.pause(false);
    } else if (game.sim.phase === 'hold') pause();
    else skip = true;
  }

  function draw(now, frame) {
    if (quitting || !visible()) return;
    const pose = frame.getViewerPose(space);
    tracked = !!pose;
    if (!tracked) { pause(); return; }
    const pad = vrInput(session.inputSources);
    if (pad.exit) {
      quitting = true;
      session.end().catch(() => { quitting = false; });
      return;
    }
    if (!pad.connected) pause();
    if (ready) {
      if (!latched && Math.abs(pad.x) > 1.15) {
        mode = modes[(modes.indexOf(mode) + Math.sign(pad.x) + modes.length) % modes.length];
        latched = true;
      }
      if (Math.abs(pad.x) < .4) latched = false;
    } else if (waitForCenter) {
      // モード選択で倒したスティックで、開始直後に体が傾かないようにする。
      if (Math.abs(pad.x) < .4) waitForCenter = false;
      else pad.x = pad.z = 0;
    }

    // local の初期位置をアバターの目に合わせる。頭の回転、左右の視差、身を乗り出した量はそのまま残す。
    const { position, orientation } = pose.transform;
    rotation.copy(orientation);
    if (!centered) {
      center.copy(position);
      direction.set(0, 0, -1).applyQuaternion(rotation);
      origin.rotation.y = Math.atan2(direction.x, -direction.z);
      centered = true;
    }
    const dt = then === undefined ? 0 : Math.min(.1, Math.max(0, (now - then) / 1000));
    then = now;
    const active = !ready && game.state !== 'over';
    // 右耳の向き。風向きとはしごの位置を、頭を回した後の左右に変換する。
    direction.set(1, 0, 0).applyQuaternion(rotation).applyQuaternion(origin.quaternion);
    const eye = active ? game.step(now, dt, pad, mode, skip, direction) : null;
    skip = false;
    origin.position.copy(eye || sky.position).sub(offset.copy(center).applyQuaternion(origin.quaternion));
    origin.updateMatrixWorld(true);
    renderer.autoClear = false;
    renderer.clear();
    if (eye) {
      renderer.render(game.world.scene, camera);
      renderer.clearDepth();
      renderer.render(game.rig.scene, camera);
    } else renderer.render(sky, camera);

    const state = ready ? 'ready' : game.state;
    hud.draw(renderer, camera, state, pad.connected, game.sim, mode, now, eye);
  }
  return {
    draw,
    dispose() {
      session.removeEventListener('select', select);
      session.removeEventListener('visibilitychange', visibility);
      space.removeEventListener('reset', reset);
      hud.dispose();
    },
  };
}

// DOMはヘッドセット内に出ない。距離を持つ一枚の面に描き、両眼で同じ位置に見せる。
function vrPanel() {
  const tr = Home.t, T = THREE, scene = new T.Scene();
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const panel = new T.Mesh(new T.PlaneGeometry(2, 1), new T.MeshBasicMaterial({
    map, transparent: true, depthTest: false, toneMapped: false,
  }));
  const shade = new T.Mesh(new T.SphereGeometry(5, 16, 10), new T.MeshBasicMaterial({
    color: 0x05111d, transparent: true, side: T.BackSide, depthTest: false, toneMapped: false,
  }));
  shade.renderOrder = -1;
  scene.add(shade, panel);
  const gold = '#ffd17a', white = '#fff', pale = '#c7e1f3';
  function box(x, y, w, h, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
  function text(value, y, size, color = white, x = 512, width = 938) {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + size + 'px "Zen Kaku Gothic New", sans-serif';
    ctx.fillText(value, x, y, width);
  }
  function paint(state, connected, sim, mode) {
    const trigger = tr('vrTrigger') + '  ·  ';
    const height = sim.p.L.toFixed(1) + ' m';
    const time = sim.t.toFixed(1) + tr('second');
    ctx.clearRect(0, 0, 1024, 512);
    box(2, 2, 1020, 508, 40, '#7090a6');
    box(5, 5, 1014, 502, 37, '#0c1a27');
    if (state === 'play') {
      if (sim.phase === 'hold') {
        ctx.drawImage(document.getElementById('disc'), 18, 36, 440, 440);
        text(height, 101, 94, white, 735, 520);
        text(time, 209, 64, pale, 735, 520);
        ctx.save();
        ctx.translate(566, 312);
        ctx.rotate(sim.dir);
        ctx.fillStyle = gold;
        ctx.fill(new Path2D('M45 0 -7 32 -7 12 -44 12 -44 -12 -7 -12 -7 -32Z'));
        ctx.restore();
        text(sim.windNow.toFixed(1) + ' m/s', 312, 65, gold, 824, 356);
        text(trigger + tr('pause'), 424, 46, pale, 735, 503);
      } else {
        text(tr('falling'), 98, 58, gold);
        text(Math.round(sim.speed() * 3.6) + ' km/h', 240, 100);
        text(trigger + tr('vrSkip'), 392, 54, pale);
      }
      return;
    }
    if (state === 'ready') {
      text(tr('title'), 72, 64);
      text(tr('vrStick') + '  ·  ' + tr('balance'), 154, 39, pale);
      text(tr('vrFall') + '  ·  ' + tr('vrStick') + '  ↔', 223, 34, pale);
      text('‹   ' + tr({ full:'vrFull', soft:'vrSoft', skip:'vrSkip' }[mode]) + '   ›', 284, 45, gold);
    } else {
      text(state === 'pause' ? tr('paused') : document.getElementById('ot').textContent, 72, 52, gold);
      text(height, 178, 106);
      text(time, 277, 52, pale);
    }
    box(70, 340, 884, 86, 20, connected ? '#d74916' : '#663e29');
    text(connected ? trigger + tr({ ready:'start', pause:'resume', over:'again' }[state]) : tr('vrPad'), 382, 44, white, 512, 835);
    text('B / Y  ·  ' + tr('vrExit') + (state === 'over' ? '  ·  ' + tr('share') : ''), 465, 34, pale);
  }

  let lastKey, lastPaint = -Infinity;
  return {
    draw(renderer, camera, state, connected, sim, mode, now, eye) {
      const live = state === 'play', key = [state, connected, mode, sim.phase].join('/');
      const changed = key !== lastKey;
      if (changed || (live && now - lastPaint >= 50)) {
        paint(state, connected, sim, mode);
        map.needsUpdate = true;
        lastKey = key;
        lastPaint = now;
      }
      // メーターははしごの左上。メニューは表示時の正面に置き、その後は頭に追従させない。
      if (live) {
        panel.scale.setScalar(.38);
        panel.position.copy(eye);
        panel.position.x -= .68;
        panel.position.y += .14;
        panel.position.z -= 1.5;
        panel.rotation.y = .42;
      } else if (changed) {
        camera.getWorldDirection(panel.position);
        panel.position.y = 0;
        if (panel.position.lengthSq() < .001) panel.position.set(0, 0, -1);
        panel.position.setLength(1.95);
        panel.rotation.y = Math.atan2(-panel.position.x, -panel.position.z);
        panel.position.add(camera.getWorldPosition(shade.position));
        panel.scale.setScalar(1);
      }
      shade.material.opacity = !live ? .66 : mode === 'soft' && sim.phase !== 'hold' ?
        Math.min(1, Math.max(0, (sim.fallT - .28) / .72)) : 0;
      shade.visible = shade.material.opacity > 0;
      if (shade.visible) camera.getWorldPosition(shade.position);
      renderer.clearDepth();
      renderer.render(scene, camera);
    },
    dispose() {
      map.dispose();
      for (const mesh of [panel, shade]) {
        mesh.material.dispose();
        mesh.geometry.dispose();
      }
    },
  };
}

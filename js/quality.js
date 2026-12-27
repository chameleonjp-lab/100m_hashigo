// 選択中の候補はラジオボタンだけに持たせ、描画の切り替えに成功してから保存する。
function setupQuality(mem, hdr, touchy, changeGraphics) {
  const $ = id => document.getElementById(id), tr = Home.t;
  const dialog = $('qualityDialog'), open = $('bqual'), apply = $('applyQuality'), cancel = $('cancelQuality');
  const options = [...dialog.querySelectorAll('input')];
  const preferLow = !hdr || touchy || (navigator.hardwareConcurrency || 8) <= 2;
  let autoLow = preferLow;
  const isLow = value => value === 'low' || (value === 'auto' && autoLow);
  const label = low => tr(low ? 'low' : 'high');
  const high = options.find(input => input.value === 'high');
  high.disabled = !hdr;
  $('qualityLimit').hidden = !!hdr;
  let mode = mem.get('quality', 'auto');
  if (!options.some(input => !input.disabled && input.value === mode)) mode = 'auto';

  function display() {
    const auto = ['ja', 'zh-Hans', 'zh-Hant'].includes(Home.locale) ? '（' + tr('auto') + '）' : ' (' + tr('auto') + ')';
    const value = label(isLow(mode)) + (mode === 'auto' ? auto : '');
    $('qualityNow').textContent = $('qualityValue').textContent = value;
    $('autoValue').textContent = label(autoLow);
  }
  display();
  document.addEventListener('localechange', display);
  open.onclick = () => {
    const selected = options.find(input => input.value === mode);
    selected.checked = true;
    $('qualityStatus').textContent = '';
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    selected.focus();
  };
  function close() {
    $('qualityStatus').textContent = '';
    if (dialog.close) dialog.close();
    else dialog.removeAttribute('open');
    open.focus();
  }
  cancel.onclick = close;
  dialog.oncancel = event => {
    event.preventDefault();
    if (!apply.disabled) close();
  };
  apply.onclick = async () => {
    const next = options.find(input => input.checked)?.value;
    if (!next || apply.disabled || !dialog.hasAttribute('open')) return;
    if (next === mode) return close();
    if (isLow(next) !== isLow(mode)) {
      apply.disabled = cancel.disabled = true;
      for (const input of options) input.disabled = true;
      $('qualityStatus').textContent = tr('applying');
      try {
        await changeGraphics(isLow(next));
        autoLow = preferLow;
      } catch (error) {
        console.warn(error);
        $('qualityStatus').textContent = tr('qualityError');
        return;
      } finally {
        apply.disabled = cancel.disabled = false;
        for (const input of options) input.disabled = input === high && !hdr;
      }
    }
    mode = next;
    mem.set('quality', mode);
    display();
    close();
  };
  return {
    get lite() { return isLow(mode); },
    // 初期読み込みで高画質用の素材が届かなかった場合も、実際の表示に合わせる。
    fallback() { autoLow = true; mode = 'auto'; display(); }
  };
}

// スマホで600m以上から落ちたときだけ、落下中の描画速度を測る。
// 設定や次のプレイには残さず、着地前は元の描画に戻す。
function monitorPhoneFall(device, height) {
  const phone = device.userAgentData?.mobile ?? /iPhone|iPod|Android.*Mobile/i.test(device.userAgent);
  // 物理計算で毎ミリ秒0.002mずつ加算する際の丸め誤差を除く。
  if (!phone || height < 600 - 1e-6) return null;

  let seconds = 0, frames = 0, simplified = false, nearGround = false;
  return (remaining, dt) => {
    if (remaining <= 200) nearGround = true;
    if (nearGround) return false;
    if (!simplified && dt > 0) {
      seconds += dt;
      frames++;
      // 省電力の30fpsや一瞬の遅れを除外。切替後に速度が回復しても点滅させない。
      if (seconds >= .8) {
        simplified = frames / seconds < 25 - 1e-6;
        seconds = frames = 0;
      }
    }
    return simplified;
  };
}

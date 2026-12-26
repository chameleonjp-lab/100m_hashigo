// Web Share はクリック中に呼び出す必要があるため、舞台を描く時点で画像を用意する。
const ResultShare = (() => {
  const tr = Home.t;
  const $ = id => document.getElementById(id);
  const hashtag = '#100mのはしご';
  const game = document.querySelector('link[rel=canonical]').href;
  const dialog = $('sharing'), share = $('share'), image = $('card');
  let current = null;

  function reset() {
    if (current?.url) URL.revokeObjectURL(current.url);
    current = null;
    close();
    image.removeAttribute('src');
    $('save').removeAttribute('href');
    image.hidden = $('save').hidden = $('copyImage').hidden = true;
    share.disabled = $('options').disabled = true;
  }

  function draw(stage, height, time) {
    // 舞台は端末の向きにかかわらず横長の構図で描き、WebGL のバッファが消える前に写す。
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const g = canvas.getContext('2d');
    stage(canvas.width, canvas.height);
    g.drawImage($('view'), 0, 0, canvas.width, canvas.height);
    const shade = g.createLinearGradient(0, 0, 800, 0);
    shade.addColorStop(0, '#120405eb');
    shade.addColorStop(.6, '#120405aa');
    shade.addColorStop(1, '#12040500');
    g.fillStyle = shade;
    g.fillRect(0, 0, 800, 630);
    const font = getComputedStyle(document.body).fontFamily;
    const label = (text, y, size, color = '#fff') => {
      g.font = 'bold ' + size + 'px ' + font;
      g.fillStyle = color;
      g.fillText(text, 66, y, 645);
    };
    label(document.title, 85, 41);
    label($('ot').textContent, 183, 46, '#ffd98a');
    label(height + 'm', 340, 170);
    label(time + tr('second'), 456, 94);
    label($('ob').textContent, 520, 32, '#e9cfc4');
    label(hashtag, 590, 32, '#ffd98a');
    return canvas;
  }

  function prepare(stage) {
    reset();
    const height = $('oh').querySelector('b').textContent;
    const time = $('os').querySelector('b').textContent;
    const score = Home.locale === 'ja'
      ? `「${document.title}」で ${height}m、${time}秒！`
      : `${document.title} · ${height} m · ${time} ${tr('second')}`;
    const text = `${score}\n${hashtag}\n${game}`;
    const result = current = { text };
    $('postText').value = text;
    // X内ブラウザでは別ウィンドウが開けないことがあるため通常のリンクで遷移する。
    $('intent').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text);
    $('intent').target = matchMedia('(pointer: fine)').matches ? '_blank' : '_self';
    image.alt = score;
    function ready(blob) {
      if (current !== result) return; // 画像化を待たずに再挑戦した場合
      share.disabled = $('options').disabled = false;
      if (!blob) return;
      result.blob = blob;
      result.url = URL.createObjectURL(blob);
      image.src = $('save').href = result.url;
      image.hidden = $('save').hidden = false;
      $('copyImage').hidden = !(window.ClipboardItem && navigator.clipboard?.write);
    }
    try {
      draw(stage, height, time).toBlob(ready, 'image/png');
    } catch {
      ready(null);
    }
  }

  function options() {
    $('how').textContent = tr(current.blob ? 'attach' : 'noImage');
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.scrollTop = 0;
  }
  function close() {
    if (dialog.close) dialog.close();
    else dialog.removeAttribute('open');
  }

  share.onclick = async () => {
    const result = current;
    try {
      if (!result.blob || !navigator.share || !navigator.canShare) return options();
      const file = new File([result.blob], $('save').download, { type: result.blob.type });
      const files = [file];
      // 古い実装は未知の files を無視し、text だけで共有可能と答える。
      if (!navigator.canShare({ files })) return options();
      share.disabled = true;
      await navigator.share({ files, text: result.text });
    } catch (error) {
      if (current === result && error?.name !== 'AbortError') options();
    } finally {
      if (current === result) share.disabled = false;
    }
  };
  $('options').onclick = options;
  $('closeShare').onclick = close;
  $('copyImage').onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': current.blob })]);
      $('how').textContent = tr('copiedImage');
    } catch {
      $('how').textContent = tr('failedImage');
    }
  };
  $('copyText').onclick = async () => {
    try {
      await navigator.clipboard.writeText(current.text);
      $('how').textContent = tr('copiedText');
    } catch {
      $('postText').focus();
      $('postText').select();
      $('how').textContent = tr('failedText');
    }
  };
  return { prepare, reset };
})();

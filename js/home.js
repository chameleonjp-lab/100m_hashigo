// ゲーム本体の準備中から言語を切り替えられるよう、3Dコードと分けておく。
const Home = (() => {
  const $ = id => document.getElementById(id);
  const select = $('locale');
  const storageKey = 'ladder50.language';
  const languages = Object.keys(messages);
  let locale, phase = 'loading', percent = 0, failure = '';
  const t = key => messages[locale][key];

  function initialLocale() {
    const lang = new URLSearchParams(location.search).get('lang');
    if (lang === 'pt-BR') return 'pt';
    if (languages.includes(lang)) return lang;
    try {
      const saved = localStorage.getItem(storageKey);
      if (languages.includes(saved)) return saved;
    } catch { /* 保存できないブラウザでは今回の選択だけを使う */ }
    for (const tag of navigator.languages || [navigator.language]) {
      const code = tag.split('-')[0];
      if (code === 'zh') return /Hant|TW|HK|MO/i.test(tag) ? 'zh-Hant' : 'zh-Hans';
      if (languages.includes(code)) return code;
    }
    return 'en';
  }

  function translate(code) {
    locale = select.value = document.documentElement.lang = code;
    document.title = t('title');
    const lab = $('lab');
    lab.textContent = code === 'ja' ? '実験場' : 'Lab';
    lab.search = code === 'pl' ? '' : '?lang=' + (code === 'pt' ? 'pt-BR' : code);
    for (const el of document.querySelectorAll('[data-text]')) el.textContent = t(el.dataset.text);
    for (const el of document.querySelectorAll('[data-label]')) el.setAttribute('aria-label', t(el.dataset.label));
    $('phase').textContent = t(phase);
    if (failure) $('err').textContent = t(failure);
    document.dispatchEvent(new Event('localechange'));
  }

  select.replaceChildren(...languages.map(code => new Option(messages[code].name, code)));
  select.onchange = () => {
    translate(select.value);
    try { localStorage.setItem(storageKey, locale); } catch { /* 任意 */ }
  };
  translate(initialLocale());

  // 工程ごとの進捗。後から素材が追加されても値を逆戻りさせない。
  function progress(key, value) {
    if (failure || percent === 100 || value < percent) return;
    if (phase !== key) $('phase').textContent = t(phase = key);
    $('progress').value = percent = Math.floor(value);
    $('percent').textContent = percent + '%';
  }
  function fail(key = 'error') {
    if (percent === 100 || failure) return;
    failure = key;
    $('loading').hidden = true;
    $('err').textContent = t(key);
    $('err').hidden = $('retry').hidden = false;
  }
  $('retry').onclick = () => location.reload();
  let loaded = 0;
  document.addEventListener('load', event => {
    if (event.target instanceof HTMLScriptElement && event.target.defer) {
      progress('loading', ++loaded * 30 / document.querySelectorAll('script[defer]').length);
    }
  }, true);
  window.addEventListener('error', event => {
    if (event.target instanceof HTMLScriptElement && event.target.defer) fail();
    if (event.target === window && event.filename?.includes('/js/')) fail();
  }, true);
  function ready() {
    if (failure) return;
    progress('warm', 100);
    $('loading').hidden = true;
    $('settingsButton').hidden = $('start').hidden = $('start').disabled = false;
  }
  return { t, progress, fail, ready, get locale() { return locale; }, get failed() { return !!failure; } };
})();

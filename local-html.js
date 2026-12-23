/*
 * アプリ全体を 1 つの HTML ファイル（ローカル版）にまとめて、ダウンロードする。
 * ビルドの手順がないので、ボタンを押したときに、公開しているファイルを読んで組み立てる。
 * 組み立てたものをリポジトリに置かないので、ソースを直せばダウンロードの中身も変わる。
 */
(function () {
  'use strict';

  const FILE_NAME = 'regex-builder.html';
  const CORE = 'match-core.js';
  const WORKER = 'match-worker.js';
  const ICON = 'favicon.svg';

  // index.html の中で、ほかのファイルを読み込むタグ
  const TAGS = /[ \t]*<(?:script src="([^"]+)"><\/script>|link rel="(icon|apple-touch-icon|stylesheet)" href="(?!data:)([^"]+)"[^>]*>)(?:\r?\n)?/g;
  const nameOf = (url) => url.replace(/^\.\//, '');

  // まとめるために読むファイルの名前。ワーカーの処理はタグではなく app.js が読み込むので、ここで足す
  function filesIn(html) {
    const files = [];
    for (const [, script, rel, href] of html.matchAll(TAGS)) {
      const name = nameOf(script || href);
      if (script || rel === 'stylesheet' || name === ICON) files.push(name);
      if (name === CORE) files.push(WORKER);
    }
    return files;
  }

  // script と style の中身は、終わりのタグなどを含むと途中で切れる
  function checked(name, text, pattern) {
    const found = pattern.exec(text);
    if (found) throw new Error(`${name} に「${found[0]}」があるので、HTML に埋め込めません`);
    return text;
  }

  // html は index.html の中身、files は { ファイル名: 中身 }
  function build(html, files) {
    const inline = (name, type = '') => {
      const text = checked(name, files[name], /<\/script|<!-{2}/i);
      return `  <script${type} data-file="${name}">\n${text}\n<\/script>\n`;
    };
    // 置き換えは関数で渡す。文字列で渡すと、中身にある $& などが特別な意味になり、壊れる
    return html.replace(TAGS, (tag, script, rel, href) => {
      const name = nameOf(script || href);
      if (rel === 'stylesheet') return `  <style>\n${checked(name, files[name], /<\/style/i)}\n  </style>\n`;
      if (rel) return name === ICON ? `  <link rel="icon" href="data:image/svg+xml,${encodeURIComponent(files[name])}" type="image/svg+xml">\n` : '';
      // ワーカーの処理は、ページでは動かさずに文字として入れておき、app.js の workerUrl が使う
      return inline(name) + (name === CORE ? inline(WORKER, ' type="text/plain"') : '');
    });
  }

  // ブラウザに残っている古いファイルが混ざらないように、サーバーに確かめてから使う
  async function read(url) {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url} を読み込めません（${res.status}）`);
    return res.text();
  }

  async function download() {
    const html = await read(location.pathname);
    const files = {};
    await Promise.all(filesIn(html).map(async (name) => { files[name] = await read(name); }));
    const url = URL.createObjectURL(new Blob([build(html, files)], { type: 'text/html;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = FILE_NAME;
    document.body.append(a);
    a.click();
    a.remove();
    // すぐに消すと、保存が始まる前に中身がなくなるブラウザがある
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ファイルのまま開いたとき（ローカル版も含む）は、ほかのファイルを読めないので、ダウンロードできない
  const available = () => /^https?:$/.test(location.protocol);

  window.LocalHtml = { FILE_NAME, filesIn, build, download, available };
})();

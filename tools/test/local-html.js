// ローカル版（1 つの HTML ファイル）を組み立てて、ほかのファイルを読まずに動く形になっているかを確かめる。
// 使い方: node tools/test/local-html.js [書き出すファイル]
// 書き出すファイルを渡すと、組み立てた HTML を保存する（ブラウザで開いて確かめるとき用）
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read('local-html.js'), ctx);
const { filesIn, build } = ctx.LocalHtml;

let ng = 0;
function check(name, ok) {
  if (!ok) { ng++; console.log(`NG ${name}`); }
}

const index = read('index.html');
const files = {};
for (const f of filesIn(index)) files[f] = read(f);
const html = build(index, files);

// 1. フォルダにあるアプリのファイルが、どれも中に入っている
const appFiles = fs.readdirSync(root).filter((f) => /\.(js|css)$/.test(f));
for (const f of appFiles) check(`${f} が入っていない`, files[f] !== undefined && html.includes(files[f]));

// 2. 中身を除いたタグに、ほかのファイルを読むものが残っていない
const tags = html.replace(/(<(script|style)\b[^>]*>)[\s\S]*?<\/\2>/g, '$1');
for (const [, url] of tags.matchAll(/\b(?:src|href)="([^"]*)"/g)) check(`ほかのファイルを読んでいる: ${url}`, url.startsWith('data:'));
check('style.css がほかのファイルを読んでいる', !/@import|url\(/.test(files['style.css']));

// 3. ページで動かす script は index.html に書いた順のまま。ワーカーの処理だけは動かさない
const order = (s, re) => [...s.matchAll(re)].map((m) => m[1]).join(' ');
check('script の順番が違う', order(tags, /<script data-file="([^"]+)">/g) === order(index, /<script src="([^"]+)">/g));
check('ワーカーの処理が文字として入っていない', tags.includes('<script type="text/plain" data-file="match-worker.js">'));

// 4. HTML に入れたワーカーの処理が、importScripts なしで動く（app.js の getWorkerUrl と同じつなぎ方）
const textOf = (f) => html.split(`data-file="${f}">`)[1].split('</script>')[0];
const posted = [];
const worker = { postMessage: (m) => posted.push(m) };
worker.self = worker;
vm.createContext(worker);
vm.runInContext(['match-core.js', 'match-worker.js'].map((f) => `${textOf(f)}\n`).join(''), worker);
check('ワーカーが読み込みの終わりを知らせない', posted.length === 1 && posted[0].ready === true);
worker.onmessage({ data: { id: 7, source: '\\d+', flags: 'g', text: 'a12b3', max: 10, lines: null, groupMap: null, emptyMode: 'js', program: null } });
check('ワーカーの一致が違う', posted.length === 2 && posted[1].id === 7 && posted[1].matches.map((m) => m.text).join() === '12,3');

// 5. 組み立てた HTML をもう一度まとめても変わらない（ローカル版を Web サーバーに置いてボタンを押したとき）
check('ローカル版をまとめ直すと変わる', filesIn(html).length === 0 && build(html, {}) === html);

// 6. HTML に埋め込めない中身は壊れたファイルを作らずに誤りにする
let refused = false;
try { build(index, { ...files, 'app.js': 'const a = "</script>";' }); } catch (_) { refused = true; }
check('</script> を含む JS をそのまま埋め込んだ', refused);

if (process.argv[2]) fs.writeFileSync(process.argv[2], html);
console.log(ng ? `${ng} 件が違う` : `すべて期待どおり（${filesIn(index).length} ファイル、${Buffer.byteLength(html)} バイト）`);
process.exitCode = ng ? 1 : 0;

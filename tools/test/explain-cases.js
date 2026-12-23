// 「この正規表現の意味」の要約と、入力欄の色分けの範囲が、期待どおりかを確かめる。
// 使い方: node tools/test/explain-cases.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '../..');
const ctx = { console };
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['dialects.js', 'regex-explain.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
const { RegexExplain } = ctx;
const strip = (h) => h.replace(/<[^>]+>/g, '');
const R = String.raw;

// [言語, フラグ, 正規表現, 要約の始めの文, 手順（省くと調べない）]
const summaries = [
  ['js', '', '^a$', '文字列全体が次の並びになっているときに一致します。', ['a という文字']],
  ['python', '', '^a$', '文字列全体（最後に改行が 1 つ余分にあってもよい）が次の並びになっているときに一致します。', ['a という文字']],
  ['python', '', '^$', '空の文字列か、改行 1 つだけの文字列に一致します。', []],
  ['go', '', '^$', '空の文字列にだけ一致します。', []],
  ['java', '', 'a$', '文字列の末尾（最後の改行の直前も含む）で終わる、次の並びに一致します。'],
  ['go', '', '(?i)^a$', '文字列全体が次の並びになっているときに一致します。', ['〔ここから後ろは、大文字と小文字を区別しない〕', 'a という文字']],
  ['java', '', '(?m)^a$', '行全体が次の並びになっているときに一致します。'],
  ['java', '', '^a(?m)$', '文字列の先頭から始まる、次の並びに一致します。',
    ['a という文字', '〔ここから後ろは、^ と $ を各行の先頭と末尾にも一致させる〕', '行の末尾']],
  ['js', 'm', 'a', '文字列の中から、次の並びに一致する部分を探します。'],
  ['js', 'm', '^a', '行の先頭から始まる、次の並びに一致します。'],
  ['ere', '', 'a', '行の中から、次の並びに一致する部分を探します。'],
  ['js', 'y', 'a', '前の一致のすぐ後ろ（最初は文字列の先頭）から始まる、次の並びに一致します。'],
  ['js', 'y', 'a|b', '前の一致のすぐ後ろ（最初は文字列の先頭）から始まる、次のどれかに一致します。'],
  ['js', '', R`[\s\S]*`, '文字列の中から、次の並びに一致する部分を探します。', ['任意の文字（改行も含む）が0文字以上（なくてもよい）']],
  ['js', '', R`[^\s\S]`, '文字列の中から、次の並びに一致する部分を探します。', ['存在しない文字（どの文字にも一致しない）が1文字']],
  ['js', '', R`[^\W]`, '文字列の中から、次の並びに一致する部分を探します。', ['英数字か _が1文字']],
  ['js', '', R`[^\W\d]`, '文字列の中から、次の並びに一致する部分を探します。', ['英数字か _（ただし、数字（0〜9）を除く）が1文字']],
  ['cs', '', '[a-z-[b]]', '文字列の中から、次の並びに一致する部分を探します。', ['英小文字（a〜z）（ただし、b を除く）が1文字']],
  ['js', '', '(?!)', '文字列の中から、次の並びに一致する部分を探します。', ['〔どこにも一致しない〕']],
  ['js', '', R`a\u200bb`, '文字列の中から、次の並びに一致する部分を探します。', ['aゼロ幅スペース（U+200B）b という文字']],
  ['js', '', R`[\u0300-\u036f]`, '文字列の中から、次の並びに一致する部分を探します。',
    ['前の文字に重なる文字 U+0300〜前の文字に重なる文字 U+036F のどれかが1文字']],
];

// [言語, フラグ, 正規表現, 色分けする部分と種類]
const colors = [
  ['bre', '', R`\(a\|b\)*`, [[R`\(`, 'group0'], [R`\|`, 'alt'], [R`\)`, 'group0'], ['*', 'quant']]],
  ['ere', '', '(a|b)+', [['(', 'group0'], ['|', 'alt'], [')', 'group0'], ['+', 'quant']]],
  ['js', 'u', '😀a😀+', [['+', 'quant']]],
  ['python', '', R`😀\t`, [[R`\t`, 'esc']]],
  ['js', 'u', R`\u{1f600}`, [[R`\u{1f600}`, 'esc']]],
];

let bad = 0;
const check = (name, want, got) => {
  if (JSON.stringify(want) === JSON.stringify(got)) return;
  bad++;
  console.log(`違う: ${name}\n  期待: ${JSON.stringify(want)}\n  結果: ${JSON.stringify(got)}`);
};
for (const [d, f, p, scope, steps] of summaries) {
  const { summary } = RegexExplain.explain(p, f, d);
  check(`${d} /${p}/${f}`, scope, summary.scope);
  if (steps) check(`${d} /${p}/${f} の手順`, steps, summary.steps.map((s) => strip(s.html)));
}
for (const [d, f, p, want] of colors) {
  const got = RegexExplain.tokens(RegexExplain.parse(p, f, d).ast).sort((a, b) => a[0] - b[0]);
  check(`${d} /${p}/${f} の色分け`, want, got.map(([s, e, kind]) => [p.slice(s, e), kind]));
}
console.log(`${summaries.length + colors.length} 通りのうち、違う結果: ${bad}`);
process.exit(bad ? 1 : 0);

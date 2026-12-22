// 各言語の処理系の結果を記録した事例（engine-cases.json）で、「テスト」の欄の一致と、書き方の誤りの判定が変わっていないかを確かめる。
// 処理系がなくても動く。人が書いた事例では気づきにくい書き方の組み合わせ（\Qab\E*、a(?#…)*、[[:]、{name} など）を集めている。
// 記録した結果は、Python 3.13、Java 21、PHP 8.3（PCRE2 10.42）、Go 1.27、.NET 8、GNU grep 3.11（glibc 2.39、ja_JP.UTF-8）で動かしたもの。
// want は言語ごとの一致の位置（コードポイント単位の「始まり-終わり」を空白で区切ったもの）。'E' は書き方の誤り
// 使い方: node tools/test/engine-cases.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '../..');
const ctx = { console };
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['dialects.js', 'regex-explain.js', 'translate.js', 'match-core.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx);
}
const { RegexExplain, RegexTranslate, RegexDialects, MatchCore } = ctx;
const { texts, cases } = JSON.parse(fs.readFileSync(path.join(__dirname, 'engine-cases.json'), 'utf8'));

let total = 0;
let bad = 0;
let unsupported = 0;
let noted = 0;
for (const c of cases) {
  const text = texts[c.t];
  const cp = (unit) => [...text.slice(0, unit)].length;
  for (const [lang, want] of Object.entries(c.want)) {
    total++;
    let got;
    let notes = [];
    try {
      const t = RegexTranslate.translate(c.p, `${c.f}g`, lang);
      notes = [...t.notes, ...RegexTranslate.textNotes(text, lang, t.canBeEmpty)].filter((n) => !n.startsWith('グループの位置は'));
      let found = MatchCore.findAll(t.source, t.flags, text, 100, undefined, null, RegexDialects.emptyMode(lang), t.program).matches;
      // grep -o は長さ 0 の一致を出さない
      if (RegexDialects.isPosix(lang)) found = found.filter((m) => m.text);
      got = found.map((m) => `${cp(m.index)}-${cp(m.index + m.text.length)}`).join(' ');
      // 説明と、ほかの言語との比較が、例外を出さずに作れるか
      RegexExplain.tokens(RegexExplain.parse(c.p, c.f, lang).ast);
      RegexExplain.explain(c.p, c.f, lang);
      RegexTranslate.portability(c.p, c.f, lang);
    } catch (e) {
      if (!(e instanceof RegexExplain.RegexParseError)) got = `例外: ${e.message}`;
      else if (e.message.startsWith('このツールは')) { unsupported++; continue; } else got = 'E';
    }
    if (got === want) continue;
    // 一致の違いを、テストの欄の注意で知らせている
    if (notes.length && got !== 'E' && want !== 'E') { noted++; continue; }
    bad++;
    console.log(`違う ${lang} /${c.p}/${c.f} ${JSON.stringify(text)}\n    処理系: ${want}\n    ツール: ${got}`);
  }
}

// JavaScript は、この道具を動かす Node.js で確かめる。誤りになる正規表現を、日本語で説明できるか（checkJs）と、読めるものを誤りにしていないか
const JS = [
  '^*', '\\b+', '(?<=a)*', '(?=a)*', '[b-a]', '[\\w-a]', '[a-\\w]', '[\\d-]', ']', '{', '}', '{a}', 'a{', '\\-', '[\\-]', '\\ ', '\\_', '\\é', '\\k', '(?<n>a)\\k', '[\\k](?<n>a)',
  '\\1', '(a)\\2', '\\0', '\\01', '\\8', '\\81?', '\\18+', '(a)\\18{2}', '\\c', '\\c1', '[\\c]', '\\x4', '\\u12', '\\u{61}', '\\p{L}', '\\p{Foo}', '\\p', '[\\p{Foo}]', '[\\!-~]', '[!-\\~]', '[\\b]', '\\/',
];
for (const p of JS) {
  for (const f of ['', 'u']) {
    total++;
    let want = '';
    let got = '';
    try { new RegExp(p, f); } catch (_) { want = 'E'; }
    try { RegexExplain.checkJs(p, f); } catch (e) { got = e instanceof RegexExplain.RegexParseError ? 'E' : `例外: ${e.message}`; }
    if (got === want) continue;
    bad++;
    console.log(`違う js /${p}/${f}: Node.js は${want ? '誤り' : '受け付け'}、ツールは${got ? '誤り' : '受け付け'}`);
  }
}
// \81? の ? は 1 だけに付く
{
  total++;
  const { ast } = RegexExplain.parse('\\81?', '', 'js');
  if (ast.items.length !== 2 || ast.items[1].type !== 'quant') { bad++; console.log('違う js /\\81?/: ? が 1 だけに付いていない'); }
}

console.log(`${total} 通りのうち、違う結果 ${bad}、注意を出した違い ${noted}、このツールが対応していない書き方 ${unsupported}`);
process.exitCode = bad ? 1 : 0;

/*
 * テスト文字列と正規表現の一致を、画面とは別のスレッドで調べる。
 * 計算が終わらない正規表現でも、画面側（app.js）がこのワーカーを止めれば画面は固まらない。
 */
'use strict';

// ローカル版（1 つの HTML ファイル）では、match-core.js の中身をこの前につないで動かすので、読み込まない
if (!self.MatchCore) importScripts('match-core.js');

self.onmessage = (e) => {
  const { id, source, flags, text, max, lines, groupMap, emptyMode, program } = e.data;
  try {
    const { matches, lineHits } = self.MatchCore.findAll(source, flags, text, max, lines, groupMap, emptyMode, program);
    self.postMessage({ id, matches, lineHits });
  } catch (err) {
    self.postMessage({ id, error: String(err && err.message) });
  }
};

// 読み込みが終わったことを知らせる。画面側はこれを受け取ってから仕事を送り、打ち切りの時間を数え始める
self.postMessage({ ready: true });

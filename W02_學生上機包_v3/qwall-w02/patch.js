// 在自己的副本只修改這四個函式。先保留原始檔，再用測試確認。
function acceptSize(bytes) {
  return bytes <= 1048576;
}

function parseRow(text) {
  return text.split(',');
}

function readCount(text, rounds) {
  return Number(text);
}

function saveState(a, b, cursor) {
  // 故意留下會失去方向的舊解法。請依存檔契約修正。
  return { amps: [a*a, b*b], step: 2, cursor };
}

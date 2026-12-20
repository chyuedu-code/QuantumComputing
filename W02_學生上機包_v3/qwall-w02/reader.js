'use strict';
const el = id => document.getElementById(id);
function legacy() {
  const jump = location.hash.slice(1);
  if (jump === 'contents') el(jump).open = true;
  if (jump && !el(jump) && /^[a-zA-Z0-9._-]+$/.test(jump)) {
    location.replace('workshop.html#'+jump);
  }
}
legacy();
window.addEventListener('hashchange', legacy);
function choices(id, update) {
  const buttons = [...el(id).querySelectorAll('button')];
  const apply = n => {
    buttons.forEach((b,i) => b.setAttribute('aria-pressed', String(i === n)));
    update(n);
  };
  buttons.forEach((b,i) => b.onclick = () => apply(i));
  apply(0);
}
function bar(id, pct) {
  el(id).textContent = pct + '%';
  el(id).nextElementSibling.firstElementChild.style.width = pct + '%';
}
function batch(n) {
  let seed = 42;
  function next() {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  return [0,1,2].map(g => Array.from({length:n}, () => {
    if (g === 2) next();
    const u = next();
    return g !== 1 && u < .5;
  }));
}
const walls = batch(100);
choices('wall', mode => {
  let count = 0;
  walls.forEach((row, k) => {
    const grid = el('grid' + k);
    grid.replaceChildren();
    row.forEach((bit,j) => {
      const cell = document.createElement('i');
      if (bit) cell.classList.add('lit');
      if (k !== 1 && walls[0][j] !== walls[2][j]) {
        if (mode) cell.classList.add('diff');
        if (!k) count++;
      }
      cell.title = '第 ' + (j+1) + ' 格　' + Number(bit);
      grid.append(cell);
    });
    el('count'+k).textContent = '亮 ' + row.filter(Boolean).length + ' 格';
  });
  const firstDifferent = walls[0].findIndex((v,j) => v !== walls[2][j]);
  const reason = el('wallReason');
  reason.hidden = !mode;
  let first = document.getElementById('wallExample');
  if (mode && !first && firstDifferent !== -1) {
    first = document.createElement('span');
    first.id = 'wallExample';
    first.textContent = '第 ' + (firstDifferent+1) + ' 格先出現差別，A ' +
      (walls[0][firstDifferent] ? '亮' : '暗') + '、C ' +
      (walls[2][firstDifferent] ? '亮' : '暗') + '。';
    reason.prepend(first);
  }
  el('wallNote').textContent = mode ? '深色框圈出 A 和 C 不同的 ' + count + ' 個位置。' :
    '每面各有 100 格。A 與 C 的總數相同，先比第一列的位置。';
});
choices('repeat', n => {
  bar('repeatBar',[50,100,50,0][n]);
  el('repeatNote').textContent = [
    '第一次量測前，兩個結果的機會相同。',
    '第一次是 1。沿用量測後的狀態，直接再量必定亮。',
    '重新準備以後，先前的 1 不再決定下一回。',
    '第一次是 0。中間沒有改變，再量必定暗。'
  ][n];
});
const rules = [el('pickA'),el('pickB')];
function infer() {
  el('inferNote').textContent = ['甲','乙'].map((name,i) => {
    const box = el('zero'+(i?'B':'A'));
    const ok = box.value === String(1-i);
    rules[i].disabled = !ok;
    if (!ok) {
      rules[i].value='';
      return name + (box.value ? '選到一定出現的格子了，請選另一格。' : '先選不會出現的格子。');
    }
    const v = rules[i].value;
    if (!v) return name+'尚未選擇。';
    const good = v === (i ? '+' : '-');
    const exp = 'r ' + v + (i ? ' (−r)' : ' r');
    return name + '　' + exp + (good ? ' = 0，符合條件。' : ' = 2r，這格仍有可能出現。');
  }).join(' ');
}
[...rules,el('zeroA'),el('zeroB')].forEach(x => x.onchange = infer);
infer();
choices('slots', k => {
  const n = k ? 1000 : 100;
  const c = batch(n)[2].slice(0,100).filter(Boolean).length;
  el('ranges').textContent = 'A　1–' + n + '　 B　' + (n+1) + '–' + n*2 +
    '　 C 第一格　' + (n*2+1) + '、' + (n*2+2);
  bar('slotBar',c);
  el('slotsNote').textContent = 'C 的前 100 格亮了 ' + c + ' 格。';
});
choices('csv', k => {
  const fields = k ? ['S03','續算,第 1 版','42','100','50','45'] : el('csvLine').textContent.split(',');
  el('fields').replaceChildren(...fields.map((x,i) => {
    const field = document.createElement('span');
    field.style.display = 'inline-block';
    field.style.marginInlineEnd = '1em';
    field.textContent = (i+1)+'〔'+x+'〕';
    return field;
  }));
  el('csvNote').textContent = fields.length + ' 欄。第五欄是 ' + fields[4] + (k ? '，與光牆一致。' : '，這其實是回合數。');
});
el('cards').oninput = () => {
  const a = Number(el('cards').value);
  el('cardsNow').textContent = '甲 '+a+' 張、乙 '+(4-a)+' 張';
  bar('mixZ',50);
  bar('mixX',25*(4-a));
  el('mixNote').textContent = '先做 H 再量，只有乙會亮，機率為 '+(4-a)+'/4。';
};
el('cards').oninput();
choices('check', k => {
  const x = ['45','44','','0','101'][k];
  el('raw').textContent = 'S03,"續算,第 1 版",42,100,50,' + x;
  el('checkNote').textContent = !x || Number(x)>100 ? '格式不合，先保留原批。' :
    '格式合格。' + (Number(x)===45 ? '重播相符。' : '和重播值 45 相差 '+(Number(x)-45)+'，保留原批。');
});
choices('sign', k => {
  const b = k ? -.8 : .8;
  const diff = .6-b;
  bar('direct',Math.round(b*b*100));
  bar('changed',Math.round(diff*diff*50));
  el('signNote').textContent = '亮格先算 0.6 − ('+b+') = '+diff.toFixed(1)+'。機率為該差值的平方除以 2。';
});
choices('bits', k => {
  const rows = [['X','X',1,1],['Z','X',0,0],['Z','Z',0,1],['X','Z',1,0]];
  if (k===1) rows[2][3]=0;
  if (k===2) { rows[0][1]='Z'; rows[2][1]='X'; }
  const body = el('records');
  body.replaceChildren();
  let keep=0, errors=0;
  for (const [send, read, a,b] of rows) {
    const ok = send===read;
    if (ok) { keep++; errors+=Number(a!==b); }
    const tr=body.insertRow();
    for (const v of [send,read,a,b,ok?(a===b?'保留':'保留，錯誤'):'捨棄']) tr.insertCell().textContent=v;
  }
  el('bitsNote').textContent = '保留 '+keep+' 筆，錯 '+errors+' 筆。'+
    (keep?'錯誤率 '+100*errors/keep+'%。':'沒有可用的分母，無法估計。');
});

(() => {
  const by = id => document.getElementById(id);
  const cases = [[3,4,0.75],[0,4,0],[0,0,null]];
  const versions = [
    function L07(ones, rounds) {
      return ones / rounds;
    },
    function L07(ones, rounds) {
      if (ones === 0) return null;
      return ones / rounds;
    },
    function L07(ones, rounds) {
      if (rounds === 0) return null;
      return ones / rounds;
    }
  ];
  function draw(run) {
    const n = by('policy').selectedIndex;
    const fn = versions[n];
    by('fnText').textContent = fn.toString().replace(/^    /gm,'');
    const body = by('fnResult');
    body.replaceChildren();
    let passed = 0;
    for (const [ones,rounds,want] of cases) {
      const got = run ? fn(ones,rounds) : undefined;
      const match = got === want;
      const row = body.insertRow();
      for (const word of [ones + '，' + rounds,String(want),run ? String(got) : '未執行',
                          !run ? '—' : match ? '相符' : '需修正']) {
        row.insertCell().textContent = word;
      }
      if (match) passed++;
    }
    by('copyFn').disabled = passed !== 3;
    const reply = ['沒有做實驗，0 除以 0 得到 NaN，網站需要 null。',
      '四回全暗有四次實驗，0 是有意義的亮格比例。只有分母為零才回傳 null。',
      '回合數是分母。沒有實驗就先回傳 null，其他情況才相除。'];
    by('fnMsg').textContent = run ? passed + '/3　' + reply[n] : '先預測會錯在哪一列。';
  }
  by('policy').onchange = () => draw(false);
  by('runFn').onclick = () => draw(true);
  by('copyFn').onclick = async () => {
    try {
      await navigator.clipboard.writeText(by('fnText').textContent);
      by('fnMsg').textContent = '已複製。請在 L07 試跑後再決定是否採用。';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(by('fnText'));
      getSelection().removeAllRanges();
      getSelection().addRange(range);
      by('fnMsg').textContent = '已選取函式，按 Ctrl+C 複製。';
    }
  };
  draw(false);
})();


(() => {
  const get = id => document.getElementById(id);
  const put = (id, value) => { get(id).textContent = value; };
  const on = (id, action) => get(id).addEventListener('click', action);
  const answers = {
  "07": [
    "2",
    "第 1 格不同。先用「標示 A、C 不同的位置」逐格對照，別把兩個總數相減。",
    "先圈出第 1 格，再看第 3 格。兩列都亮三次，只有這兩格互換。這能推翻「亮的一樣多就是同一份紀錄」，還不能指定哪個版本做錯。"
  ],
  "08": [
    "20",
    "把 A 和 B 用掉的位置都劃掉。C 的每一格還要分中途和末次，這一題找每對的第二個數。",
    "前兩面共占 14 個。C 的前三對依序是 15、16，17、18，19、20。最後用第 20 個。一般寫法是每面 n 格，C 第 j 格用第 2n + 2j − 1 和第 2n + 2j 個數。"
  ],
  "09": [
    "52",
    "從 S03 當第一欄。先用括號圈住一整個名稱，再往後數。",
    "從左讀是 S03、北區,晚場、43、100、52、48。把名稱拆開才會把 100 誤當成直接亮格數。名稱能讀回來，中途的分支卻沒有存進這一列。"
  ],
  "10": [
    "75",
    "先把甲、乙分開。沿著「先做 H」這一欄，哪種卡會亮？再算那種卡占幾張。",
    "甲占 1/4，亮率是 0。乙占 3/4，亮率是 1。兩份相加為 1/4 × 0 + 3/4 × 1 = 3/4。若直接量，兩種卡都是各半，答案又回到 50%。"
  ],
  "11": [
    "98",
    "差用右格原來的符號。先寫出減一個負數，平方以後只除一次 2。",
    "0.8 − (−0.6) = 1.4。亮率是 1.4² ÷ 2 = 0.98。也可先求暗率 (0.8 − 0.6)² ÷ 2 = 0.02，再用 1 減掉它。對照卡只得 2%。兩次若同時把左右都變號，兩個答案都不變。"
  ],
  "12": [
    "25",
    "在計算錯幾筆前，先把基底不同的列劃掉。分母只剩可以比較的列。",
    "可比較的只有四筆。分子是一筆錯誤，分母是四筆，得到 25%。兩筆碰巧收對的紀錄仍要排除。若一筆也沒保留，比例無法估計。"
  ]
};
  const siteFiles = [
  "08-measure.html",
  "08a-tiles.html",
  "08b-root.html",
  "08c-arrows.html",
  "09-mixture.html",
  "C-phase.html",
  "D-pairs.html",
  "F-sparse.html",
  "G-rules.html",
  "H-chain.html",
  "app.js",
  "index.html",
  "lab/LICENSE",
  "lab/LICENSE-Stim.txt",
  "lab/LICENSE.txt",
  "lab/dual.js",
  "lab/examples/ghz.js",
  "lab/examples/wA.js",
  "lab/examples/wAH.js",
  "lab/examples/wB.js",
  "lab/examples/wBH.js",
  "lab/examples/wC.js",
  "lab/examples/wCH.js",
  "lab/examples/wCX.js",
  "lab/examples/wOne.js",
  "lab/examples/wZero.js",
  "lab/index.html",
  "lab/quantum-circuit.min.js",
  "lab/stim.js",
  "model.js",
  "patch.js",
  "reader.css",
  "reader.js",
  "records.html",
  "repair.html",
  "repair.js",
  "spheres.html",
  "style.css",
  "workshop.html"
];
  const modules = Object.keys(answers).sort((x, y) => Number(x) - Number(y));
  const heading = get('jacket');
  for (const k of [0, 2]) {
    const tile = document.createElement('div');
    tile.className = 'printwall';
    for (const flag of walls[k]) {
      const dot = document.createElement('i');
      if (flag) dot.className = 'on';
      tile.append(dot);
    }
    heading.append(tile);
  }
  function meter() {
    const n = document.documentElement.scrollHeight - innerHeight;
    get('fill').style.width = (n > 0 ? Math.min(100, scrollY * 100 / n) : 0) + '%';
  }
  window.addEventListener('scroll', meter, {passive:true});
  window.addEventListener('resize', meter);
  meter();
  on('size', () => {
    const big = document.body.classList.toggle('large');
    get('size').setAttribute('aria-pressed', String(big));
    get('size').setAttribute('aria-label', big ? '還原字級' : '放大正文');
    put('size', big ? '字－' : '字＋');
    meter();
  });
  function sync() {
    for (const n of modules) {
      const a = get('entry' + n).value.trim();
      const b = get('reason' + n).value.trim();
      put('jump' + n, 'L' + n + '　' + (a && b ? '已填兩欄' : a || b ? '待補一欄' : '尚未填'));
    }
  }
  for (const n of modules) {
    const anchor = document.createElement('a');
    anchor.id = 'jump' + n;
    anchor.href = '#try' + n;
    get('noteLinks').append(anchor);
    const field = get('entry' + n);
    const check = get('try' + n).querySelector('.checkNew');
    const id = 'reply' + n;
    const [answer, tip, why] = answers[n];
    check.onclick = () => {
      const value = field.value.trim();
      const ok = /^\d+$/.test(value) && Number(value) === Number(answer);
      put(id, !value ? '先填入一個整數。' : ok ? '相符。' + why : '再試一次。' + tip);
      get(id).className = ok ? 'ok' : '';
    };
    field.onkeydown = e => { if (e.key === 'Enter') check.click(); };
    field.oninput = () => { put(id, ''); sync(); };
    get('reason' + n).oninput = sync;
  }
  sync();
  function download(name, data, type) {
    const url = URL.createObjectURL(new Blob([data], {type}));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  on('save33', () => {
    const notes = modules.map(n => [n, get('entry' + n).value, get('reason' + n).value]);
    download('W02-notes.json', JSON.stringify({format:'w02-notes-1', notes}, null, 2), 'application/json');
    put('msg33', '已要求下載 W02-notes.json。請保留下載時間最新的檔案。');
  });
  get('load33').onchange = async e => {
    const f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    try {
      if (f.size > 1048576) throw new Error();
      const data = JSON.parse(await f.text());
      if (data.format !== 'w02-notes-1' || !Array.isArray(data.notes) ||
        data.notes.length !== modules.length || !data.notes.every((row,i) =>
          Array.isArray(row) && row.length === 3 && row[0] === modules[i] &&
          row.slice(1).every((v,j) => typeof v === 'string' &&
            v.length <= (j ? 4000 : 12) && (j || !/[\r\n]/.test(v))))) throw new Error();
      let count = 0;
      for (const [n,a,b] of data.notes) {
        for (const [key,value] of [['entry',a],['reason',b]]) {
          const field = get(key + n);
          if (!field.value && value) {
            field.value = value;
            if (key === 'entry') put('reply' + n, '');
            count++;
          }
        }
      }
      sync();
      put('msg33','已補 ' + count + ' 欄，原有文字保留。');
    } catch {
      put('msg33','筆記格式不符，沒有更動原有文字。請選本章下載的 W02-notes.json。');
    }
  };
  let second = false;
  get('verdict').onchange = () => {
    put('ruling','請按「查核判斷」。');
    get('retrieve').disabled = true;
  };
  on('decide', () => {
    const v = get('verdict').value;
    if (!v) return put('ruling','請先選出仍可能的版本。');
    if (!second && v === 'A 和 C') {
      get('retrieve').disabled = false;
      put('ruling','正確。B 必暗，A、C 直接量都有可能亮。先別改程式，請調閱末次量測前多做 H 的一批。');
    } else if (!second) {
      put('ruling','再查理論表第一欄。亮過一次就能排除必暗，但能從亮幾次看出中途做過什麼嗎？');
    } else {
      put('ruling', v === 'C'
        ? '相符。第一批有亮，排除 B。第二批有亮，排除 A。只在三種候選內判為 C。請查中途量測和讀檔後的操作紀錄，再決定如何改。'
        : '回到第二欄，把多做 H 以後必暗的版本排除。第一批已經排除的也不再列入。');
    }
  });
  on('retrieve', () => {
    second = true;
    get('retrieve').disabled = true;
    get('verdict').value = '';
    put('later','48 次亮');
    put('proof','兩批各從種子 43 重開');
    put('ruling','請根據兩批證據重新選擇，查核判斷。');
  });
  on('again', () => {
    second = false;
    get('retrieve').disabled = true;
    get('verdict').value = '';
    put('later','尚未調閱');
    put('proof','第一批');
    put('ruling','先判讀第一批。');
  });
  on('copy33', async () => {
    try {
      await navigator.clipboard.writeText(get('brief33').textContent);
      put('copyMsg','已複製，請先核對再交給 AI。');
    } catch {
      const r = document.createRange();
      r.selectNodeContents(get('brief33'));
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      put('copyMsg','已選取範例。按 Ctrl+C 複製。');
    }
  });
  let iteration = 0;
  get('folder').onchange = async e => {
    const run = ++iteration;
    const files = new Map();
    for (const f of e.target.files) {
      files.set(f.webkitRelativePath.split('/').slice(1).join('/'),f);
    }
    e.target.value = '';
    if (!files.size) return;
    const entries = [...siteFiles,'runs.csv','record.md','evidence.png','checkpoint.json','handoff.md'];
    const missing = entries.filter(n => !(files.get(n)?.size > 0));
    const result = [];
    if (missing.length) result.push('缺檔或空檔　' + missing.join('、'));
    if (!files.has('index.html')) result.push('請改選直接放有 index.html 的那一層。');
    const f = files.get('checkpoint.json');
    if (f) {
      try {
        if (f.size > 1048576) throw new Error();
        const obj = JSON.parse(await f.text());
        if (obj.origin) result.push('checkpoint.json 有來源標記。教師示範只供比較，請用自己的程式重新產生進度。');
        if (obj.version !== 'W02-8.38' || JSON.stringify(obj.input) !== '[0.6,-0.8,42]' ||
            JSON.stringify(obj.saved?.amps) !== '[0.6,-0.8]' || obj.saved.step !== 2 ||
            obj.saved.cursor !== 42) throw new Error();
      } catch {
        result.push('進度檔不符指定的反向卡、步驟、亂數狀態或本章版本。請回存檔篇重驗。');
      }
    }
    const hand = files.get('handoff.md');
    if (hand && hand.size) {
      try {
        if (hand.size > 2097152) throw new Error();
        const note = (await hand.text()).replace(/\r\n?/g,'\n');
        const header = note.split(/^## /m)[0];
        if (/教師示範|不可作為學員交件/.test(header)) {
          result.push('handoff.md 是教師示範紀錄。請改用本人副本重新讀回進度並下載。');
        }
        if (/^##\s*尚待補驗\s*$/m.test(note) || /未載入/.test(header)) {
          result.push('handoff.md 仍是待驗草稿。請在同一分頁第二區讀回反向卡 42，再下載交接說明。');
        }
      } catch {
        result.push('交接說明無法讀取，請核對 handoff.md。');
      }
    }
    if (iteration !== run) return;
    get('resultFiles').replaceChildren();
    for (const message of result) {
      const item = document.createElement('li');
      item.textContent = message;
      get('resultFiles').append(item);
    }
    put('filesMsg',result.length ? '仍有項目待補。' :
      '檔案齊全，指定進度值相符。請再用解壓副本重播，核對程式、署名和紀錄。');
  };
})();

'use strict';
const $ = id => document.getElementById(id);
const report = (id,s) => { $(id).textContent=s; };
const raw = 'S03,"續算,第 1 版",42,100,50,45';
const examples = [
  ['acceptSize',[[0,false],[1,true],[1048576,true],[1048577,false],[1.1,false],['1',false]]],
  ['parseRow',[[raw,['S03','續算,第 1 版','42','100','50','45']],
    ['1,"a""b",3,4,,6',['1','a"b','3','4','','6']],
    ['1,"a\nb",3,4,5,6',['1','a\nb','3','4','5','6']],
    ['1,"a,3,4,5,6',null],['1,"ab"x,3,4,5,6',null],['1,2,3,4,5,6,7',null],
    ['1,2,3,4,5',null],['1,a"b,3,4,5,6',null],['1,a\nb,3,4,5,6',null]]],
  ['readCount',[['0',0],[' ',null],[' 44 ',44],['101',null],['2.0',null],['-1',null],['1e2',null],['100',100],[null,null]]]
];
const show = x => JSON.stringify(x);
const pair = a => '[' + a.map(n => Number.isFinite(n) ? Number(n.toPrecision(9)) : String(n)).join(', ') + ']';
let bench = '未測', restored = '未載入';
let assigned = false;
function scoreData() {
  const log=[];
  if ($('testResult')) $('testResult').replaceChildren();
  for (const [name,tests] of examples) {
    let ok=0;
    let note='';
    for (const [input,expected] of tests) {
      try {
        const val=window[name](input,100);
        if (show(val)===show(expected) && !(typeof val==='number'&&!Number.isFinite(val))) ok++;
        else if(!note) note='　輸入 '+show(input)+' 應得 '+show(expected)+'，實得 '+String(show(val));
      } catch(e) { note='　請查函式與括號　'+e.message; }
    }
    const msg=name+'　'+ok+'/'+tests.length+note;
    log.push(msg);
    const p=document.createElement('p');
    p.textContent=name+'　'+ok+'/'+tests.length;
    if (note) {
      const details=document.createElement('details');
      const summary=document.createElement('summary');
      summary.textContent='先寫下這一題的預測，再展開第一筆錯例';
      const difference=document.createElement('span');
      difference.textContent=note.trim();
      details.append(summary,difference);
      p.append(details);
    }
    const guide=document.createElement('a');
    const section={acceptSize:'data',parseRow:'row',readCount:'count'}[name];
    guide.href='#'+section;
    guide.textContent='　看這一題的做法';
    p.append(guide);
    if ($('testResult')) $('testResult').append(p);
  }
  bench=log.join('\n');
};
if ($('runData')) $('runData').onclick=scoreData;
function guard(id,fn) {
  try { report(id,fn()); }
  catch(e) { report(id,'本次未通過。'+e.message); }
}
function requireTrue(test,message) {
  if (!test) throw Error(message);
}
if ($('custom')) $('custom').onclick=()=>guard('customOut',()=>{
  const row=parseRow($('sample').value);
  requireTrue(Array.isArray(row)&&row.length===6,'應讀出六欄，請檢查引號與逗號。');
  const n=Number(row[3]);
  requireTrue(/^[0-9]+$/.test(row[3])&&Number.isSafeInteger(n)&&n>0,'請查回合數。');
  const counts=row.slice(4).map(x=>readCount(x,n));
  requireTrue(counts.every(x=>Number.isInteger(x)&&x>=0&&x<=n),'請查亮格數。');
  return '名稱「'+row[1]+'」，直接讀 '+counts[0]+' 格，另加 H '+counts[1]+' 格。仍須重播核對。';
});
function download(file,content) {
  const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=file;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
function valid(a,b,cursor) {
  requireTrue([a,b].every(Number.isFinite)&&Math.abs(a*a+b*b-1)<1e-9,'兩個振幅必須是數字，平方和應為 1。');
  requireTrue(Number.isInteger(cursor)&&cursor>=0&&cursor<=4294967295,'請查亂數狀態範圍。');
}
function advance(a,b,cursor) {
  const amps=[(a+b)/Math.SQRT2,(a-b)/Math.SQRT2];
  const u=((Math.imul(cursor,1664525)+1013904223)>>>0)/4294967296;
  const p=amps[1]**2;
  return {amps,p,u,bit:Number(u<p)};
}
function compare(packet) {
  requireTrue(['W02-8.23','W02-8.24','W02-8.25','W02-8.26','W02-8.27','W02-8.28','W02-8.29','W02-8.30','W02-8.31','W02-8.32','W02-8.33','W02-8.34','W02-8.35','W02-8.36','W02-8.37','W02-8.38'].includes(packet?.version)&&Array.isArray(packet.input)&&packet.input.length===3,'進度檔版本或輸入欄不符。');
  const [a,b,c]=packet.input;
  valid(a,b,c);
  const s=packet.saved;
  requireTrue(s&&Array.isArray(s.amps)&&s.amps.length===2,'進度檔缺少兩格振幅。');
  const [x,y]=s.amps;
  requireTrue(x===a&&y===b,'振幅不符。存入 '+pair(s.amps)+'，預期 '+pair([a,b])+'。請核對長度和正負號。');
  requireTrue(s.step===2&&s.cursor===c,'應從第二步接手，請檢查 step 與 cursor。');
  const directP=(a-b)**2/2;
  const control=advance(a,b,c);
  const actual=advance(x,y,s.cursor);
  requireTrue(Math.abs(actual.p-directP)<1e-9&&actual.bit===control.bit&&actual.u===control.u,'續算與不中斷結果不同。');
  return '輸入 '+pair([x,y])+'，步驟 '+s.step+'，亂數狀態 '+c+'。新振幅 ('+
    actual.amps.map(z=>z.toFixed(5)).join(', ')+')。亮的機率 '+Number((100*actual.p).toFixed(6))+
    '%，下一個亂數 '+actual.u.toFixed(6)+'，讀到 '+actual.bit+'。與不中斷結果相符。';
}
function compareInput(save) {
  guard('dryOut',()=>{
    const values=['aa','bb','cursor'].map(id=>{
      requireTrue($(id).value.trim()!=='','輸入不可空白。');
      return Number($(id).value);
    });
    valid(...values);
    const packet={version:'W02-8.38',input:values,saved:saveState(...values)};
    const content=JSON.stringify(packet,null,2);
    const result=compare(JSON.parse(content));
    if(save)download('checkpoint.json',content);
    return result+(save?' 已要求下載，請重開檔案驗收。':' 尚未從檔案重開。');
  });
}
if ($('checkpoint')) {
$('example').onchange=()=>{
  if ($('example').value!=='2') {
    $('aa').value='0.6';
    $('bb').value=$('example').value==='1'?'-0.8':'0.8';
  }
  report('dryOut','請再比較。');
};
for(const id of ['aa','bb','cursor']) $(id).oninput=()=>{
  $('example').value='2';
  report('dryOut','輸入已改，請再比較。');
};
$('dry').onclick=()=>compareInput(false);
$('save').onclick=()=>compareInput(true);
$('load').onchange=async()=>{
  const f=$('load').files[0];
  if(!f)return;
  try {
    requireTrue(f.size>0&&f.size<=65536,'請選本頁下載的進度檔。');
    const packet = JSON.parse(await f.text());
    const teacherFile = packet?.origin === '教師示範・修復版';
    restored = (teacherFile ? '教師示範檔。' : '') + '已從檔案重開。' + compare(packet);
    assigned = (!teacherFile || window.teacherRepair38 === true) &&
      packet.version === 'W02-8.38' &&
      JSON.stringify(packet.input) === '[0.6,-0.8,42]';
  } catch(e) { assigned=false; restored='未通過。'+e.message; }
  report('restored',restored);
  $('status').textContent = '';
  if (!assigned && restored.startsWith('教師示範檔。')) {
    $('ready38').textContent = '這是教師示範檔，僅供比較。請用自己的程式重新產生反向卡並讀回。現在匯出的交接說明是待驗草稿。';
  } else $('ready38').textContent = assigned
    ? '本分頁已讀回指定進度檔，反向卡、亂數狀態 42、亮率 98%。請再核對五欄後下載。'
    : '本分頁尚未通過指定進度檔驗證。請回第二區選取本版反向卡，核對亂數狀態 42 和亮率 98%。目前只能下載待驗草稿。';
  $('load').value='';
};
const questions=['重現問題的條件、原因及兩個可能解釋','自己給 AI 的要求、關鍵回覆與修正追問','換題的輸入、預期、實得與採用或退回的依據','操作入口、版本、測試資料、預期結果與限制','接手者的操作、求助原話與尚未完成的項目'];
questions.forEach((q,i)=>{
  const label=document.createElement('label');
  label.textContent=(i+1)+'　'+q;
  const box=document.createElement('textarea');
  box.id='note'+i;
  box.rows=3;
  box.placeholder='未完成請保留待驗';
  const key='w02-838-'+location.pathname+'-'+i;
  try { box.value=localStorage.getItem(key)||''; } catch {}
  box.oninput=()=>{
    try { localStorage.setItem(key,box.value); }
    catch { report('status','本機自動暫存不可用，請下載紀錄。'); }
  };
  label.append(box);
  $('notes').append(label);
});
$('export').onclick=()=>{
  scoreData();
  const lines=['# W02 交接說明　v8.38','先開 index.html。workshop.html 是工作臺。重開 repair.html，選 checkpoint.json，核對下一步和亂數位置。','本次資料測試',bench,'本次進度檔驗證',restored];
  questions.forEach((q,i)=>lines.push('## '+q,$('note'+i).value.trim()||'待驗'));
  if (!assigned) {
    lines.push('## 尚待補驗', '請在第二區讀回本版的反向卡，亂數狀態 42，再下載交接說明。');
  }
  download('handoff.md',lines.join('\n\n')+'\n');
  report('status', assigned ? '已要求下載 handoff.md。請開啟核對並保留先前版本。'
    : '已下載待驗草稿。交件前請到第二區讀回本版反向卡，亂數狀態 42，再下載 handoff.md。');
};

// 逐字分欄示範。每步分開標記本輪消耗的字元和下一個索引。
}
if ($('quotedWalk')) {
const glyphText = '"甲""乙",50';
const walk = [
  [[], '尚未讀取，下一個位置是 0。', '準備讀第一欄。'],
  [[0], '位置 0，下一個位置是 1。', '遇到開頭引號，進入名稱。'],
  [[1], '位置 1，下一個位置是 2。', '抄入甲。目前名稱是甲。'],
  [[2,3], '位置 2 和 3，下一個位置是 4。', '連著兩個引號，只抄一個。目前名稱是甲"。'],
  [[4], '位置 4，下一個位置是 5。', '抄入乙。目前名稱是甲"乙。'],
  [[5], '位置 5，下一個位置是 6。', '下一個字是逗號，這個引號結束名稱。'],
  [[6], '位置 6，下一個位置是 7。', '引號外的逗號結束第一欄，收下甲"乙。'],
  [[7], '位置 7，下一個位置是 8。', '第二欄先抄入 5。'],
  [[8], '位置 8，已讀到結尾。', '抄入 0，收下最後一欄。兩欄分別是甲"乙 和 50。']
];
let cursorStep = 0;
function showGlyphs(step) {
  cursorStep = step;
  const [active,progress,note] = walk[step];
  $('glyphs').replaceChildren();
  [...glyphText].forEach((ch,i)=>{
    const span = document.createElement('span');
    span.textContent = i+'\n'+ch;
    span.className = active.includes(i) ? 'current' : '';
    $('glyphs').append(span);
  });
  $('progressText').textContent = progress;
  report('walkOut',note);
  const inside = step >= 1 && step <= 4;
  const closed = step === 5;
  $('q24').textContent = '還在引號內　quoted　' + (inside ? '是 true' : '否 false');
  $('c24').textContent = '剛離開引號　closed　' + (closed ? '是 true' : '否 false');
  $('held24').textContent = '已收好的欄位　' + (step < 6 ? '尚無' : step === 8 ? '甲"乙　和　50' : '甲"乙');
  for (const [id, on] of [['q24', inside], ['c24', closed]]) {
    $(id).style.fontWeight = on ? '700' : '400';
    $(id).style.backgroundColor = on ? '#ffdaa8' : '';
  }
  $('backChar').disabled = !step;
  $('nextChar').disabled = step === walk.length-1;
}
$('backChar').onclick = ()=>showGlyphs(cursorStep-1);
$('nextChar').onclick = ()=>showGlyphs(cursorStep+1);
$('resetChar').onclick = ()=>showGlyphs(0);
showGlyphs(0);
}

// 一筆紀錄包含兩個振幅、讀出機率及球面座標。電路端點是實數，旋轉途中保留虛部。
function createEvolution(transform,pick,average) {
  const clean = x => Math.abs(x)<1e-12 ? 0 : Math.abs(x-1)<1e-12 ? 1 : x;
  function state(real,im=[0,0]){
    const [a,b]=real,[c,d]=im;
    const size=a*a+b*b+c*c+d*d;
    if(!Number.isFinite(size)||Math.abs(size-1)>1e-8)throw Error('振幅未歸一化，請核對 L11。');
    const p=clean((b*b+d*d)/size);
    const vector=[2*(a*b+c*d)/size,2*(a*d-c*b)/size,1-2*p].map(clean);
    const alpha=Math.atan2(c,a)*180/Math.PI;
    const beta=Math.atan2(d,b)*180/Math.PI;
    const name=p===0?'|0⟩':p===1?'|1⟩':Math.abs(vector[0]-1)<1e-9?'|+⟩':
      Math.abs(vector[0]+1)<1e-9?'|−⟩':'旋轉中';
    return {real,im,p,vector,alpha,beta,name};
  }
  const basisState=b=>state(b?[0,1]:[1,0]);
  const H=q=>state(transform(...q.real));
  // 這條連續路徑的終點正好是 H。量測不套用此插值。
  function turn(from,to,t){
    if(t<=0)return from;
    if(t>=1)return to;
    const c=Math.cos(Math.PI*t/2),s=Math.sin(Math.PI*t/2);
    return state(from.real.map((x,i)=>c*c*x+s*s*to.real[i]),
                 from.real.map((x,i)=>s*c*(x-to.real[i])));
  }
  const gates=(g,extra,repair=false)=>['準備','H',g===2&&!repair?'M':'—',g===0?'—':'H',extra?'H':'—','M'];
  function generator(seed,skip=0){
    let slot=0;
    const draw=()=>{
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      return {u:seed/4294967296,slot:++slot};
    };
    while(skip-->0)draw();
    return draw;
  }
  function trace(g,extra,draw,forced=null,repair=false){
    let q=basisState(0);
    return gates(g,extra,repair).map((gate,i)=>{
      const before=q;
      let measure=null;
      if(gate==='H')q=H(before);
      if(gate==='M'){
        const {u,slot}=draw();
        const fixed=i===2 && forced!==null;
        const bit=fixed?forced:Math.abs(before.p-.5)<1e-10?pick(u):Number(u<before.p);
        if(bit!==0&&bit!==1)throw Error('量測必須傳回數字 0 或 1，請核對 L08。');
        measure={bit,slot,u,fixed,p:before.p};
        q=basisState(bit);
      }
      return {s:i,gate,before,q,measure};
    });
  }
  function batch(seed,extra,n=100,repair=false){
    const draw=generator(seed);
    return [0,1,2].map(g=>Array.from({length:n},()=>trace(g,extra,draw,null,repair)[5].measure.bit));
  }
  // 與批次重播同一順序。前兩條各占 n 格，C 每格保留中途及末次兩個位置。
  function shot(extra,j=1,n=100,forced=null,seed=42){
    const offsets=[j-1,n+j-1,2*n+2*(j-1)];
    return offsets.map((offset,g)=>trace(g,extra,generator(seed,offset),g===2?forced:null));
  }
  function mixture(extra,w=.5){
    const [a,b]=[0,1].map(bit=>trace(2,extra,generator(42),bit)[4].q);
    const p=average(w,a.p,b.p);
    const vector=a.vector.map((v,i)=>clean((1-w)*v+w*b.vector[i]));
    return {a,b,p,vector};
  }
  return {state,turn,shot,trace,gates,batch,mixture};
}

function referenceFigures(){
  const el=id=>document.getElementById(id);
  const {evo,transform}=window.wallLab;
  const H=([a,b])=>transform(a,b);
  const batch=(extra,seed=42)=>evo.batch(seed,extra);

const base=batch(false);
const added=batch(true);
const sum = a => a.reduce((s,v)=>s+v,0);
const tiles=[];
for(const [g,name] of ['A　只做一次 H','B　不中斷','C　存檔後續算'].entries()){
  const box=document.createElement('div');
  box.className='wall';
  const h=document.createElement('h4');
  h.textContent=name;
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 204 204');
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',name+'，一百個像素');
  tiles.push(base[g].map((bit,i)=>{
    const dot=document.createElementNS(ns,'rect');
    const attrs={x:20*(i%10)+4,y:20*Math.floor(i/10)+4,width:16,height:16,rx:2};
    for(const [k,v] of Object.entries(attrs)) dot.setAttribute(k,String(v));
    const desc=document.createElementNS(ns,'title');
    desc.textContent='第 '+(i+1)+' 格，讀到 '+bit;
    dot.append(desc);
    svg.append(dot);
    return dot;
  }));
  const num=document.createElement('b');
  num.id='sum'+g;
  box.append(h,svg,num);
  el('walls').append(box);
}
let pos=100, diff=false, timer=0;
function paint(n){
  pos=n;
  let different=0;
  for(let i=0;i<n;i++) if(base[0][i]!==base[2][i]) different++;
  tiles.forEach((group,g)=>{
    group.forEach((dot,i)=>{
      dot.setAttribute('fill',i>=n?'#1c374b':base[g][i]?'#87ebd4':'#37546c');
      const contrast=diff&&g!==1&&i<n&&base[0][i]!==base[2][i];
      dot.setAttribute('stroke',contrast?'#ffac60':'none');
      dot.setAttribute('stroke-width','2.6');
    });
    el('sum'+g).textContent=sum(base[g].slice(0,n))+' 格';
  });
  el('count').textContent='種子 42　 ·　 '+n+' / 100';
  el('legend').textContent=diff?'橘框標出 '+different+' 格差異，另有 '+(n-different)+' 格相同。':n===100?'A 和 C 都亮了五十格。試著對照兩面牆左上角的第一格。':'第 '+n+' 格　 ·　 A、B、C 依序測試';
}
el('diff').onclick=()=>{
  diff=!diff;
  el('diff').setAttribute('aria-pressed',String(diff));
  el('diff').textContent=diff?'隱藏差異':'標出 A、C 差異';
  paint(pos);
};
el('play').onclick=()=>{
  if(timer){
    clearInterval(timer);
    timer=0;
    el('play').textContent='繼續播放';
    return;
  }
  if(pos===100) paint(0);
  el('play').textContent='暫停';
  timer=setInterval(()=>{
    paint(pos+1);
    if(pos===100){
      clearInterval(timer);
      timer=0;
      el('play').textContent='逐格重播';
    }
  },52);
};
paint(100);
// 與圖 2.1 共用相同的三列讀值。下方縮圖讓學員留在程式旁看重播。
window.replayTrial7=(box,rows,key,caption)=>{
  clearInterval(timer);
  timer=0;
  el('play').textContent='逐格重播';
  diff=false;
  el('diff').textContent='標出 A、C 差異';
  el('diff').setAttribute('aria-pressed','false');
  const ns='http://www.w3.org/2000/svg';
  const dots=[];
  const totals=[];
  box.replaceChildren();
  rows.forEach((bits,g)=>{
    const tile=document.createElementNS(ns,'svg');
    tile.setAttribute('viewBox','0 0 204 204');
    tile.setAttribute('role','img');
    tile.setAttribute('aria-label','ABC'[g]+' 試跑重播');
    const group=document.createElement('div');
    const label=document.createElement('span');
    totals.push(label);
    dots.push(bits.map((bit,i)=>{
      const dot=tiles[g][i].cloneNode(false);
      dot.setAttribute('stroke','none');
      dot.setAttribute('fill','#1c374b');
      tile.append(dot);
      return dot;
    }));
    group.append(tile,label);
    box.append(group);
  });
  el('trial7').textContent=key+' 試跑預覽　'+caption;
  el('back7').href='#ai'+key;
  el('back7').textContent='回 '+key+' 貼上區';
  let n=0;
  const step=()=>{
    paint(n);
    rows.forEach((bits,g)=>{
      for (let j=0;j<n;j++) {
        const color=bits[j]?'#87ebd4':'#37546c';
        for(const tile of [dots[g][j],tiles[g][j]]){
          tile.setAttribute('fill',color);
          tile.setAttribute('stroke',n<100 && j===n-1?'#ffc15e':'none');
        }
      }
      totals[g].textContent='ABC'[g]+'　'+sum(bits.slice(0,n))+' 格';
    });
    box.dataset.position=String(n);
    if(n===100){
      clearInterval(timer);
      timer=0;
      el('play').textContent='逐格重播';
    }
    n++;
  };
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)n=100;
  step();
  if(n<=100){
    el('play').textContent='暫停';
    timer=setInterval(step,32);
  }
};

const stages=[
  ['(1/√2, 1/√2)','(1/√2, 1/√2)','相同起點，先做相同的一次 H。兩個版本現在都能原樣繼續運算。'],
  ['(0, 1)','(1/√2, 1/√2)','第一種存法為了只存一個位元，先量了一次。此例量到 1，便從一態還原。第二種存法把兩個振幅都交回模擬器。'],
  ['(1/√2, −1/√2)','(1, 0)','第二個 H 收到的輸入不同。只存讀值有一半機會亮，完整保存振幅則必暗。若第一種存法中途量到 0，最後亮燈的機率也仍為一半。']
];
function statePlot(id,pair){
  const v=el(id);
  const ns='http://www.w3.org/2000/svg';
  v.replaceChildren();
  v.setAttribute('aria-label',pair.map((a,k)=>'讀到 '+k+' 的機率 '+Math.round(100*a*a)+'%').join('，'));
  const add=(tag,attrs,words)=>{
    const e=document.createElementNS(ns,tag);
    for(const [k,val] of Object.entries(attrs)) e.setAttribute(k,String(val));
    if(words) e.textContent=words;
    v.append(e);
  };
  pair.forEach((a,k)=>{
    const x=74+152*k;
    add('circle',{cx:x,cy:48,r:38,fill:'white',stroke:'#244257','stroke-width':1.2});
    add('circle',{cx:x,cy:48,r:38*Math.abs(a),fill:'#7cd5c6'});
    if(a){
      add('line',{x1:x,y1:48,x2:x,y2:48-Math.sign(a)*36,stroke:'#162a48','stroke-width':2.4});
      add('circle',{cx:x,cy:48,r:2.6,fill:'#162a48'});
    }
    add('text',{x:x,y:110,'text-anchor':'middle','font-size':14,fill:'#162a48'},'讀到 '+k+'　'+Math.round(a*a*100)+'%');
  });
}
function stage(n){
  const plus=H([1,0]);
  statePlot('qLoss',[plus,[0,1],H([0,1])][n]);
  statePlot('qKeep',[plus,plus,[1,0]][n]);
  const [a,b,t]=stages[n];
  el('loss').textContent=a;
  el('keep').textContent=b;
  el('explain').textContent=t;
  [...el('steps').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===n)));
}
[...el('steps').children].forEach((btn,i)=>btn.onclick=()=>stage(i));
stage(0);
for(let i=0;i<3;i++){
  const group=document.createElement('div');
  group.className='barpair';
  group.innerHTML='<b>'+('ABC'[i])+'</b>';
  ['原電路','多做 H'].forEach((name,j)=>{
    const lab=document.createElement('span');
    lab.textContent=name;
    const track=document.createElement('div');
    track.className='track';
    const fill=document.createElement('i');
    fill.className=j?'next':'';
    track.append(fill);
    group.append(lab,track,document.createElement('output'));
  });
  el('bars').append(group);
}
function chart(actual){
  el('actual').setAttribute('aria-pressed',String(actual));
  el('theory').setAttribute('aria-pressed',String(!actual));
  const predicted=[false,true].map(mode=>{
    const [a,b]=evo.shot(mode);
    return [a[4].q.p,b[4].q.p,evo.mixture(mode).p];
  });
  const data=actual?base.flatMap((row,i)=>[sum(row),sum(added[i])]):
    [0,1,2].flatMap(g=>predicted.map(p=>Math.round(p[g]*100)));
  document.querySelectorAll('.track i').forEach((e,i)=>e.style.width=data[i]+'%');
  document.querySelectorAll('.barpair output').forEach((e,i)=>e.textContent=data[i]+(actual?' 格':'%'));
  el('bartext').textContent=actual?'多做 H 後，A 亮 0 格，C 亮 45 格。若要排除理想的 A，看見 1 格亮就已足夠。':'多做 H 後，A 從一半變成零。C 仍是一半。這一次換的是讀法。';
}
el('theory').onclick=()=>chart(false);
el('actual').onclick=()=>chart(true);
chart(false);
}

'use strict';
function workshop() {
  const $ = id => document.getElementById(id);
  const text = (id, msg) => { $(id).textContent = msg; };
  const tell = (id, msg, ok = true) => {
    text(id, msg);
    $(id).classList.toggle('bad', !ok);
  };
  const demo = window.SHOWCASE === true;
  const who = demo ? '講師' : '本人';
  if (demo) text('purpose','這是講師的完整示範。跟做請按「下載課堂起始網站 ZIP」，解壓後開啟自己的 workshop.html。從此處開始的操作都在自己的網頁進行。');
  const names = ['L07','L08','L09','L10','L11','L12'];
  const examples = [
    (ones, rounds) => rounds === 0 ? null : ones / rounds,
    u => Number.isFinite(u) && u >= 0 && u < 1 ? Number(u < .5) : null,
    bit => bit === 0 ? 1 : bit === 1 ? -1 : null,
    (w,a,b) => [w,a,b].every(x => Number.isFinite(x) && x >= 0 && x <= 1)
      ? a*(1-w)+b*w : null,
    (a,b) => [(a+b)/Math.SQRT2, (a-b)/Math.SQRT2],
    (send, read) => (send === 'Z' || send === 'X') && send === read
  ];
  const cases = [
    [[0,0],[0,10],[3,4],[1,1],[47,100]],
    [[0], [0.499], [0.5], [0.95], [-0.1], [1], ["0.1"], [null]],
    [[0], [1], [2], [-1], ["1"], [null], [0.5]],
    [[0.25, 0.5, 0.5], [0.25, 0, 1], [0.75, 1, 0], [0, 0.3, 0.7], [1, 0.1, 0.9], [0.5, 0.4, 0.6], [1.2, 0.1, 0.5], [0.5, 1.1, 0], [0.1, 0, null], ["0", 1, 0]],
    [[1,0],[0,1],[0.6,-0.8],[-0.8,0.6],[0.3,0.4]],
    [['X','X'],['Z','Z'],['X','Z'],['Z','X'],['',''],['Y','Y'],['Z','']]
  ];
  const ok = (a,b) => Array.isArray(b)
    ? Array.isArray(a) && a.length === b.length && a.every((x,i)=>typeof x==='number' && Math.abs(x-b[i]) < 1e-9)
    : Object.is(a,b);
  window.courseCases = {};
  names.forEach((name,i)=>{
    window.courseCases[name]=cases[i].map(args=>[args,examples[i](...args)]);
  });
  const sources = [window.L07,window.L08,window.L09,window.L10,window.L11,window.L12];
  const complete = [];
  const fn = examples.map((reference,i)=>{
    let passed = 0;
    let issue = '';
    const f = sources[i];
    for (const args of cases[i]) {
      const expected = reference(...args);
      try {
        if (typeof f !== 'function') throw Error('找不到函式，請檢查 model.js 的檔名、括號和語法。');
        const value = f(...args);
        if (ok(value,expected)) passed++;
        else if (!issue) issue = names[i]+'('+args.map(x=>JSON.stringify(x)).join(', ')+
          ') 應得 '+JSON.stringify(expected)+'，收到 '+String(value)+'。';
      } catch(e) {
        if (!issue) issue = e.message;
      }
    }
    const done = passed === cases[i].length;
    complete.push(done);
    $('go'+i).textContent+=(done?' ✓':' · 待接');
    tell('state'+i, (done ? who+'檔案' : '示範代算')+'　'+passed+'/'+cases[i].length+
      (done ? '　model.js 已接上本頁。' : '　'+issue), done);
    return done ? f : reference;
  });
  const [sizeOK, splitHere, whole] = [
    size => Number.isInteger(size) && size > 0 && size <= 1048576,
    (comma, quoted) => comma && !quoted,
    value => typeof value === 'string' && /^[0-9]+$/.test(value.trim()) &&
      Number.isSafeInteger(Number(value)) ? Number(value) : null,
  ];
  const [rate,pick,axis,average,transform,keep] = fn;
  const evo=createEvolution(transform,pick,average);
  window.wallLab = {pick,axis,average,transform,complete,who,evo};
  const count = complete.filter(Boolean).length;
  const signature = window.WALL_NAME || '尚未命名';
  const tag = location.href.split('#')[0].split('?')[0];
  text('url',tag);
  try { text('url',decodeURI(tag)); } catch {}
  text('owner',signature);
  text('nameTag',signature);
  text('progress',who+'函式 '+count+'/6');
  tell('scope', count===6 ? (demo?'講師範例已載入。你的起始網站會顯示本人函式 0/6。':'六支本人函式已載入。還要驗收操作與重開。') :
    '尚由示範代算　'+names.filter((_,i)=>!complete[i]).join('、')+'。可以繼續上課，代算不列入本人完成。',count===6);
  const allReady = count===6;
  const storeKey = 'two50-v3:'+tag;
  const get = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(storeKey+key)) ?? fallback; }
    catch { return fallback; }
  };
  function save(key,value){
    try { localStorage.setItem(storeKey+key,JSON.stringify(value));return true; }
    catch {return false;}
  }
  const fields = [...document.querySelectorAll('[data-note]')];
  const prior = get('journal', {});
  const snapshot = {};
  const unsaved = new Set();

  // 每一欄獨立保存。舊資料只用來初始化尚未分開存過的欄位。
  function refreshNotes() {
    for (const item of fields) {
      if (unsaved.has(item.id)) continue;
      const value = get('entry:' + item.id, prior[item.id] || '');
      if (typeof value !== 'string' || value === snapshot[item.id]) continue;
      item.value = value;
      snapshot[item.id] = value;
    }
  }
  function storeNote(item) {
    const key = 'entry:' + item.id;
    const current = get(key, prior[item.id] || '');
    if (current !== snapshot[item.id] && current !== item.value) {
      unsaved.add(item.id);
      tell('autosave', '同一欄另有新稿，請先下載本頁紀錄再比對。', false);
      return false;
    }
    const ok = save(key, item.value);
    if (ok) {
      unsaved.delete(item.id);
      snapshot[item.id] = item.value;
    } else {
      unsaved.add(item.id);
    }
    return ok;
  }
  refreshNotes();
  window.addEventListener('storage', event => {
    if (event.key && event.key.startsWith(storeKey + 'entry:')) refreshNotes();
  });
  window.addEventListener('focus', refreshNotes);
  window.addEventListener('pageshow', refreshNotes);
  for (const item of fields) {
    item.oninput = () => {
      const ok = storeNote(item);
      if (ok && !unsaved.size) tell('autosave', '本機已記錄', true);
      else tell('autosave', '有欄位未同步，先下載本頁紀錄再核對。', false);
    };
  }
  function download(name, data, mime='text/plain;charset=utf-8'){
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([data],{type:mime}));
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),8000);
  }
  for (const b of document.querySelectorAll('[data-copy]')) {
    const node = $(b.dataset.copy);
    const notice = document.createElement('span');
    notice.className = 'copyNotice85';
    notice.setAttribute('role', 'status');
    b.after(notice);
    let revision = 0;
    const invalidate = () => {
      revision++;
      notice.textContent = '';
    };
    const watch = new MutationObserver(invalidate);
    watch.observe(node, {childList:true, subtree:true, characterData:true});
    b.onclick = async () => {
      invalidate();
      const current = revision;
      const text = node.textContent;
      try {
        await navigator.clipboard.writeText(text);
        if (current === revision && node.textContent === text) {
          notice.textContent = '已複製這一版';
        }
      } catch {
        if (current !== revision || node.textContent !== text) return;
        const range = document.createRange();
        range.selectNodeContents(node);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
        notice.textContent = '已選取，請按 Ctrl+C';
      }
    };
  }
  const cbt = document.querySelectorAll('[data-check]');
  for(const b of cbt){
    b.onclick=()=>{
      const i=Number(b.dataset.check);
      location.hash='lab'+i;
      location.reload();
    };
  }
  if (location.hash && document.getElementById(location.hash.slice(1))) {
    requestAnimationFrame(()=>$(location.hash.slice(1)).scrollIntoView());
  }

  function rng(seed){
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed/4294967296;
    };
  }
  function run(seed,extra,n=100,repair=false){
    return evo.batch(seed,extra,n,repair);
  }
  const sum=a=>a.reduce((t,x)=>t+x,0);
  const modeNames=['直接','加 H'];
  function setRatio(){
    const n=Number($('rounds').value);
    const k=sum(run(42,false)[0].slice(0,n));
    const r=rate(k,n);
    text('ratio',n+' 回合，亮 '+k+' 格。'+(r===null?'尚無比例。':'比例 '+(100*r).toFixed(1)+'%。'));
  }
  $('rounds').oninput=setRatio;
  setRatio();
  function series(){
    const rg=run(42,false,100)[2], lg=run(42,false,1000)[2].slice(0,100);
    const ns=Number($('cut').value);
    const shape=arr=>{
      let s=0;
      return 'M50 246 '+arr.map((bit,i)=>{
        s+=bit;
        return 'L'+(50+6*(i+1))+' '+(246-s*3.8);
      }).join(' ');
    };
    $('shortPath').setAttribute('d',shape(rg));
    $('longPath').setAttribute('d',shape(lg));
    const x=50+6*ns;
    $('mark').setAttribute('x1',x);
    $('mark').setAttribute('x2',x);
    text('curveVal','C 的前 '+ns+' 次　每組 100 回合亮 '+sum(rg.slice(0,ns))+
      ' 格　／　每組 1,000 回合亮 '+sum(lg.slice(0,ns))+' 格。');
  }
  $('cut').oninput=series;
  series();
  const header='take,title,seed,rounds,ones,extra_ones';
  const ids=['S01','S02','S03'];
  const titles=['一次 H','連做兩次 H','續算,第 1 版'];
  function buildCSV(seed){
    const a=run(seed,false).map(sum), b=run(seed,true).map(sum);
    return [header,...ids.map((id,i)=>[id,'"'+titles[i]+'"',seed,100,a[i],b[i]].join(','))].join('\r\n');
  }
  function parse(source){
    const input=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const rows=[];
    let row=[], field='', quoted=false, after=false;
    const fail=reason=>{throw Error('第 '+(rows.length+1)+' 筆（含表頭）第 '+(row.length+1)+' 欄，'+reason);};
    const push=()=>{row.push(field);field='';after=false;};
    const end=()=>{push();rows.push(row);row=[];};
    for(let i=0;i<input.length;i++){
      const ch=input[i];
      if(quoted && ch==='"' && input[i+1]==='"'){field+='"';i++;continue;}
      if(quoted && ch==='"'){quoted=false;after=true;continue;}
      if(splitHere(ch===',',quoted)){push();continue;}
      if(!quoted && ch==='\n'){end();continue;}
      if(after) fail('閉引號後只接受逗號或換列。');
      if(ch==='"' && !quoted){
        if(field)fail('引號應位於欄位開頭。');
        quoted=true;
      } else field+=ch;
    }
    if(quoted)fail('引號未閉合。');
    if(input && !input.endsWith('\n'))end();
    return rows;
  }
  function validate(src){
    if(!sizeOK(new Blob([src]).size)) throw Error('只接受 1 至 1,048,576 位元組。');
    const rows=parse(src);
    if(!rows[0] || rows[0].length!==6 || rows[0].join(',')!==header)throw Error('表頭應依序為 '+header);
    if(rows.length!==4)throw Error('表頭後應恰有三筆資料。');
    const seen=new Map();
    for(const [i,row] of rows.slice(1).entries()){
      const bad=m=>{throw Error('第 '+(i+2)+' 筆（含表頭）'+m);};
      if(row.length!==6)bad('應為六欄，實得 '+row.length+' 欄。');
      const [id,title]=row;
      if(!ids.includes(id)||seen.has(id))bad('代號未知或重複。');
      if(!title.trim())bad('名稱不可空白。');
      const nums=row.slice(2).map((raw,j)=>{
        const v=whole(raw);
        if(v===null) bad('欄 '+header.split(',')[j+2]+' 必須填非負整數。');
        return v;
      });
      const [seed,n,a,b]=nums;
      if(seed>4294967295)bad('種子超過 32 位元。');
      if(n!==100)bad('rounds 應為 100。');
      if(a>n||b>n)bad('亮格數不可超過回合數。');
      if(i && seed!==whole(rows[1][2]))bad('種子與第一筆不同。');
      seen.set(id,{id,title,seed,n,values:[a,b],source:i+2});
    }
    return ids.map(id=>seen.get(id));
  }
  // 由電路性質獨立預測，不讀檔內次數，也不呼叫 transform。
  function predict(seed,extra){
    const draw=rng(seed);
    const bit=()=>Number(draw()<0.5);
    return ids.map((_,i)=>{
      let lights=0;
      for(let j=0;j<100;j++){
        const middle=i===2 ? bit() : null;
        const final=bit();
        lights+=(extra?[0,final,middle]:[final,0,final])[i];
      }
      return lights;
    });
  }
  function evaluate(input){
    const rows=validate(input);
    const expected=[false,true].map(e=>predict(rows[0].seed,e));
    const table=[],problems=[];
    let good=0;
    for(const [i,row] of rows.entries()){
      const cells=[row.id+' · '+row.title];
      row.values.forEach((stored,k)=>{
        const e=expected[k][i];
        const delta=stored-e;
        if(!delta)good++;
        else problems.push('第 '+(row.source-1)+' 筆資料（含表頭第 '+row.source+' 筆）'+row.id+'／'+(k?'extra_ones':'ones')+' 差 '+delta);
        cells.push(stored+' / '+e+(delta?'　×':'　✓'));
      });
      table.push(cells);
    }
    return {table,good,problems};
  }
  function table(id,rows){
    const body=$(id);
    body.replaceChildren();
    for(const row of rows){
      const tr=body.insertRow();
      for(const item of row){
        const td=tr.insertCell();
        td.textContent=String(item);
        if(td.textContent.includes('×'))td.className='bad';
      }
    }
  }
  for (const b of document.querySelectorAll('.move')){
    b.onclick=()=>{
      b.parentElement.after($('csvLab'));
      $('csvLab').scrollIntoView();
    };
  }
  const snippet='"續算,第 1 版",50';
  $('naive').onclick=()=>text('segments','切成三段　'+JSON.stringify(snippet.split(',')));
  $('careful').onclick=()=>text('segments','正確兩欄　'+JSON.stringify(parse(snippet)[0]));
  if (window.SHOWCASE) $('startDownload').hidden = false;
  const orig=buildCSV(42);
  const draft=$('draft');
  let valid=orig;
  let ticket=0;
  function candidate(source,label){
    ticket++;
    draft.value=source;
    text('fileName',label);
    preview();
  }
  function preview(){
    table('values',[]);
    tell('verdict','這是待核對的副本，上一批有效資料仍保留。');
    try{
      const rows=parse(draft.value);
      table('columns',rows.slice(0,5).map(r=>[r.length,...r.slice(0,6).map(x=>x.slice(0,110))]));
      text('parserMsg','解析出 '+rows.length+' 筆（含表頭）。名稱中的換行保留在同一欄。');
    }catch(e){table('columns',[]);text('parserMsg',e.message);}
    save('draft',draft.value);
  }
  function inspect(commit=true){
    try{
      const v=evaluate(draft.value);
      table('values',v.table);
      const success=v.good===6;
      if(success && commit){
        valid=draft.value;
        const saved=save('valid',valid);
        text('last','上次有效種子 '+validate(valid)[0].seed+(saved?'，已保存於此網址。':'，本次僅暫存，請下載。'));
      }
      tell('verdict','格式合格　重播 '+v.good+'/6　'+(success?'六組吻合。':v.problems.join('、')+'。保留上次有效批次。'),success);
    }catch(e){
      table('values',[]);
      tell('verdict','拒絕更新。'+e.message+' 上次有效資料不變。',false);
    }
  }

  const variants={
    before:orig.replace('續算,第 1 版','續算'),base:orig,other:buildCSV(43),reverse:orig.split('\r\n').slice(0,1).concat(orig.split('\r\n').slice(1).reverse()).join('\r\n'),
    comma:orig.replace('"續算,第 1 版"','"續算,第 ""1""\n版"'),
    missing:orig.replace('"續算,第 1 版"','"續算,第 1 版'),
    zero:orig.replace(',100,0,45',',100,,45'),
    repeat:orig.replace('S03','S02'),
    limit:orig.replace(/45$/,'101'),
    fake:orig.replace(/45$/,'44'),
    rounds:orig.replace(',100,50,45',',99,50,45')
  };
  for(const b of document.querySelectorAll('[data-csv]'))b.onclick=()=>{
    candidate(variants[b.dataset.csv],b.textContent+'（副本）');
    inspect();
  };
  const previous=get('valid',orig);
  try{if(evaluate(previous).good===6)valid=previous;}catch{}
  text('last','上次有效種子 '+validate(valid)[0].seed+'。');
  const initial=get('draft',valid);
  candidate(typeof initial==='string'?initial:valid,'工作副本');
  draft.oninput=()=>{ticket++;text('fileName','手動編輯的副本');preview();};
  $('checkCsv').onclick=()=>inspect();
  $('restore').onclick=()=>{candidate(valid,'已還原');inspect();};
  $('getSample').onclick=()=>download('runs.csv',orig,'text/csv;charset=utf-8');
  $('importCsv').onchange=async function(){
    const file=this.files[0];
    if(!file)return;
    this.value='';
    const current=++ticket;
    try{
      if(!sizeOK(file.size))throw Error('接受範圍為 1 至 1,048,576 位元組。');
      const body=await file.text();
      if(current!==ticket)return;
      candidate(body,file.name+'　'+file.size+' 位元組');
      inspect();
    }catch(e){if(current===ticket)tell('fileName','無法讀取 '+file.name+'。'+e.message+' 保留原稿。',false);}
  };
  $('importCsv').oncancel=()=>text('fileName','已取消，沒有更換副本。');
  const tests=[
    ['簡單兩欄',()=>parse('a,b')[0].length===2],
    ['逗號',()=>parse('"a,b",c')[0][0]==='a,b'],
    ['跳脫引號',()=>parse('"a""b",c')[0][0]==='a"b'],
    ['跨行',()=>parse('"a\nb",c').length===1],
    ['末欄空白',()=>parse('a,')[0][1]===''],
    ['缺閉引號',()=>reject(()=>parse('"a,b'))],
    ['三筆原檔',()=>evaluate(orig).good===6],
    ['倒序',()=>evaluate(variants.reverse).good===6],
    ['換種子',()=>evaluate(variants.other).good===6],
    ['缺零',()=>reject(()=>validate(variants.zero))],
    ['重複代號',()=>reject(()=>validate(variants.repeat))],
    ['超過上限',()=>reject(()=>validate(variants.limit))],
    ['回合不同',()=>reject(()=>validate(variants.rounds))],
    ['第七欄',()=>reject(()=>validate(orig+',0'))],
    ['小數',()=>reject(()=>validate(orig.replace(/45$/,'44.5')))],
    ['44 合法但不符',()=>evaluate(variants.fake).good===5]
  ];
  function reject(f){try{f();return false;}catch{return true;}}
  $('regress').onclick=()=>{
    const scores=tests.map(([name,f])=>{try{return [name,!!f()];}catch{return [name,false];}});
    const score=scores.filter(x=>x[1]).length;
    text('regout',score+'/16　'+'內建 CSV 工具'+
      '\n'+scores.map(([n,p])=>(p?'✓ ':'× ')+n).join('　'));
  };

  const probs=[2**(-100)];
  for(let i=1;i<=100;i++) probs.push(probs[i-1]*(101-i)/i);
  const svgNS='http://www.w3.org/2000/svg';
  const bars=probs.map((v,i)=>{
    const x=55+i*5.94;
    const bar=document.createElementNS(svgNS,'rect');
    for(const [k,a] of Object.entries({x:x-2.5,y:166-v*1800,width:5,height:v*1800})){
      bar.setAttribute(k,a);
    }
    $('probBars').append(bar);
    if(i%10===0){
      const tick=document.createElementNS(svgNS,'text');
      tick.setAttribute('x',x);
      tick.setAttribute('y',187);
      tick.setAttribute('text-anchor','middle');
      tick.setAttribute('font-size','13');
      tick.textContent=i;
      $('probBars').append(tick);
    }
    return bar;
  });
  $('kPick').oninput=()=>{
    const k=Number($('kPick').value);
    bars.forEach((bar,i)=>bar.setAttribute('fill',i===k?'#b95219':'#006c69'));
    const prob=probs[k]*100;
    text('kRead','恰好 '+k+' 格　'+(prob<0.001?prob.toExponential(3):prob.toFixed(3))+'%');
  };
  $('kPick').oninput();
  for(const [id,n] of [['emptyFile',0],['bigFile',1048577]]){
    $(id).onclick=async()=>{
      const before=draft.value;
      const parcel=new DataTransfer();
      parcel.items.add(new File([new Uint8Array(n)],id+'.csv'));
      $('importCsv').files=parcel.files;
      await $('importCsv').onchange();
      text('capResult',$('fileName').textContent+(before===draft.value?' 原文未變。':' 原文已改變。'));
    };
  }
  function cellTest(){
    const s=$('cell').value;
    const v=whole(s);
    table('cellResult',[[JSON.stringify(s),String(Number(s)),String(v),
      v===null?'無法比較':v<=100?'範圍內':'超過 100']]);
  }
  $('cell').oninput=cellTest;
  for(const b of document.querySelectorAll('[data-cell]')){
    b.onclick=()=>{
      $('cell').value=b.dataset.cell;
      cellTest();
    };
  }
  cellTest();
  // §2.5.5 用不同的引擎計算機率。光牆與兩個引擎各自重設亂數。
  function engineBatch(evaluate, engine, seed, extra, reserve) {
    const draw = rng(seed);
    function sample(p) {
      if (![0, 0.5, 1].includes(p)) throw Error("不符本題的量測機率 " + p);
      if (!reserve && (p === 0 || p === 1)) return p;
      return Number(draw() < p);
    }
    // 電路 0、1、2 依序是 A、B、C。C 中途讀值後由該結果重新準備。
    return [0, 1, 2].map(i => Array.from({length:100}, () => {
      let start = 0;
      if (i === 2) start = sample(evaluate(engine, 0, 1));
      const hCount = (i === 1 ? 2 : 1) + Number(extra);
      return sample(evaluate(engine, start, hCount));
    }));
  }
  async function compareLab() {
    const seed = Number($('seed').value);
    const reserve = $('slots').checked;
    const controls = ['seed','slots','engineRun'].map(id => $(id));
    controls.forEach(el => el.disabled = true);
    table('engineRows', []);
    text('engineMsg', '兩套引擎正在逐格驗算…');
    try {
      const evaluate = await W02Lab.load();
      const names = W02Lab.engines;
      const totals = names.map(() => 0);
      const differences = names.map(() => 0);
      const rows = [];
      for (const extra of [false, true]) {
        const wall = run(seed, extra);
        const checks = names.map(name => engineBatch(evaluate, name, seed, extra, reserve));
        wall.forEach((series, i) => {
          const row = ['ABC'[i], modeNames[Number(extra)], sum(series)];
          checks.forEach((batch, k) => {
            const ones = sum(batch[i]);
            const diff = batch[i].filter((x, j) => x !== series[j]).length;
            totals[k] += Number(ones === sum(series));
            differences[k] += diff;
            row.push(ones, diff);
          });
          rows.push(row);
        });
      }
      table('engineRows', rows);
      const summary = names.map((name, k) => name + ' 總數吻合 ' + totals[k] +
        '/6，逐次吻合 ' + (600 - differences[k]) + '/600。').join(' ');
      tell('engineMsg', '種子 ' + seed + '　' + summary +
        (reserve ? ' 每次量測預留同一位置。' : ' 對照組在確定結果時略過亂數。') +
        (complete[4] ? ' 使用' + who + ' L11。' : ' L11 由教材代算。'),
        differences.every(n => n === 0));
    } catch (e) {
      table('engineRows', []);
      tell('engineMsg', '雙引擎驗算失敗。請確認 lab 資料夾完整。' + e.message, false);
    } finally {
      controls.forEach(el => el.disabled = false);
    }
  }
  $('engineRun').onclick = compareLab;
  $('seed').onchange=$('slots').onchange=()=>{
    table('engineRows',[]);
    text('engineMsg','條件已變更，請按「交叉驗算」。');
  };

  function phase(){
    const deg=Number($('angle').value);
    const f=deg*Math.PI/180;
    const d=Math.cos(f),y=Math.sin(f);
    const p0=0.5-0.48*d;
    const x=178+97*(0.8660254*d-0.5*y), v=177-30*(0.5*d+0.8660254*y);
    $('qubitRay').setAttribute('x2',x);
    $('qubitRay').setAttribute('y2',v);
    $('phaseDot').setAttribute('cx',x);
    $('phaseDot').setAttribute('cy',v);
    $('pAfter').setAttribute('width',p0*210);
    text('phaseDeg','相對相位 '+deg+'°');
    text('pLabel',(100*p0).toFixed(1)+'%');
  }
  $('angle').oninput=phase;
  phase();
  $('resume').onclick=()=>{
    let cursor=42;
    function next(){
      cursor=(Math.imul(1664525,cursor)+1013904223)>>>0;
      return cursor/4294967296;
    }
    // 原批先跑 A、B，每列各取用一百個位置。
    for(let j=0;j<200;j++)next();
    let broken=0, fixed=0;
    for(let i=0;i<100;i++){
      const first=transform(1,0);
      const slot=next();
      const b=Number(slot<first[1]**2);
      const restored=transform(1-b,b);
      const checkpoint=JSON.stringify({amplitudes:first,step:2,cursor});
      const second=next();
      broken+=Number(second<restored[1]**2);
      const loaded=JSON.parse(checkpoint);
      const actual=loaded.step===2 ? transform(...loaded.amplitudes) : loaded.amplitudes;
      const replayDraw=rng(loaded.cursor);
      if (replayDraw()!==second)throw Error('亂數位置未接回');
      fixed+=Number(second<actual[1]**2);
    }
    text('repairOut','原批 C，種子 42。只存讀值亮 '+broken+' 格，保存兩個振幅亮 '+fixed+
      ' 格。這次兩條路共用同一個末次亂數，原來的 C 完整保留。');
  };
  const eight=[];
  for(const bit of [0,1])for(const send of ['Z','X'])for(const read of ['Z','X']){
    const prob=send===read?bit:0.5;
    eight.push([eight.length+1,bit,send,read,prob*100+'%',keep(send,read)?'保留':'捨棄']);
  }
  function screen(reveal){
    table('bases',eight.map(row=>reveal?row:row.slice(0,4).concat(['？','？'])));
    text('baseMsg',reveal?'同基底保留第 '+eight.filter(r=>r[5]==='保留').map(r=>r[0]).join('、')+
      ' 列。'+(complete[5]?who+' L12 已接上。':'目前採示範規則。'):'先預測第七、第八列，再揭曉。');
  }
  screen(false);
  $('reveal').onclick=()=>screen(true);
  $('hide').onclick=()=>screen(false);
  $('try8').onclick=()=>{
    if (!$('random8').value || !$('random8').checkValidity()) return tell('events','請輸入 0 到 4294967295 的整數。',false);
    const start=Number($('random8').value);
    const draw=rng(start);
    const pick=()=>draw()<0.5?'Z':'X';
    const pairs=Array.from({length:8},()=>[pick(),pick()]);
    const hits=pairs.filter(pair=>keep(...pair)).length;
    text('events',pairs.map(a=>a.join('')).join('　')+'　保留 '+hits+'/8。這是八次獨立選擇。');
    $('random8').value=(start+1)>>>0;
  };
  for(const [id,n] of [['qa',1],['qb',2]]){
    $(id).onclick=()=>{
      const lines=['OPENQASM 2.0;','include "qelib1.inc";','qreg q[1];','creg c[1];'];
      for(let i=0;i<n;i++)lines.push('h q[0];');
      lines.push('measure q[0] -> c[0];');
      download('qwall-'+(n===1?'A':'B')+'.qasm',lines.join('\n')+'\n');
    };
  }
  const noteLabels=['預測和反例','中途與末次量測','H 旋轉與兩種讀法','混合與重播','實作修復','保留規則'];
  $('exportRuns').onclick=()=>{
    const msg=evaluate(orig);
    if(msg.good!==6)return tell('packmsg','目前重算不吻合，先檢查 L11。',false);
    download('runs.csv',orig,'text/csv;charset=utf-8');
    text('packmsg','已要求下載原批 runs.csv。種子 42，含表頭共四筆。');
  };
  // 八個自由文字欄位各用足夠長的 Markdown 圍欄。讀回時不切割欄內的標題。
  function noteBlock(value) {
    const text = value.replace(/\r\n?/g, '\n');
    const width = (text.match(/~+/g) || []).reduce((n, run) => Math.max(n, run.length + 1), 3);
    const fence = '~'.repeat(width);
    return fence + 'text\n' + text + '\n' + fence;
  }

  function readVersion7(source) {
    const notes = [];
    const lines = source.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const m = /^(~{3,})text$/.exec(lines[i]);
      if (!m) continue;
      const end = lines.indexOf(m[1], i + 1);
      if (end < 0) return null;
      notes.push(lines.slice(i + 1, end).join('\n'));
      i = end;
    }
    return notes.length === 8 ? notes : null;
  }

  // v3–v6 沒有圍欄。只把正式欄名視為邊界，保留其餘 ## 標題。
  function readLegacy(source) {
    const heads = /(?:^|\n)## (L(?:07|08|09|10|11|12)　[^\n]*|(?:本人|講師)實測|八種條件|AI 協作與依據|重開與待驗|延伸驗算)(?=\n|$)/g;
    const marks = Array.from(source.matchAll(heads));
    const blocks = marks.map((m, i) => ({
      key: m[1],
      lines: source.slice(m.index + m[0].length, marks[i+1]?.index).split('\n')
    }));
    const replies = [];
    for (const name of [...names, 'AI 協作與依據', '重開與待驗']) {
      const hit = blocks.filter(b => b.key === name || b.key.startsWith(name + '　'));
      if (hit.length !== 1) return null;
      const start = names.includes(name) ? 4 : 2;
      const value = hit[0].lines.slice(start).join('\n').trim();
      replies.push(['未填寫','待解壓驗證'].includes(value) ? '' : value);
    }
    return replies;
  }

  $('exportLog').onclick=()=>{
    refreshNotes();
    const rows=['# '+signature+'　兩個五十','',
      '光牆 v8.38。種子 42，每種讀法先重設，每組一百次，依序 A、B、C。',
      '亂數規格 LCG32。每次量測保留一個亂數位置。','',
      '紀錄匯出 '+new Date().toLocaleString('zh-TW'),who+'函式 '+count+'/6'];
    names.forEach((n,i)=>{
      rows.push('','## '+n+'　'+noteLabels[i],'',$('state'+i).textContent,'',
        noteBlock($('memo'+i).value));
    });
    rows.push('','## '+who+'實測','', $('verdict').textContent, $('regout').textContent,
      $('engineMsg').textContent, $('repairOut').textContent,
      '', '## 八種條件','','序號、位元、準備、讀法、讀到 1 的機率、決定','',
      ...eight.map(r=>'- '+r.join('　')),'','## AI 協作與依據','',
      noteBlock($('aiNotes').value),'',
      '## 重開與待驗','',noteBlock($('reopen').value));
    rows.push('','## 延伸驗算','', $('taskEnd').textContent,
      ...names.map((name,i)=>'- '+$('check'+i).textContent),'',
      'L08 執行方式　'+(location.protocol==='file:'?'本機檔案，HTTP 待驗':'以網址開啟，請核對本人的站名及署名'));
    const content=rows.join('\n')+'\n';
    if (!sizeOK(new Blob([content]).size)) {
      return tell('packmsg','紀錄超過 1 MiB。請先另存長文，再將回答濃縮成關鍵幾行。尚未下載。',false);
    }
    download('record.md',content,'text/markdown;charset=utf-8');
    const left=fields.filter(n=>!n.value.trim()).length;
    tell('packmsg','已要求下載 record.md。'+(allReady?'函式 6/6。':'仍有示範代算。')+
      '有 '+left+' 個紀錄欄未填。畫面及重開請自行核對。',allReady&&!left);
  };
  $('readLog').onchange=async function(){
    const f=this.files[0];
    this.value='';
    if(!f)return;
    if(!sizeOK(f.size))return tell('packmsg','檔案大小不符，請選自己的 record.md。',false);
    const saved=(await f.text()).replace(/\r\n?/g,'\n');
    const version = /^光牆 v(?![3-7][.][1-9])([3-8])[.](?:[0-9]|10|11|12|13|14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30|31|32|33|34|35|36|37|38)。/m.exec(saved);
    if(!saved.startsWith('# ')||!version)return tell('packmsg','請選光牆 v3.0 至 v8.38 匯出的 record.md。',false);
    const replies = ['7','8'].includes(version[1]) ? readVersion7(saved) : readLegacy(saved);
    if (!replies || replies.length !== fields.length) {
      return tell('packmsg','紀錄不完整或欄名重複，沒有改動。請保留原檔，核對八個欄位及其分隔線。',false);
    }
    refreshNotes();
    let kept=true;
    let filled=0;
    fields.forEach((node,i)=>{
      if(!node.value.trim() && replies[i] !== ''){
        node.value=replies[i];
        if (!storeNote(node)) kept=false;
        filled++;
      }
    });
    if (unsaved.size) kept=false;
    tell('packmsg','已補入 '+filled+' 個空白紀錄欄。原有文字、程式和實驗均未變動。'+
      (kept ? '' : '目前瀏覽器限制儲存，請另存備份。'), kept);
  };
  text('ready','網站已啟動');
  document.documentElement.classList.add('running');
}
window.addEventListener('DOMContentLoaded',workshop);
window.addEventListener('DOMContentLoaded',referenceFigures);


// 圓標記、Bloch 球與電路共用一個量子態。SVG 只負責投影和標示。
function quantumAtlas() {
  'use strict';
  const el = id => document.getElementById(id);
  const put = (id, s) => { el(id).textContent = s; };
  const rad = d => Math.PI * d / 180;
  const clip = (a,l,h) => Math.min(h,Math.max(l,a));
  const F = x => Number(x.toFixed(4));
  const pct = p => F(p*100)+'%';
  const pos = a => a.map(F).join(',');
  const col = ['#086c71','#bb4e22'];
  const ink = '#12324b';
  const paper = '#fafcfb';
  const line = (a,b,c=ink,w=1,opt='') =>
    '<line x1="'+F(a[0])+'" y1="'+F(a[1])+'" x2="'+F(b[0])+'" y2="'+F(b[1])+'" stroke="'+c+'" stroke-width="'+w+'" '+opt+'/>';
  const circ = (x,y,r,fill,edge='none',w=1,opt='') =>
    '<circle cx="'+F(x)+'" cy="'+F(y)+'" r="'+F(r)+'" fill="'+fill+'" stroke="'+edge+'" stroke-width="'+w+'" '+opt+'/>';
  const txt = (x,y,s,sz=14,c=ink,weight=500) =>
    '<text x="'+F(x)+'" y="'+F(y)+'" text-anchor="middle" font-size="'+sz+'" font-weight="'+weight+'" fill="'+c+'">'+s+'</text>';
  const poly = (a,c,edge='none') =>
    '<polygon points="'+a.map(pos).join(' ')+'" fill="'+c+'" stroke="'+edge+'" stroke-width=".85" stroke-linejoin="round"/>';
  function arrow(a,b,c,w=2) {
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    if(d<2)return circ(...a,3,c);
    const u=dx/d,v=dy/d,h=Math.min(d*.42,w*3.9);
    const q=[b[0]-u*h,b[1]-v*h];
    return line(a,q,c,w)+poly([b,[q[0]-v*h*.46,q[1]+u*h*.46],
      [q[0]+v*h*.46,q[1]-u*h*.46]],c);
  }
  function svg(v,s,desc) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+v+'" role="img" aria-label="'+desc+'">'+s+'</svg>';
  }
  // p 是 Z 基底讀出 1 的機率。phi 是相對相位，g 是共同相位。
  function pair(p,phi=0,g=0) {
    let s='';
    [1-p,p].forEach((pr,k)=>{
      const x=66+k*138,y=62,r=47,t=rad(g+k*phi);
      s+=circ(x,y,r,'white',ink,1.55);
      s+=circ(x,y,Math.sqrt(pr)*r,k?'#efb28f':'#87d5cb');
      for(let i=0;i<12;i++){
        const a=rad(i*30);
        const pt=d=>[x+d*Math.sin(a),y-d*Math.cos(a)];
        s+=line(pt(r+1),pt(r+(i%3===0?6:3)),ink,1);
      }
      if(pr>1e-12) {
        s+=arrow([x,y],[x-43*Math.sin(t),y-43*Math.cos(t)],ink,2.6)+circ(x,y,3.4,ink);
      }
      s+=txt(x,139,'|'+k+'⟩  '+pct(pr),16,ink,600);
    });
    return svg('0 0 270 151',s,'直接量得 0 為 '+pct(1-p)+'，1 為 '+pct(p)+(p>0&&p<1?'，相對相位 '+phi+' 度':'，只有一個非零振幅'));
  }
  const vec=(p,phi)=>{
    const a=2*Math.sqrt(p*(1-p));
    return [a*Math.cos(rad(phi)),a*Math.sin(rad(phi)),1-2*p];
  };
  const states=[
    ['|0⟩',0,0],['|1⟩',1,0],['|+⟩',.5,0],['|−⟩',.5,180],
    ['|+i⟩',.5,90],['|−i⟩',.5,270]
  ];
  const cameras={},tracePaths={};
  function globe(key,v,small=false) {
    const [az,up]=cameras[key]||[-35,21];
    const a=rad(az),e=rad(up),r=119;
    function project([x,y,z]) {
      const f=x*Math.cos(a)-y*Math.sin(a);
      return [176+r*(x*Math.sin(a)+y*Math.cos(a)),166+r*(Math.sin(e)*f-z*Math.cos(e)),
        Math.cos(e)*f+Math.sin(e)*z];
    }
    const o=[176,166],id='glow'+key;
    let s='<defs><radialGradient id="'+id+'" cx="32%" cy="22%" r="84%">'+
      '<stop offset="0" stop-color="#ffffff"/><stop offset=".63" stop-color="#e2f4f3"/>'+
      '<stop offset="1" stop-color="#b6d6de"/></radialGradient></defs>';
    s+=circ(...o,r,'url(#'+id+')','#335870',1.5);
    function ring(z,theta,primary=false) {
      let prev=null,paths=['',''],side=-1;
      for(let i=0;i<=108;i++){
        const t=Math.PI*i/54,b=Math.sqrt(1-z*z);
        const pt=project(theta===null?[b*Math.cos(t),b*Math.sin(t),z]:
          [Math.cos(t)*Math.cos(theta),Math.cos(t)*Math.sin(theta),Math.sin(t)]);
        if(prev){
          const h=pt[2]>0?1:0;
          paths[h]+=(side===h?'':'M'+pos(prev.slice(0,2)))+'L'+pos(pt.slice(0,2));
          side=h;
        }
        prev=pt;
      }
      return paths.map((d,i)=>'<path fill="none" stroke="'+(primary?'#147074':'#527686')+
        '" stroke-opacity="'+(primary?.84:i?.30:.17)+'" stroke-width="'+(primary?1.8:.8)+
        '" '+(i?'':'stroke-dasharray="4 4"')+' d="'+d+'"/>').join('');
    }
    if(!small){
      for(const z of [-.75,-.4,.4,.75])s+=ring(z,null);
      for(let i=0;i<6;i++)s+=ring(0,Math.PI*i/6);
    } else s+=ring(0,0)+ring(0,Math.PI/2);
    s+=ring(0,null,true);
    for(const [i,lab] of ['x','y','z'].entries()){
      const end=k=>project([0,1,2].map(j=>i===j?k:0)).slice(0,2);
      s+=line(end(-1.10),o,'#547488',1.1,'stroke-dasharray="3 4"');
      s+=arrow(o,end(1.13),'#496779',1.35);
      const u=end(1.26);
      s+=txt(u[0],u[1]+5,i===2?'|0⟩  z':lab,small?21:15,ink,600);
      if(i===2)s+=txt(176,end(-1.25)[1]+6,'|1⟩',small?21:15);
    }
    // 彩色箭頭各自對應一次重新準備的狀態。箭頭間距依轉角等分。
    if(key==='ball9'||key==='phaseBall'){
      const isH=key==='ball9';
      const chosen=isH&&+el('bit9').value===1?-1:1;
      const frac=isH?+el('turn9').value/100:+el('phaseRel').value/360;
      const option=el(isH?'trail9':'trailPhase').value;
      const at=(t,sign)=>{
        const c=Math.cos(Math.PI*t),s=Math.sin(Math.PI*t);
        return project(isH?[sign*(1-c)/2,-sign*s/Math.SQRT2,sign*(1+c)/2]:
          vec(+el('pop').value/100,360*t));
      };
      if(isH){
        const diag=k=>project([k,0,k]).slice(0,2);
        s+=line(diag(-.8),diag(.8),'#79549a',1.7,'stroke-dasharray="5 4"');
      }
      const arrows=[];
      const signs=option==='both'&&isH?[1,-1]:[chosen];
      for(const sign of signs){
        const hue=sign===1?'#df2c35':'#264dd9';
        const total=isH?22:42;
        if(option!=='off'){
          for(let j=0;j<=total;j++){
            const t=j/total;
            if(t>frac+.0001)break;
            const q=at(t,sign);
            const opacity=(.26+.64*t)*(q[2]<0?.64:1);
            arrows.push([q[2],'<g opacity="'+F(opacity)+'">'+arrow(o,q.slice(0,2),hue,1.8)+'</g>']);
          }
        }
        if(isH){
          const mid=at(.5,sign);
          s+=circ(mid[0],mid[1],4,'#fff','#79549a',1.8);
        }
      }
      arrows.sort((a,b)=>a[0]-b[0]);
      s+=arrows.map(a=>a[1]).join('');
    }

    if(['ballA','ballB','stageBall'].includes(key)&&tracePaths[key]){
      const {r,t,hue}=tracePaths[key];
      let prev=null;
      const n=32;
      for(let j=0;j<=n;j++){
        const q=evo.turn(r.before,r.q,t*j/n);
        const pt=project(q.vector);
        if(prev){
          const opt='stroke-linecap="round" opacity="'+F((pt[2]<0?.34:.86)*(.46+.54*j/n))+'"';
          s+=line(prev.slice(0,2),pt.slice(0,2),hue,3.1,opt);
          if(j%5===0&&j<n-2)s+=arrow(o,pt.slice(0,2),hue,1.1).replaceAll('<line ','<line opacity=".24" ').replaceAll('<polygon ','<polygon opacity=".3" ');
        }else s+=circ(pt[0],pt[1],4,'white',hue,1.8);
        prev=pt;
      }
    }

    const q=project(v),end=q.slice(0,2);
    const h=Math.hypot(...v);
    if(h>.0001){
      if(!small){
        const foot=project([v[0],v[1],0]).slice(0,2);
        s+=line(foot,end,col[1],1.45,'stroke-dasharray="4 3"')+line(o,foot,col[1],1.3,'stroke-dasharray="4 3"');
      }
      const liveInk=(tracePaths[key]||key==='ball9'||key==='phaseBall')?'#191d2c':col[1];
      s+=arrow(o,end,liveInk,small?5:3.8);
      s+=circ(...end,small?7:5,q[2]<-0.001?'white':liveInk,liveInk,2.4);
    }else s+=circ(...o,9,col[1],'white',2);
    if(h>.001)s+=circ(...o,3,ink);
    return svg('0 0 352 332',s,'Bloch 向量 ('+v.map(F).join(', ')+')');
  }
  // 改變相機不改變量子態。zoom 是 SVG 顯示比例，角度保存在 cameras。
  const lenses = {};
  function controls(id,reset,turn){
    const box=el(id);
    const group=document.createElement('div');
    group.className='lens';
    group.innerHTML='<button type="button" data-zoom="-1" aria-label="縮小">−</button>'+
      '<span id="'+id+'Scale">100%</span>'+
      '<button type="button" data-zoom="1" aria-label="放大">＋</button>'+
      '<button type="button" data-home>回正</button>';
    box.after(group);
    box.classList.add('viewPort');
    box.tabIndex=0;
    box.title='按住左鍵拖曳可旋轉，滾輪縮放，雙擊回正。也可用方向鍵、＋、−、Home。';
    lenses[id]=1;
    const zoom=n=>{
      lenses[id]=clip(n,.65,2.5);
      box.style.setProperty('--zoom',lenses[id]);
      put(id+'Scale',Math.round(lenses[id]*100)+'%');
    };
    const home=()=>{box.style.removeProperty('--focus');zoom(1);reset();};
    for(const btn of group.querySelectorAll('[data-zoom]')){
      btn.onclick=()=>zoom(lenses[id]*Math.pow(1.16,Number(btn.dataset.zoom)));
    }
    group.querySelector('[data-home]').onclick=home;
    box.ondblclick=home;
    const old=el(id+'Reset');
    if(old){old.hidden=true;old.onclick=home;}
    box.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey||!e.deltaY)return;
      const dir=e.deltaY>0?-1:1;
      if((dir===1&&lenses[id]>=2.5)||(dir===-1&&lenses[id]<=.65))return;
      e.preventDefault();
      if(lenses[id]===1){
        const b=box.getBoundingClientRect();
        box.style.setProperty('--focus',100*(e.clientX-b.left)/b.width+'% '+
          100*(e.clientY-b.top)/b.height+'%');
      }
      zoom(lenses[id]*Math.pow(1.12,dir));
    },{passive:false});
    let pos=null;
    const fingers=new Map();
    const gap=()=>{
      const [a,b]=fingers.values();
      return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));
    };
    box.onpointerdown=e=>{
      if(e.button!==0)return;
      box.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,[e.clientX,e.clientY]);
      pos=[e.clientX,e.clientY];
    };
    box.onpointermove=e=>{
      if(!fingers.has(e.pointerId))return;
      const d=fingers.size===2?gap():1;
      fingers.set(e.pointerId,[e.clientX,e.clientY]);
      if(fingers.size===2)zoom(lenses[id]*gap()/d);
      else if(fingers.size===1&&pos)turn(e.clientX-pos[0],e.clientY-pos[1]);
      pos=[e.clientX,e.clientY];
    };
    box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>{
      fingers.delete(e.pointerId);
      pos=fingers.size===1?[...fingers.values()][0]:null;
    };
    box.onkeydown=e=>{
      const cmd={ArrowLeft:()=>turn(-16,0),ArrowRight:()=>turn(16,0),
        ArrowUp:()=>turn(0,16),ArrowDown:()=>turn(0,-16),Home:home,
        '+':()=>zoom(lenses[id]*1.16),'=':()=>zoom(lenses[id]*1.16),'-':()=>zoom(lenses[id]/1.16)}[e.key];
      if(typeof cmd==='function'){e.preventDefault();cmd();}
    };
  }
  function rotate(id,fn){
    cameras[id]=[-35,21];
    controls(id,()=>{cameras[id]=[-35,21];fn();},(dx,dy)=>{
      const [a,b]=cameras[id];
      cameras[id]=[a+dx*.55,clip(b+dy*.34,-55,55)];
      fn();
    });
  }

  el('openingStates').innerHTML=window.wallLab.evo.shot(false,1,100,1)[2].slice(0,4).map(({q},j)=>
    '<div><h4>'+['從零開始','做一次 H','中途讀到 1','再做一次 H'][j]+'</h4>'+
    pair(q.p,q.beta-q.alpha,q.alpha)+'<b>'+q.name+'</b></div>'
  ).join('');
  const {evo,pick,axis,average,complete,who}=window.wallLab;
  // 將同一組振幅送進光牆的 state() 與三維球。兩支指針按實際長度繪製。
  function teachCoordinates() {
    const paint = (id, html) => { el(id).innerHTML = html; };
    const fmt = (n, digits = 3) => String(Number(n.toFixed(digits))).replace('-', '−');
    const percent = n => fmt(n * 100, 2) + '%';
    const coords = vec => '(' + vec.map(n => fmt(n)).join(', ') + ')';
    const ph = el('abAngle'), probability = el('abP');
    const presets = [...el('abChoices').querySelectorAll('button')];
    const panel = document.querySelector('#abc814 .abPanel');
    function hands(p, phi) {
      let marks = '';
      const names = [];
      for (const k of [0, 1]) {
        const x = 78 + k * 160, y = 72, r = 54;
        const length = Math.sqrt(k ? p : 1 - p);
        const t = k * phi, color = k ? '#ac4114' : '#006860';
        const meaning = (k ? '亮 b' : '暗 a') + '　' + percent(length ** 2);
        const label = '長 ' + fmt(length) + (length ? ' · ' + fmt(t, 2) + '°' : '');
        names.push(meaning + ' ' + label);
        marks += circ(x, y, r, 'white', '#496779', 1.4);
        marks += circ(x, y, r * length, k ? '#ffd8be' : '#a9e4da');
        for (let j = 0; j < 12; j++) {
          const at = d => [x + d * Math.sin(rad(j * 30)), y - d * Math.cos(rad(j * 30))];
          marks += line(at(r), at(r + (j % 3 ? 3 : 7)), ink, 1.2);
        }
        if (length > 0) {
          const tip = [x - r * length * Math.sin(rad(t)), y - r * length * Math.cos(rad(t))];
          if (r * length > 12) marks += arrow([x, y], tip, color, 3);
          else marks += line([x, y], tip, color, 3) + circ(...tip, 2.3, color);
        }
        marks += circ(x, y, 2.8, ink);
        marks += txt(x, 156, meaning, 15, color, 700) + txt(x, 178, label, 14, ink, 500);
      }
      return svg('0 0 316 188', marks, names.join('，'));
    }
    paint('abSame', hands(0.5, 0));
    paint('abOpp', hands(0.5, 180));
    const walkButtons = [...el('abWalkBtns').querySelectorAll('button')];
    function walk(i) {
      walkButtons.forEach((btn, j) => btn.setAttribute('aria-pressed', i === j));
      const sign = i % 2 ? -1 : 1;
      const turn = i >= 2;
      const desc = [
        '加 b，往上 0.8，再往左 0.6。和的長度平方是 1，做 H 後暗的機率是 50%。',
        '減 b，往上 0.8，再往右 0.6。差的長度平方也是 1，做 H 後亮的機率是 50%。',
        'b 從九點轉到十二點。加 b，再往上 0.6，合計 1.4。做 H 後暗的機率是 1.4²/2 = 98%。',
        'b 從九點轉到十二點。減 b，往回走 0.6，剩 0.2。做 H 後亮的機率是 0.2²/2 = 2%。'
      ][i];
      const origin = [225, 162], elbow = [225, 82];
      const end = turn ? [225, 82 - 60 * sign] : [225 - 60 * sign, 82];
      const color = '#ad440d', teal = '#006860';
      const center = [64, 92];
      let diagram = circ(64, 92, 42, 'white', '#7b929a', 1.5) +
        txt(64, 22, turn ? 'b 轉後朝上' : 'b 原本朝左', 14, color, 600) +
        txt(64, 152, '長 0.6', 14, color, 600) +
        arrow(center, turn ? [64, 60] : [32, 92], color, 3) + circ(64, 92, 3, ink);
      diagram += arrow(origin, elbow, teal, 3.5) + circ(...origin, 3, ink) +
        txt(225, 181, '起點', 13, ink, 500) +
        txt(sign > 0 || turn ? 264 : 184, 128, '上 0.8', 13, teal, 700);
      if (turn) {
        // 共線時，用平行的尺寸線分開表示去、回兩段，避免短箭頭被蓋住。
        diagram += line([195, 82], [225, 82], ink, 1, 'stroke-dasharray="3 3"') +
          arrow([195, 82], [195, end[1]], color, 3.5) +
          line([195, end[1]], end, ink, 1, 'stroke-dasharray="3 3"') +
          txt(159, (end[1] + 82) / 2 + 4, (sign > 0 ? '上' : '下') + ' 0.6', 13, color, 700) +
          line([293, 162], [293, end[1]], ink, 2, 'stroke-dasharray="4 3"') +
          line(origin, [293, 162], ink, 1) + line(end, [293, end[1]], ink, 1) +
          txt(314, (162 + end[1]) / 2 + 4, sign > 0 ? '1.4' : '0.2', 13, ink, 700);
      } else {
        diagram += arrow(elbow, end, color, 3.5) +
          txt((end[0] + 225) / 2, 70, (sign > 0 ? '左' : '右') + ' 0.6', 13, color, 700) +
          line(origin, end, ink, 2, 'stroke-dasharray="4 3"') +
          txt(end[0], 133, '長 1', 13, ink, 700);
      }
      diagram += circ(...end, 3.5, ink) + txt(turn ? 250 : end[0], turn ? end[1] + (sign > 0 ? -6 : 18) : end[1] - 32, '終點', 12, ink, 600);
      paint('abQuarter', svg('0 0 340 190', diagram, desc));
      put('abStep', desc);
    }
    walkButtons.forEach((btn, i) => { btn.onclick = () => walk(i); });
    walk(0);
    const clockKeys = [...el('abClockBtns').querySelectorAll('button')];
    function clockFace(x, hour, caption) {
      const at = (t, r) => [x + r * Math.sin(rad(t * 30)), 91 - r * Math.cos(rad(t * 30))];
      let marks = circ(x, 91, 62, '#fffaf5', '#b87652', 1.4);
      for (let i = 1; i <= 12; i++) {
        const [tx, ty] = at(i, 49);
        marks += txt(tx, ty + 4, i, 11, ink, i % 3 ? 400 : 700);
      }
      marks += arrow([x, 91], at(hour, 37), '#a63d09', 3.4) + circ(x, 91, 3, ink);
      return marks + txt(x, 17, caption, 14, ink, 600);
    }
    function clock(i) {
      clockKeys.forEach((btn, j) => btn.setAttribute('aria-pressed', i === j));
      const hour = [9, 3, 12][i];
      const info = [
        '9 → 10 → 11 → 12。左 0.6 轉成上 0.6。兩支同向。',
        '3 → 4 → 5 → 6。右 0.6 轉成下 0.6。兩支反向。',
        '12 → 1 → 2 → 3。上 0.6 轉成右 0.6。兩支垂直。'
      ][i];
      const drawing = clockFace(69, hour, '轉前') + clockFace(269, hour + 3, '轉後') +
        txt(169, 78, '順時針', 13, ink, 600) + arrow([140, 91], [198, 91], ink, 2) +
        txt(169, 112, '90°', 13, ink, 600);
      paint('abClock', svg('0 0 338 161', drawing, info));
      put('abClockText', info);
    }
    clockKeys.forEach((btn, i) => { btn.onclick = () => clock(i); });
    clock(0);
    const fillKeys = [...el('abFillBtns').querySelectorAll('button')];
    const filled = new Set();
    const example = evo.state([0.8, 0], [0, 0.6]).vector;
    function fill(i) {
      const axes = ['Z', 'X', 'Y'];
      if (i === 3) filled.clear();
      else filled.add(axes[i]);
      fillKeys.forEach((btn, j) => {
        if (j < 3) btn.setAttribute('aria-pressed', filled.has(axes[j]));
      });
      const notes = [
        '直接讀。Z = 0.64 − 0.36 = 0.28，填第三格。',
        '兩支垂直，和與差一樣長。X = 0.50 − 0.50 = 0，填第一格。',
        'b 從九點轉到十二點再做 H。Y = 0.98 − 0.02 = 0.96，填第二格。',
        '三格都還空著。空格代表還沒填，0 代表確實算出兩邊相等。'
      ];
      put('abSlots', ['X', 'Y', 'Z'].map((axis, j) =>
        axis + ' = ' + (filled.has(axis) ? fmt(example[j]) : '＿')).join('　'));
      const ready = filled.size === 3;
      el('abFilledBall').hidden = !ready;
      paint('abFilledBall', ready ? globe('abFilledBall', example) : '');
      put('abFillText', notes[i] + (ready ? ' 三格完成，箭頭指向 ' + coords(example) + '。' : ''));
    }
    fillKeys.forEach((btn, i) => { btn.onclick = () => fill(i); });
    fill(3);

    const branchKeys = [...el('abBranchKeys').querySelectorAll('button')];
    const r = Math.SQRT1_2;
    const first = evo.state([r, r]).vector;
    const second = evo.state([r, -r]).vector;
    const mean = first.map((x, j) => (x + second[j]) / 2);
    function branch(i) {
      const value = [first, second, mean][i];
      const message = [
        '中途讀到 0。從 (1, 0) 做 H，得到 (r, r)。沿 X 讀必暗，票數 +1。',
        '中途讀到 1。從 (0, 1) 做 H，得到 (r, −r)。沿 X 讀必亮，票數 −1。',
        '兩種各佔一半。沿 X 讀，暗和亮各有一半機會，平均票數 0。'
      ][i];
      branchKeys.forEach((btn, j) => btn.setAttribute('aria-pressed', i === j));
      paint('abBranchBall', globe('abBranchBall', value));
      put('abBranchText', message + ' (X, Y, Z) = ' + coords(value));
    }
    branchKeys.forEach((btn, i) => { btn.onclick = () => branch(i); });
    branch(0);

    let vector;
    function ball() { paint('abBall', globe('abBall', vector)); }
    function render() {
      const p = Number(probability.value) / 100;
      const a = Math.sqrt(1 - p), b = Math.sqrt(p);
      const single = p === 0 || p === 1;
      ph.disabled = single;
      const angle = single ? 0 : Number(ph.value);
      const u = b * Math.cos(rad(angle)), v = b * Math.sin(rad(angle));
      vector = evo.state([a, u], [0, v]).vector;
      presets.forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.ab === probability.value + ',' + angle));
      put('abPout', percent(p));
      put('abAout', single ? '只剩一支' : fmt(angle, 2) + '°');
      put('abWhy', single ? '只有一支有長度，無法比較方向。請先調整機率。' :
        '右指針分解　向上 ' + fmt(u) + '，向左 ' + fmt(v) + '。負數表示反方向。');
      paint('abHands', hands(p, angle));
      ball();
      put('abXYZ', coords(vector));
      panel.dataset.xyz = JSON.stringify(vector);
      const rows = [
        [2, 'Z', '直接讀', fmt(a) + '² − ' + fmt(b) + '²'],
        [0, 'X', '先做 H', '2 × ' + fmt(a) + ' × (' + fmt(u) + ')'],
        [1, 'Y', '右針順轉 90° 再做 H', '2 × ' + fmt(a) + ' × (' + fmt(v) + ')']
      ];
      paint('abCalc', rows.map(([i, key, method, formula]) => {
        const d = vector[i], dark = (1 + d) / 2, light = (1 - d) / 2;
        return '<div class="abRow" data-axis="' + key + '">' +
          '<div><span>' + key + '</span> ' + method + '</div>' +
          '<div>暗 ' + percent(dark) + '　亮 ' + percent(light) +
          '<div class="abBar"><div style="width:' + percent(dark) + '"></div></div></div>' +
          '<div>' + formula + ' ≈ <b>' + fmt(d) + '</b></div></div>';
      }).join(''));
    }
    function setState(p, theta, jump = false) {
      probability.value = p;
      ph.value = theta;
      render();
      if (jump) {
        panel.focus({preventScroll: true});
        panel.scrollIntoView({block: 'start'});
      }
    }
    for (const btn of presets) btn.onclick = () => setState(...btn.dataset.ab.split(','));
    probability.oninput = render;
    ph.oninput = () => {
      ph.value = Math.round(Number(ph.value));
      render();
    };
    ph.onkeydown = e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      ph.value = Math.round(Number(ph.value)) + (e.key === 'ArrowLeft' ? -1 : 1);
      render();
    };
    el('abSlope').onclick = () => setState(36, Math.atan2(4, 3) * 180 / Math.PI, true);
    rotate('abBall', ball);
    render();

    const questions = [
      {
        q: '振幅是 (0.6, 0.8)，直接讀比較容易亮。高度 Z 在哪裡？',
        options: ['+0.28', '−0.28', '−0.2'], answer: 1, state: [64, 0],
        feedback: ['亮的機率比較大。回想北極是全暗，暗減亮應該是正還是負？',
          '暗是 0.6² = 0.36，亮是 0.8² = 0.64。Z = 0.36 − 0.64 = −0.28，箭頭在赤道下方。',
          '你減的是長度。請把每個長度各自平方，再用暗減亮。']
      },
      {
        q: '振幅是 (0.6, −0.8)，右指針朝下。哪一組是 (X, Y, Z)？',
        options: ['(0.96, 0, −0.28)', '(−0.96, 0, 0.28)', '(−0.96, 0, −0.28)'],
        answer: 2, state: [64, 180],
        feedback: ['求 X 時要保留方向。看 2ab 裡有幾個負號。', '翻面不會改變亮的機率。請再算一次 0.6² − (−0.8)²。',
          'X = 2 × 0.6 × (−0.8) = −0.96。兩支都沿上下方向，Y = 0。右指針翻面，平方不變，Z 仍是 −0.28。']
      },
      {
        q: '兩支都長 1/√2。左圓指針朝上，右圓指針朝右（270°）。沿 Y 軸量測會怎樣？',
        options: ['必亮，Y = −1', '必暗，Y = +1', '各半，Y = 0'], answer: 0, state: [50, 270],
        feedback: ['從三點鐘順時針轉到六點鐘，兩支反向。H 把暗的振幅抵銷，所以 Y = 0 − 1 = −1。球指向 (0, −1, 0)。',
          '把右指針想成時鐘的三點鐘方向。順時針走四分之一圈會到哪裡？', '直接讀才是這個答案。先把右指針順時針轉 90°，看看兩支是不是仍然垂直。']
      }
    ];
    const solved = new Set();
    function update() { put('abScore', '已答對 ' + solved.size + ' / 3 題'); }
    function begin() {
      solved.clear();
      update();
      el('abQuiz').replaceChildren();
      questions.forEach(({q, options, answer, state, feedback}, i) => {
        const item = document.createElement('fieldset');
        item.innerHTML = '<legend>' + (i + 1) + '　' + q + '</legend>' +
          '<div class="abControls">' + options.map(s => '<button type="button">' + s + '</button>').join('') +
          '</div><p role="status"></p><button type="button" hidden>看圖驗算</button>';
        const output = item.querySelector('p'), show = item.lastElementChild;
        const buttons = item.querySelectorAll('.abControls button');
        show.onclick = () => setState(...state, true);
        buttons.forEach((btn, j) => {
          btn.onclick = () => {
            const ok = j === answer;
            if (ok) solved.add(i);
            buttons.forEach(b => b.setAttribute('aria-pressed', b === btn));
            output.textContent = (ok ? '答對了。' : '再試一次。') + feedback[j];
            output.style.color = ok ? '#00645c' : '#92360b';
            show.hidden = !ok;
            update();
          };
        });
        el('abQuiz').appendChild(item);
      });
    }
    el('abReset').onclick = () => {
      begin();
      el('abQuiz').querySelector('button').focus();
    };
    begin();
  }
  teachCoordinates();

  const names6=['A','B','C'];
  const levels=['準備','第一道 H','中途量測','第二道 H','選擇讀法','末次量測'];
  const colors6=['#376299','#007464','#a0461a'];
  const gauge=q=>pair(q.p,q.beta-q.alpha,q.alpha);
  const number6=x=>Math.abs(x)<1e-10?'0':(x<0?'−':'')+F(Math.abs(x));
  const amplitudes=q=>q.real.map((x,i)=>{
    const y=q.im[i];
    return Math.abs(y)<1e-8?number6(x):number6(x)+(y<0?'−':'+')+F(Math.abs(y))+'i';
  }).join(', ');
  const coords=q=>'('+q.vector.map(number6).join(', ')+')';
  const miniKit=(id,q)=>{
    const a=el(id);
    a.innerHTML=globe(id,q.vector,true);
    a.dataset.xyz=q.vector.join(',');
  };
  // 共用的水平電路，步驟欄、閘序與狀態取自同一個 trace。
  function railMap(target,rows,current,focus=2){
    const x=j=>62+j*112;
    let out='';
    const y=g=>25+g*42;
    rows.forEach((row,g)=>{
      const z=y(g);
      out+=line([84,z],[650,z],'#587484',1.6);
      out+=txt(13,z+7,names6[g],22,colors6[g],700);
      for(const r of row){
        const j=r.s,gat=r.gate;
        if(!j){out+=txt(x(0),z+7,'|0⟩',21,ink,600);continue;}
        if(gat==='—')continue;
        const m=gat==='M',orange=j===4;
        const col=orange?'#a14210':m?'#2a4c6c':'#006556';
        out+='<rect x="'+(x(j)-16)+'" y="'+(z-15)+'" width="32" height="30" rx="3" fill="'+
          (orange?'#ffead9':m?'#e0ecf7':'#e1f5ee')+'" stroke="'+col+'" stroke-width="1.6"/>';
        out+=txt(x(j),z+7,gat,20,col,700);
      }
      if(g===focus)out+=circ(32,z,3,colors6[g]);
    });
    const band='<rect x="'+(x(current)-26)+'" y="1" width="52" height="132" fill="#fdf0dc" stroke="#c97129" rx="6"/>';
    el(target).innerHTML=svg('0 0 678 136',band+out,'三條電路，現在在步驟 '+F(current));
  }
  function peerView(k,rows,s,progress=1){
    railMap('path'+k+'Flat',rows,s-1+progress);
    for(const g of [0,1]){
      const id='other'+k+g,r=rows[g][s];
      const q=r.gate==='H'?evo.turn(r.before,r.q,progress):r.q;
      miniKit(id+'Ball',q);
      el(id+'Pair').innerHTML=gauge(q);
      put(id+'Info',names6[g]+'　'+q.name+'　Z 讀 1　'+pct(q.p));
    }
  }
  let step=3,phase=1,shots,basis=0,focus=2,frame=null;
  const cards=['ballA','ballB','stageBall'];
  const bits=['pairA','pairB','stagePair'];
  const mix6=()=>evo.mixture(basis);
  const originalShots=[evo.batch(42,0),evo.batch(42,1)];
  // 每次實驗都從零態開始。方格只保留末次量測，C 的中途值另顯示。
  const grids82 = names6.map((_, g) => el('tiles82-' + g));
  let shown82 = -1;
  let old82 = 0;
  const bit82 = bit => bit + (bit ? ' 亮' : ' 暗');

  function preview82(g, j) {
    const row = originalShots[basis][g];
    put('preview82-' + g, names6[g] + ' 第 ' + j + ' 次 · ' + bit82(row[j - 1]));
  }

  function frameView82(g) {
    const head = document.querySelector('.toolbar').offsetHeight;
    const dock = document.querySelector('.dock82');
    dock.style.top = head + 'px';
    const compare = g > 0 && innerWidth > 1080;
    const target = el(compare ? 'rail1' : innerWidth > 1080 ? 'rail0' : 'rail' + g);
    const top = scrollY + target.getBoundingClientRect().top - head - dock.offsetHeight - 8;
    window.scrollTo({top, behavior: 'instant'});
  }

  function play82(g, j) {
    stop();
    focus = g;
    el('chooseRail').value = String(g);
    el('shotNo').value = j;
    el('midBranch').value = 'auto';
    selectRun();
    seek(0);
    frameView82(g);
    start6();
  }

  function makeGrid82(host, g) {
    const row = originalShots[basis][g];
    row.forEach((bit, i) => {
      const j = i + 1;
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'cell82';
      cell.textContent = bit;
      cell.dataset.j = j;
      cell.tabIndex = -1;
      cell.setAttribute('aria-label', names6[g] + ' 第 ' + j + ' 次，末次讀到 ' + bit82(bit) + '，重播');
      cell.addEventListener('mouseenter', () => preview82(g, j));
      cell.addEventListener('focus', () => preview82(g, j));
      cell.addEventListener('click', () => play82(g, j));
      cell.addEventListener('keydown', event => {
        const move = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10};
        if (!Object.hasOwn(move, event.key)) return;
        event.preventDefault();
        const target = host.children[i + move[event.key]];
        if (target) target.focus();
      });
      host.append(cell);
    });
    const restore = () => preview82(g, old82);
    host.onmouseleave = restore;
    host.onfocusout = restore;
  }

  function showOriginal() {
    const rows = originalShots[basis];
    const j = Number(el('shotNo').value);
    const manual = el('midBranch').value !== 'auto';
    const p = [shots[0][4].q.p, shots[1][4].q.p, mix6().p];
    const mode = basis ? 'X 先加 H' : 'Z 直接讀';
    el('result82').dataset.basis = basis ? 'X' : 'Z';
    grids82.forEach((host, g) => {
      if (!host.childElementCount) makeGrid82(host, g);
      if (shown82 !== basis) {
        rows[g].forEach((bit, i) => {
          const cell = host.children[i];
          cell.dataset.bit = bit;
          cell.title = names6[g] + ' 第 ' + (i + 1) + ' 次，末次讀到 ' + bit82(bit);
          cell.textContent = bit;
          cell.setAttribute('aria-label', names6[g] + ' 第 ' + (i + 1) + ' 次，末次讀到 ' + bit82(bit) + '，重播');
        });
        const sum = rows[g].reduce((a, b) => a + b, 0);
        put('total82-' + g, sum + ' / 100');
        put('ratio82-' + g, sum + '%');
        put('theory82-' + g, pct(p[g]));
      }
      const prior = host.children[old82 - 1];
      if (prior) {
        prior.tabIndex = -1;
        prior.removeAttribute('aria-current');
      }
      const current = host.children[j - 1];
      current.tabIndex = 0;
      current.setAttribute('aria-current', 'true');
      preview82(g, j);
      put('selected82-' + g, '第 ' + j + ' 次　' + bit82(rows[g][j - 1]));
      put('path82-' + g, ['一次 H', '連做兩次 H', '兩道 H 之間量一次'][g]);
    });
    old82 = j;
    shown82 = basis;
    put('batchNote', mode + '　·　第 ' + j + ' 次末次讀值　' +
      rows.map((row, g) => names6[g] + ' = ' + row[j - 1]).join('　') +
      (manual ? '　｜　正在推演指定分支，方格和統計保留原紀錄。' : ''));

  }

  function gate82(g, row, pos) {
    const x = i => 15 + 32 * i;
    let out = '<path d="M21 23 H163 M187 21 H198 M187 25 H198" fill="none" stroke="#28465a" stroke-width="1.7"/>';
    out += '<rect x="' + (x(pos) - 15) + '" y="3" width="30" height="40" rx="4" fill="#ffebcd" stroke="#b24d0a"/>';
    out += txt(13, 29, '|0⟩', 18, ink, 600);
    for (const r of row.slice(1)) {
      const u = x(r.s);
      if (r.gate === '—') {
        out += line([u-15,23], [u+15,23], '#28465a', 1.5);
        continue;
      }
      const m = r.gate === 'M';
      const hue = r.s === 4 ? '#a34312' : m ? '#255681' : '#006458';
      out += '<rect x="' + (u-12) + '" y="11" width="24" height="24" fill="white" stroke="' +
        hue + '" stroke-width="1.6"' + (r.s === 4 ? ' stroke-dasharray="4 2"' : '') + '/>';
      out += txt(u, 29, r.gate, 17, hue, 700);
      if (m && r.s === 2) {
        out += '<path d="M77 35 V48 M81 35 V48" fill="none" stroke="#255681" stroke-width="1.6"/>';
      }
    }
    el('wire82-' + g).innerHTML = svg('0 0 200 50', out, names6[g] + ' 電路：' + row.map(r => r.gate).join(' '));
  }

  el('contrast6').onclick=()=>{
    const rows=originalShots[0];
    const n=rows[1].findIndex((b,i)=>!b&&rows[2][i]);
    el('readBasis').value='0';
    el('midBranch').value='auto';
    el('shotNo').value=n+1;
    selectRun();seek(5);
    frameView82(0);
  };
  function selectRun(){
    basis=Number(el('readBasis').value);
    const j=clip(Math.trunc(+el('shotNo').value)||1,1,100);
    el('shotNo').value=j;
    const mid=el('midBranch').value;
    shots=evo.shot(basis,j,100,mid==='auto'?null:+mid);
    const m=shots[2][2].measure;
    put('traceInfo','種子 42　·　第 '+j+' 次　·　'+
      (m.fixed?'指定 C 中途 '+m.bit+'，只比較這個條件':'C 中途用第 '+m.slot+' 個亂數')+
      '　·　H 由'+(complete[4]?who+' L11':'教材代算')+'，等機率抽樣由'+(complete[1]?who+' L08':'教材代算'));
    const mixed=mix6();
    const p=[shots[0][4].q.p,shots[1][4].q.p,mixed.p];
    put('stagePred','重新準備許多次，兩個中途分支各占一半時，末端讀到 1 的理論機率　'+
      p.map((v,i)=>names6[i]+' '+pct(v)).join('　·　'));
    put('branchEq','C 的兩個分支　½ × '+pct(mixed.a.p)+' ＋ ½ × '+pct(mixed.b.p)+' ＝ '+pct(mixed.p));
    showOriginal();
    fillAtlas();
  }
  function fillAtlas(){
    const host=el('traceAtlas');
    host.replaceChildren();
    for(let g=0;g<3;g++){
      for(const r of shots[g]){
        const q=r.q,btn=document.createElement('button');
        btn.className='snapshot';
        btn.dataset.column=r.s;
        btn.dataset.row=g;
        const tag=names6[g]+' · '+r.s+'　'+r.gate;
        btn.innerHTML='<span>'+tag+'</span>'+globe('time'+g+'s'+r.s,q.vector,true)+
          '<span>'+q.name+'</span>'+gauge(q)+
          '<span>'+(r.measure?'量前 '+pct(r.measure.p)+' → '+r.measure.bit:'P(1) '+pct(q.p))+'</span>';
        btn.setAttribute('aria-label',tag+'，'+q.name+'，此刻沿 Z 讀 1 的機率 '+pct(q.p));
        btn.onclick=()=>{
          focus=g;el('chooseRail').value=String(g);
          seek(r.s);el('time6').scrollIntoView({block:'start'});
        };
        host.append(btn);
      }
    }
  }
  function describe(){
    const mid=shots[2][2].measure.bit;
    const m=shots[2][5].measure;
    const texts=[
      '第 '+el('shotNo').value+' 次。各自準備相同的 |0⟩。看球的北極和全滿的左圓，三條線還沒有差別。',
      '三條線都做 H。右圓各占一半。若此刻量測，就無法從讀值分辨三條線。',
      '第 '+el('shotNo').value+' 次，第 2 步。B 仍是加態，兩個圓一樣大。C 中途'+
        (shots[2][2].measure.fixed?'指定為 ':'量到 ')+mid+'，只剩'+(mid?'右':'左')+
        '圓填滿。下一道 H 能讓哪一個右圓消失？按「下一步」看答案，或按「繼續播放」。',
      'B 的兩個振幅相減正好是零。C 從 |'+mid+'⟩ 出發，做完 H 得 '+shots[2][3].q.name+
        '，右圓面積為 '+pct(shots[2][3].q.p)+'。換一個中途結果，看看哪一支指針會翻轉。',
      basis?'末端多做 H。B 從零態轉成加態。C 的兩個相鄰 H 互相抵消，末次讀值將與中途相同。':
        '直接讀之前不再加閘。B 的右圓是空的，C 的右圓只占一半。請先預測這一格，再按下一步。',
      (shots[2][2].measure.fixed?'指定分支的推演結果 ':'第 '+el('shotNo').value+' 次末次讀值 ')+shots.map((row,g)=>names6[g]+' = '+row[5].measure.bit).join('、')+
        '。C 量測前有 '+pct(m.p)+' 機率讀到 1。量測後若立刻沿同一方向再讀，仍會得到 '+m.bit+'。'
    ];
    if(phase<1&&shots.some(row=>row[step].gate==='H')){
      return 'H 旋轉中。橘色游標是進度，灰線表示這一步直接通過。球面、指針和機率都來自此刻的振幅。';
    }
    return texts[step];
  }
  let lastCol=-1;
  function paint6(){
    const pos=step?step-1+phase:0;
    const middle = shots[2][2].measure;
    const midLabel = pos < 2 ? '尚未中途量測' :
      (middle.fixed ? '假設中途為 ' : '中途讀到 ') + middle.bit;
    if (el('mid82').textContent !== midLabel) put('mid82', midLabel);
  
    const phaseLabel=phase<1?'　'+Math.round(100*phase)+'%':'';
    shots.forEach((row, g) => gate82(g, row, pos));
    const labels=[];
    shots.forEach((row,g)=>{
      const r=row[step],m=r.measure;
      const q=r.gate==='H'?evo.turn(r.before,r.q,phase):phase<1?r.before:r.q;
      const card=el('rail'+g);
      card.dataset.p=String(q.p);
      card.dataset.xyz=q.vector.join(',');
      card.dataset.amplitude=[...q.real,...q.im].join(',');
      card.dataset.stage=step;
      card.dataset.bit=phase===1&&m?m.bit:'';
      card.classList.toggle('chosen6',focus===g);
      const id=cards[g];
      tracePaths[id]=r.gate==='H'?{r,t:phase,hue:colors6[g]}:null;
      el(id).innerHTML=globe(id,q.vector);
      el(bits[g]).innerHTML=gauge(q);
      put('ket'+g,q.name);
      put('amp'+g,'('+amplitudes(q)+')');
      put('xyz'+g,coords(q));
      put('act'+g,r.gate==='—'?'直接通過':r.gate==='M'&&phase<1?'即將量測':
        m?'M → '+m.bit:r.gate==='H'?'H'+phaseLabel:'準備');
      put('prob'+g,(m&&phase===1?'立即再讀 1':'此刻 Z 讀 1')+'　'+pct(q.p));
      el('bar'+g).style.width=pct(q.p);
      put('line'+g,m&&phase===1?'量前 P(1) '+pct(m.p)+'　→　'+(m.fixed?'指定 ':'讀到 ')+m.bit:
        r.gate==='—'?'保留上一步的振幅':(r.gate==='H'?(phase<1?'振幅隨 H 旋轉':'由振幅做和與差'):'從零態起跑'));
      labels.push(q.name);
    });
    put('stageName',names6[focus]+'　'+levels[step]+phaseLabel+'　'+labels[focus]);
    put('stagePoint','(x, y, z) = '+el('xyz'+focus).textContent);
    if (el('stageExplain').textContent !== describe()) put('stageExplain', describe());
    put('mini82', '第 ' + el('shotNo').value + ' 次　B ' + labels[1] + '　C ' + labels[2]);
    el('stagePick').value=pos;
    put('layerNo',step+' / 5');
    el('backGate').disabled=!step;
    el('nextGate').disabled=step===5&&phase===1;
    if(lastCol!==step||!el('traceAtlas').querySelector('[aria-current]')){
      for(const b of document.querySelectorAll('#time6 [data-column],#traceAtlas [data-column]')){
        b.setAttribute('aria-current',String(Number(b.dataset.column)===step));
      }
      lastCol=step;
    }
  }
  function stop(){
    if(frame!==null)cancelAnimationFrame(frame);
    frame=null;
    const atBreak = step === 2 && phase === 1;
    el('autoGate').dataset.break = atBreak ? 'yes' : 'no';
    put('autoGate', step === 5 && phase === 1 ? '重播' : step > 0 ? '繼續播放' : '逐步播放');
    el('autoGate').setAttribute('aria-pressed','false');
    el('autoGate').dataset.playing='no';
  }
  function seek(n){
    step=clip(n,0,5);phase=1;stop();paint6();
  }
  function start6(){
    if(frame!==null){stop();return;}
    for(const pause of Object.values(track))pause();
    if(step===5&&phase===1)seek(0);
    let next=phase<1?step:step+1;
    let advancing=phase<1;
    let last=performance.now(),elapsed=advancing?phase*1250:0;
    function loop(now){
      elapsed+=Math.max(0,now-last)*Number(el('speed6').value);
      last=now;
      if(!advancing&&elapsed>=1350){
        step=next;
        elapsed=0;
        advancing=true;
        phase=0;
      }
      if(advancing){
        const moving=shots.some(row=>row[step].gate==='H');
        phase=moving?Math.min(elapsed/1250,1):1;
        paint6();
        if(phase>=1){
          if (step === 2 || step === 5) {
            stop();
            return;
          }
          next=step+1;
          advancing=false;elapsed=0;
        }
      }
      frame=requestAnimationFrame(loop);
    }
    el('autoGate').dataset.break = 'no';
    put('autoGate','暫停');el('autoGate').setAttribute('aria-pressed','true');
    el('autoGate').dataset.playing='yes';
    frame=requestAnimationFrame(loop);
  }
  cards.forEach(id=>rotate(id,paint6));
  el('autoGate').onclick=start6;
  el('fromStart').onclick=()=>{
    seek(0);
    frameView82(1);
    start6();
  };
  el('bcStop').onclick=()=>{el('readBasis').value='0';selectRun();seek(3);};
  el('backGate').onclick=()=>seek(step-1);
  el('nextGate').onclick=()=>seek(phase<1?step:step+1);
  el('stagePick').oninput=()=>seek(Math.round(+el('stagePick').value));
  el('chooseRail').oninput=()=>{focus=+el('chooseRail').value;paint6();};
  for(const b of document.querySelectorAll('#time6 [data-column]'))b.onclick=()=>seek(+b.dataset.column);
  for(const id of ['shotNo','midBranch','readBasis']){
    el(id)[id==='shotNo'?'onchange':'oninput']=()=>{stop();selectRun();seek(step);};
  }
  selectRun();
  seek(3);

  el('atlas6').innerHTML=states.map(([lab,p,f],i)=>
    '<div><h4>'+lab+'　'+['+z','−z','+x','−x','+y','−y'][i]+'</h4>'+
    pair(p,f)+globe('mini'+i,vec(p,f),true)+
    '<span>Z 讀 1　'+pct(p)+'<br>X 讀 1　'+pct((1-vec(p,f)[0])/2)+'</span></div>'
  ).join('');
  function phaseLab(){
    const p=Number(el('pop').value)/100,f=Number(el('phaseRel').value),g=Number(el('phaseAll').value);
    const v=vec(p,f);
    el('phasePair').innerHTML=pair(p,f,g);
    el('phaseBall').innerHTML=globe('phaseBall',v);
    put('phasePlot','Z　'+pct(p)+'　　X　'+pct((1-v[0])/2)+'　　Y　'+pct((1-v[1])/2));
    put('coord','(x, y, z) = ('+v.map(F).join(', ')+')');
    put('phaseSetting','右圓面積 '+pct(p)+'　共同轉 '+g+'°　'+(p===0||p===1?'有一圓全空，相對相位無定義。':'右針領先 '+f+'°'));
  }
  rotate('phaseBall',phaseLab);
  const keys=['pop','phaseRel','phaseAll'];
  keys.forEach(id=>el(id).oninput=phaseLab);
  for(const b of document.querySelectorAll('[data-preset]')){
    b.onclick=()=>{
      b.dataset.preset.split(',').forEach((v,i)=>{el(keys[i]).value=v;});
      phaseLab();
    };
  }
  phaseLab();
  function mixture(){
    const p=Number(el('mixWeight').value)/100;
    el('mixBall').innerHTML=globe('mixBall',[1-2*p,0,0]);
    el('mix0').innerHTML=pair(.5,0);
    el('mix1').innerHTML=pair(.5,180);
    put('freq0','|+⟩　占 '+pct(1-p));
    put('freq1','|−⟩　占 '+pct(p));
    put('mixText','Z 讀 1　50%　　X 讀 1　'+pct(p)+'　　向量長度 '+F(Math.abs(1-2*p)));
  }
  rotate('mixBall',mixture);
  el('mixWeight').oninput=mixture;mixture();
  for(const node of document.querySelectorAll('[data-state]')){
    const [,p,f]=states[Number(node.dataset.state)];
    node.innerHTML=pair(p,f);
  }
  // 量子實驗與三維圖共用同一組受測函式。進度條改變實驗，相機只改變投影。

  const ready=i=>complete[i]?who+' L'+String(i+7).padStart(2,'0'):'示範代算 L'+String(i+7).padStart(2,'0');
  const tryExtra=(i,args,expected)=>{
    const name=['','','xRead','noLight'][i];
    const key='evidence'+(i+7);
    let v;
    try {v=window[name](...args);}
    catch {v=undefined;}
    const ok=typeof v==='number'&&Math.abs(v-expected)<1e-9;
    put(key,!ok?'請完成 E'+String(i+7).padStart(2,'0')+'。圖上先列理論值。':
      who+' '+name+'('+args.map(F).join(', ')+') = '+
        (v>0 && v<.001?v.toPrecision(6):F(v))+'　與理論相符');
    el(key).classList.toggle('bad',!ok);
  };
  const track={};
  const paintState=(id,v)=>{
    el(id).innerHTML=globe(id,v);
    put(id+'XYZ','(x, y, z) = ('+v.map(F).join(', ')+')');
  };
  const storeStamp=(id,s)=>{el('labSnap'+id).textContent=s;};
  function render08(){
    const n=+el('n8').value;
    el('j8').max=n;
    el('j8').value=clip(Math.trunc(+el('j8').value)||1,1,n);
    const j=+el('j8').value;
    const extra=+el('basis8').value;
    const step=+el('step8').value;
    const rows=evo.shot(extra,j,n);
    const r=rows[2];
    const {slot,u,bit}=r[2].measure;
    const v=r[5].measure.u;
    const last=extra?evo.shot(false,j,n)[2][5].measure.bit:r[5].measure.bit;
    const {q}=r[step];
    const name=q.name;
    peerView(8,rows,step);
    el('pair8').innerHTML=gauge(q);
    paintState('ball8',q.vector);
    put('now8','C　'+(r[step].measure?'量前 P(1) '+pct(r[step].measure.p)+'，讀到 '+r[step].measure.bit+'。立即再讀':'此刻直接讀')+
      ' 1 為 '+pct(q.p));
    const phrases=['零態起跑','H 後，各半','中途量到 '+bit,'第二道 H 後','讀法已選定','末次量到 '+(extra?bit:last)];
    put('stage8','步驟 '+step+' ／ 5　·　第 '+j+' 格　'+phrases[step]+'　'+name);
    put('random8Info','中途 #'+slot+'　'+u.toFixed(6)+'　→ '+bit+
      '\n末次 #'+(slot+1)+'　'+v.toFixed(6)+(extra?'　預留位置，這次結果已確定':'　→ '+last));
    
    let slotNote='E08 未接上。先按教材的次序重播。';
    try{
      const result=window.slotsFor(n,j);
      if(Array.isArray(result))slotNote=result[0]===slot&&result[1]===slot+1?
        who+' E08　兩個序號吻合。':'E08 序號不同，請查 j 是否從 1 起算。';
    }catch{}
    put('slotNote',slotNote);
    storeStamp(8,ready(1)+'　每組 '+n+' 次，第 '+j+' 格。步驟 '+step+'，'+
      (extra?'加 H':'直接')+'。中途 #'+slot+' = '+u.toFixed(6)+'，末次 #'+(slot+1)+
      ' = '+v.toFixed(6)+'。直接讀 '+last+'，加 H 讀 '+bit+'。');
  }
  function render09(){
    const bit=+el('bit9').value;
    const sign=axis(bit);
    if(sign!==(bit?-1:1)){put('labSnap9','請檢查 L09 的兩個分支。');return;}
    const t=+el('turn9').value/100;
    const mode=+el('basis9').value;
    const rows=evo.shot(mode,1,100,bit);
    const r=rows[2][3];
    const q=evo.turn(r.before,r.q,t);
    const p=q.p,x=clip((1-q.vector[0])/2,0,1);
    peerView(9,rows,3,t);
    el('pair9').innerHTML=gauge(q);
    paintState('ball9',q.vector);
    put('stage9','從 |'+bit+'⟩ 出發　旋轉 '+F(t*180)+'°（'+Math.round(100*t)+'%）'+(t===1?'　抵達 '+(sign>0?'|+⟩':'|−⟩'):''));
    put('prob9','若此刻停止　直接讀 1 為 '+pct(p)+'　先加 H 再讀 1 為 '+pct(x));
    put('read9',(mode?'加 H 預測　':'直接讀預測　')+pct(mode?x:p));
    put('end9','終點右針　'+(sign>0?'朝上':'朝下'));
    tryExtra(2,[sign],(1-sign)/2);
    storeStamp(9,ready(2)+'　中途 '+bit+'，轉到 '+F(180*t)+'°。Z 讀 1 為 '+pct(p)+'，X 讀 1 為 '+pct(x)+'。');
  }
  function render10(){
    const w=+el('weight10').value/100;
    const extra=+el('basis10').value;
    const n=+el('count10').value;
    const {a,b,p,vector}=evo.mixture(extra,w);
    const p0=a.p,p1=b.p;
    if(!Number.isFinite(p)||Math.abs(p-(1-vector[2])/2)>1e-9){
      put('labSnap10','L10 回傳值與加權結果不一致。');return;
    }
    peerView(10,evo.shot(extra),4);
    paintState('ball10',vector);
    el('mixPair0').innerHTML=gauge(a);
    el('mixPair1').innerHTML=gauge(b);
    put('mixWeight0','中途 0　占 '+pct(1-w));put('mixWeight1','中途 1　占 '+pct(w));
    put('stage10','w = '+pct(w)+'　·　合併後的向量長度 '+F(Math.hypot(...vector)));
    put('sum10',F(1-w)+' × '+p0+' + '+F(w)+' × '+p1+' = '+F(p));
    const prob=(1-p)**n;
    put('dark10','理論上 '+n+' 格全暗　'+(prob>0&&prob<.00001?(100*prob).toExponential(3)+'%':F(prob*100)+'%'));
    tryExtra(3,[p,n],prob);
    storeStamp(10,ready(3)+'　中途 1 占 '+pct(w)+'，'+(extra?'加 H':'直接')+'，單格亮 '+pct(p)+'，'+n+' 格全暗機率 '+(prob*100).toPrecision(5)+'%。');
  }
  // 使用時間而非畫面張數推進。跨分頁即暫停，拖曳不改變進度。
  function player(k,range,draw,duration,integer=false){
    const slider=el(range),btn=el('play'+k);
    let frame=null;
    const stop=()=>{
      if(frame!==null)cancelAnimationFrame(frame);
      frame=null;
      btn.textContent=+slider.value===+slider.max?'從頭播放':'播放';
      btn.setAttribute('aria-pressed','false');
    };
    track[k]=stop;
    slider.oninput=()=>{stop();draw();};
    btn.onclick=()=>{
      if(frame!==null){stop();return;}
      el('autoGate').dataset.playing==='yes'&&el('autoGate').click();
      for(const pause of Object.values(track))pause();
      if(+slider.value>=+slider.max)slider.value=slider.min;
      const first=performance.now(),begin=+slider.value;
      const rate=(+slider.max-Number(slider.min))/duration;
      let prev=-1;
      function tick(time){
        const val=clip(begin+(time-first)*rate,+slider.min,+slider.max);
        const now=integer?Math.floor(val):Math.round(val);
        if(now!==prev){slider.value=now;draw();prev=now;}
        if(now>=+slider.max){stop();return;}
        frame=requestAnimationFrame(tick);
      }
      btn.textContent='暫停';btn.setAttribute('aria-pressed','true');
      frame=requestAnimationFrame(tick);
    };
    el('again'+k).onclick=()=>{slider.value=slider.min;stop();draw();};
    slider.ondblclick=()=>{slider.value=slider.max;stop();draw();};
    stop();
  }

  for(const [k,fields,slider,draw,duration] of [
    [8,['j8','n8','basis8'],'step8',render08,5800],
    [9,['bit9','basis9'],'turn9',render09,4700],
    [10,['basis10','count10'],'weight10',render10,6000]
  ]){
    rotate('ball'+k,draw);

    player(k,slider,draw,duration,k===8);
    for(const id of fields)el(id)[id==='j8'?'onchange':'oninput']=draw;
    draw();
  }
  el('trail9').oninput=render09;
  el('trailPhase').oninput=phaseLab;
  player('Phase','phaseRel',phaseLab,7200);
  player('Mix','mixWeight',mixture,6000);
  for(const b of document.querySelectorAll('[data-preset]'))b.addEventListener('click',()=>track.Phase());
  for(const b of document.querySelectorAll('[data-setw]')){
    b.onclick=()=>{el('weight10').value=b.dataset.setw;track[10]();render10();};
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){stop();for(const pause of Object.values(track))pause();}
  });
  for(const k of [8,9,10]){
    el('log'+k).onclick=()=>{
      const memo=el('memo'+(k-7));
      track[k]();
      const line=el('labSnap'+k).textContent;
      if(!memo.value.split('\n').includes(line)){
        memo.value+=(memo.value?'\n':'')+line;
        memo.dispatchEvent(new Event('input',{bubbles:true}));
      }
      put('saved'+k,'已附到本節紀錄，原有文字保留。');
    };
  }

  const predictions=[0,1].flatMap(mode=>{
    const [a,b]=evo.shot(mode);
    return [a[4].q.p,b[4].q.p,evo.mixture(mode).p];
  });
  el('scorePred').onclick=()=>{
    let done=0;
    const reasons=[
      'A 只做一次 H，兩個圓各半。','B 做兩次 H，回到零。','C 的每一條分支沿 Z 都各半。',
      'A 的兩道 H 抵消。','B 在零態後又做 H。','C 讀回中途結果，兩個分支等可能。'
    ];
    predictions.forEach((x,i)=>{
      const val=el('pred'+i).value;
      const hit=val!=='' && +val===x;
      if(hit)done++;
      put('whyPred'+i,val===''?'先預測':(hit?'對。':'再試。')+reasons[i]);
    });
    put('predTotal',done+'/6　'+(done===6?'把 C 的兩種理由寫進 L07。':'回三條電路的演化圖逐步核對，再試一次。'));
  };
  el('clearPred').onclick=()=>{
    predictions.forEach((x,i)=>{el('pred'+i).value='';put('whyPred'+i,'');});
    put('predTotal','已清空這六格，個人紀錄不變。');
  };

}
window.addEventListener('DOMContentLoaded',quantumAtlas);

function investigations() {
  'use strict';
  const getEl = id => document.getElementById(id);
  const put = (id,v) => {getEl(id).textContent=v;};
  const show = n => JSON.stringify(n,(_,v)=>typeof v==='number'&&!Number.isFinite(v)?String(v):v)??'undefined';
  const served = ['http:', 'https:'].includes(location.protocol);
  put('protocol', !served?'目前從本機檔案開啟。可以做 L07，還沒有透過 HTTP 驗證本頁。':
    (window.SHOWCASE?'這是講師網站。請用學生包另建自己的站。':'這一頁由 '+location.host+' 提供。請查署名與站名。'));
  function prepare(){
    const site=getEl('siteName').value;
    const port=Number(getEl('sitePort').value);
    const good=Number.isInteger(port)&&port>=1&&port<=65535&&/^[a-zA-Z0-9_-]{1,36}$/.test(site);
    const link=getEl('siteLink');
    if(!good){
      link.removeAttribute('href');
      put('siteURL','站名只用英數、連字號或底線。埠號限 1 至 65535 的整數。');
      return;
    }
    link.href='http://localhost'+(port===80?'':':'+port)+'/'+site+'/workshop.html';
    put('siteURL',link.href+'　這是你要驗證的網址。這裡只組合文字，不會安裝或啟動服務。');
  }
  getEl('siteName').oninput=getEl('sitePort').oninput=prepare;
  prepare();
  const specs=[
    [[["1100", "1010"], 2], [["10110", "00111"], 2], [["101", "101"], 0], [["0", "1"], 1], [["10", "1"], null], [["", ""], 0]],
    [[[2, 1], [5, 6]], [[100, 2], [203, 204]], [[100, 100], [399, 400]], [[1000, 1], [2001, 2002]], [[100, 0], null], [[1, 2], null], [[2.5, 1], null], [[10001, 1], null]],
    [[[1], 0], [[-1], 1], [[0], null], [["1"], null], [[null], null], [[0.5], null]],
    [[[0.5, 10], 0.0009765625], [[0.25, 2], 0.5625], [[0, 10], 1], [[1, 10], 0], [[0.5, 0], null], [[-0.1, 5], null], [[0.7, 1.5], null], [[0.2, 10001], null]],
    [[[0.5, 0], 0], [[0.5, 180], 1], [[0.5, 90], 0.5], [[0.64, 0], 0.02], [[0.64, -180], 0.98], [[1, 30], 0.5], [[1.2, 0], null], [["0.5", 0], null]],
    [[[[["Z", "Z", 0, 0], ["Z", "X", 0, 0], ["X", "Z", 1, 0], ["X", "X", 1, 0], ["Z", "Z", 1, 1], ["Z", "X", 1, 0], ["X", "Z", 0, 1], ["X", "X", 0, 0]]], [4, 1, 0.25]], [[[]], [0, 0, null]], [[[["Z", "X", 0, 0]]], [0, 0, null]], [[[["X", "X", 1, 0]]], [1, 1, 1]], [[[["Z", "Z", 0, 0], ["Z", "X", 0, 0]]], [1, 0, 0]]]
  ];
  const names=["diffCount","slotsFor","xRead","noLight","probX","checkBits"];
  const same=(a,b)=>Array.isArray(b)
    ? Array.isArray(a)&&a.length===b.length&&b.every((v,i)=>same(a[i],v))
    : (typeof b==='number'?typeof a==='number'&&Math.abs(a-b)<1e-9:a===b);
  specs.forEach((tests,i)=>{window.courseCases['E'+String(i+7).padStart(2,'0')]=tests;});
  const results=[];
  function judge(i) {
    const f=window[names[i]];
    const trials=specs[i];
    let n=0;
    const tab=getEl('tests'+i);
    tab.replaceChildren();
    for(const [args,expected] of trials){
      let actual;
      try{actual=f(...structuredClone(args));}
      catch(err){actual='程式錯誤，請檢查 '+names[i]+' 和 model.js。';}
      const pass=same(actual,expected);
      if(pass)n++;
      const row=tab.insertRow();
      for(const value of [args.map(show).join(', '),show(expected),show(actual),pass?'✓':'×']){
        row.insertCell().textContent=value;
      }
    }
    results[i]=n===trials.length;
    const box=getEl('check'+i);
    box.classList.toggle('bad',!results[i]);
    box.textContent=(window.SHOWCASE?'講師':'本人')+'　'+names[i]+'　'+n+'/'+trials.length+
      (results[i]?'　固定例符合。自訂資料請看「本人測試輸入的結果」，把輸入、實得與判斷加到本節紀錄。已記下就不必重做。':'　到表中比較預期與實得。這一區沒有示範代算。');
  }
  function summary(){
    const s=(window.SHOWCASE?'講師':'本人')+'延伸實作 '+results.filter(Boolean).length+'/6';
    put('taskTotal',s);put('taskEnd',s);
  }
  for(let i=0;i<6;i++){
    judge(i);
    getEl('redo'+i).onclick=()=>{
      location.hash='bench'+i;
      location.reload();
    };
    getEl('run'+i).onclick=()=>{
      const box=getEl('trial'+i);
      try{
        const args=JSON.parse(getEl('args'+i).value);
        if(!Array.isArray(args)||args.length!==specs[i][0][0].length)throw new Error('參數數量不符。');
        const got=window[names[i]](...args);
        box.textContent=got===undefined?'尚未完成這支函式。先存檔並重新載入。':'本人測試輸入的結果　'+show(got);
      }catch(e){box.textContent='請對照參數範例的中括號、半形雙引號與型別，或檢查函式。'+e.message;}
    };
    getEl('example'+i).onclick=()=>{getEl('args'+i).value=show(specs[i][0][0]);};
  }
  summary();
  function risk(){
    const p=Number(getEl('failRate').value),n=Number(getEl('numShots').value);
    const miss=(1-p/200)**n;
    getEl('riskFill').style.width=miss*100+'%';
    put('riskValue','故障率 '+p+'%　'+n+' 格　全暗機率 '+(miss*100).toFixed(3)+'%');
  }
  getEl('failRate').oninput=getEl('numShots').oninput=risk;
  risk();
  function ledger(){
    const n=Number(getEl('batchN').value),j=Number(getEl('cellJ').value);
    if(!Number.isInteger(n)||!Number.isInteger(j)||n<1||n>10000||j<1||j>n){
      put('rngLedger','請讓 n 在 1 至 10000 內，j 在 1 至 n 內。兩者皆為整數。');return;
    }
    let s=42,first,last;
    const mid=2*n+2*j-1;
    for(let i=1;i<=mid+1;i++){
      s=(Math.imul(1664525,s)+1013904223)>>>0;
      if(i===mid)first=s/4294967296;
      if(i===mid+1)last=s/4294967296;
    }
    put('rngLedger','A　1–'+n+'　　B　'+(n+1)+'–'+2*n+'\nC 第 '+j+' 格　中途 #'+mid+
      ' = '+first.toFixed(7)+'　末次 #'+(mid+1)+' = '+last.toFixed(7)+
      '\n直接讀看末次亂數　'+Number(last<.5)+'　　加 H 後由中途讀值決定　'+Number(first<.5));
  }
  getEl('batchN').oninput=getEl('cellJ').oninput=ledger;
  ledger();
  function trace(){
    const raw=getEl('sourceLine').value;
    const slider=getEl('charAt');
    slider.max=raw.length;
    const end=Number(slider.value);
    let field='',quoted=false,out=[],explain='尚未讀取',two=false;
    for(let i=0;i<end;i++){
      const c=raw[i];
      if(two){two=false;explain='這個引號和前一個合成一個字元';}
      else if(quoted&&c==='"'&&raw[i+1]==='"'){field+='"';two=true;explain='一對引號，加入一個字元';}
      else if(c==='"'){quoted=!quoted;explain=quoted?'開始引用':'結束引用';}
      else if(!quoted&&c===','){out.push(field);field='';explain='交出一欄';}
      else{field+=c;explain=c===','?'這個逗號屬於文字':'加入欄位';}
    }
    const ribbon=getEl('strip');
    ribbon.replaceChildren();
    [...raw].forEach((ch,i)=>{
      const b=document.createElement('span');
      b.textContent=ch===' '?'␣':ch;
      b.className=i===end-1?'now':i<end?'seen':'';
      ribbon.append(b);
    });
    put('charLog','讀完 '+end+' / '+raw.length+'　'+explain+'　'+(quoted?'引號內':'引號外')+
      (end===raw.length ?
        '\n讀完末字，已分出 '+out.length+' 欄，末欄暫存 '+show(field)+
        (quoted ? '\n拒收，缺少閉引號。整列不交出。' :
          '\n結尾處理完成，已交出 '+(out.length+1)+' 欄　'+show(out.concat(field))+'。不用再按按鈕。') :
        '\n已交出 '+out.length+' 欄　'+show(out)+'　目前文字 '+show(field)));
  }
  getEl('charAt').oninput=trace;
  getEl('sourceLine').onchange=()=>{getEl('charAt').value=0;trace();};
  for(const delta of [-1,1]){
    getEl(delta===1?'stepChar':'backChar').onclick=()=>{
      const r=getEl('charAt');
      r.value=Number(r.value)+delta;trace();
    };
  }
  trace();
  const bits=specs[5][0][0][0];
  const tbody=getEl('bitsTable');
  function countBits(){
    let kept=0,errors=0;
    const rows=[];
    for(const [i,row] of [...tbody.rows].entries()){
      const [s,,a]=bits[i],b=Number(row.querySelector('.value').value),r=row.querySelector('.basis').value;
      rows.push([s,r,a,b]);
      const valid=s===r;
      if(valid){kept++;errors+=Number(a!==b);}
      if (i === 3) {
        put('count85', '前四筆累計（保留數，相異數）＝ (' + kept + ',' + errors + ')');
      }
      row.cells[5].textContent=!valid?'捨棄':a===b?'保留':'保留，有差異';
    }
    put('bitSummary','保留 '+kept+'　相異 '+errors+'　比例 '+(kept?(errors/kept*100).toFixed(2)+'%':'無法估計'));
    getEl('args5').value=show([rows]);
    put('trial5', '表格已送入八筆，請按「執行自己的函式」重新計算。');
  }
  function resetBits(invert=false){
    tbody.replaceChildren();
    bits.forEach(([s,r,a,b],i)=>{
      const tr=tbody.insertRow();
      for(const val of [i+1,s,a])tr.insertCell().textContent=val;
      for(const [kind,value,options] of [['basis',invert?(s==='X'?'Z':'X'):r,['Z','X']],['value',b,[0,1]]]){
        const sel=document.createElement('select');
        sel.className=kind;
        sel.setAttribute('aria-label','第 '+(i+1)+' 筆'+(kind==='basis'?'接收基底':'接收值'));
        for(const v of options)sel.add(new Option(v,v));
        sel.value=value;
        sel.onchange=countBits;
        tr.insertCell().append(sel);
      }
      tr.insertCell();
    });
    countBits();
  }
  resetBits();
  getEl('resetBits').onclick=()=>resetBits();
  getEl('invertBits').onclick=()=>resetBits(true);
}
window.addEventListener('DOMContentLoaded',investigations);


// 將學員提出的一支純函式交給短時間運作的 Worker。主頁只取得測試值。
function isolateTrial(payload) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('sandbox', 'allow-scripts');
    const workerMain = () => {
      self.onmessage = ({data}) => {
        try {
          const candidate = Function(...data.args, '"use strict";\n' + data.body);
          const results = data.inputs.map(args => candidate(...args));
          let walls = null;
          if (data.name === 'L08' || data.name === 'L11') {
            const create = Function('return ('+data.engine+')')();
            const gate = (a,b) => [(a+b)/Math.SQRT2,(a-b)/Math.SQRT2];
            const pick = u => Number(u < .5);
            const evo = create(data.name === 'L11' ? candidate : gate,
                               data.name === 'L08' ? candidate : pick);
            try { walls = evo.batch(42,false); } catch { walls = false; }
          }
          self.postMessage({results,walls});
        } catch(error) {
          self.postMessage({error:String(error.message || error).slice(0,240)});
        }
      };
    };
    function relay() {
      let worker, url;
      window.onmessage = ({source,data}) => {
        if (source !== parent) return;
        try {
          url = URL.createObjectURL(new Blob([data.script],{type:'text/javascript'}));
          worker = new Worker(url);
          const finish = value => {
            worker.terminate();
            URL.revokeObjectURL(url);
            parent.postMessage(value,'*');
          };
          worker.onmessage = e => finish(e.data);
          worker.onerror = e => finish({error:e.message || '試跑失敗，請核對語法。'});
          worker.postMessage(data.payload);
          setTimeout(()=>finish({error:'已停止超時的程式，請查迴圈的停止條件。'}),1150);
        } catch(error) {
          parent.postMessage({error:error.message},'*');
        }
      };
    }
    const policy = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'";
    frame.srcdoc = '<meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>('+
      relay.toString()+')();<\/script>';
    let timeout;
    const end = (value, issue) => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
      frame.remove();
      if (issue) reject(Error(issue));
      else resolve(value);
    };
    function receive(event) {
      if (event.source !== frame.contentWindow) return;
      const v = event.data;
      end(v, v?.error || (!Array.isArray(v?.results) ? '回傳資料不完整。' : ''));
    }
    window.addEventListener('message',receive);
    frame.onload=()=>frame.contentWindow.postMessage({
      script:'('+workerMain.toString()+')();',
      payload:{...payload,engine:createEvolution.toString()}
    },'*');
    timeout=setTimeout(()=>end(null,'試跑逾時。請檢查迴圈，或在自己的 model.js 逐項測試。'),3500);
    document.body.append(frame);
  });
}

function practiceAI() {
  const el = id => document.getElementById(id);
  const $all = selector => Array.from(document.querySelectorAll(selector));
  const equal = (x,y) => Array.isArray(y)
    ? Array.isArray(x) && x.length === y.length && y.every((v,i)=>equal(x[i],v))
    : typeof y==='number' ? typeof x==='number' && Math.abs(x-y)<1e-9 : x===y;
  const show = value => JSON.stringify(value,(_,n)=>typeof n==='number'&&!Number.isFinite(n)?String(n):n) ?? 'undefined';
  const bank=window.courseCases;
  const blocks=$all('.ai7');
  const checked=new Map();
  const displayName=window.WALL_NAME || '我的光牆';
  const prefix='w02-v7:'+location.href.split(/[?#]/)[0]+':'+displayName+':';
  const starter="window.WALL_NAME = \"我的光牆\";\n\n// 修改引號內的名字。每節分兩次操作，先做上半部 L，再做下半部 E。每次只換指定函式裡有註解的那行。\n\n// L07　亮格比例\nfunction L07(ones, rounds) {\n  return undefined; // L07\n}\n\n// L08　量測一次\nfunction L08(u) {\n  return undefined; // L08\n}\n\n// L09　讀出指針正負\nfunction L09(bit) {\n  return undefined; // L09\n}\n\n// L10　混合兩支機率\nfunction L10(w, a, b) {\n  return undefined; // L10\n}\n\n// L11　哈達瑪閘\nfunction L11(a, b) {\n  return undefined; // L11\n}\n\n// L12　基底篩選\nfunction L12(send, read) {\n  return undefined; // L12\n}\n\n// 第二組，依 E07 至 E12 分別完成。上半部的 L 函式照常保留。\n\n// E07　同樣亮兩格，究竟要換幾格？\nfunction diffCount(a, b) {\n  return undefined; // E07\n}\n\n// E08　從第 201 個亂數追到第 400 個\nfunction slotsFor(n, j) {\n  return undefined; // E08\n}\n\n// E09　讓右針回答第二種讀法\nfunction xRead(sign) {\n  return undefined; // E09\n}\n\n// E10　全暗的機率和程式正確的機率有何不同？\nfunction noLight(p, n) {\n  return undefined; // E10\n}\n\n// E11　只拿到一張亮格比例表，能算出第二欄嗎？\nfunction probX(p, degrees) {\n  return undefined; // E11\n}\n\n// E12　從八筆收發紀錄找出真正能用的分母\nfunction checkBits(rows) {\n  return undefined; // E12\n}\n";
  const catalog=[
  {
    "key": "L07",
    "name": "L07",
    "args": [
      "ones",
      "rounds"
    ],
    "sig": "L07(ones, rounds)",
    "stub": "function L07(ones, rounds) {\n  return undefined; // L07\n}",
    "bad": "return ones / rounds;"
  },
  {
    "key": "L08",
    "name": "L08",
    "args": [
      "u"
    ],
    "sig": "L08(u)",
    "stub": "function L08(u) {\n  return undefined; // L08\n}",
    "bad": "if (!Number.isFinite(u) || u < 0 || u >= 1) return null;\nreturn u <= 0.5 ? 1 : 0;"
  },
  {
    "key": "L09",
    "name": "L09",
    "args": [
      "bit"
    ],
    "sig": "L09(bit)",
    "stub": "function L09(bit) {\n  return undefined; // L09\n}",
    "bad": "return bit;"
  },
  {
    "key": "L10",
    "name": "L10",
    "args": [
      "w",
      "a",
      "b"
    ],
    "sig": "L10(w, a, b)",
    "stub": "function L10(w, a, b) {\n  return undefined; // L10\n}",
    "bad": "return w * a + (1 - w) * b;"
  },
  {
    "key": "L11",
    "name": "L11",
    "args": [
      "a",
      "b"
    ],
    "sig": "L11(a, b)",
    "stub": "function L11(a, b) {\n  return undefined; // L11\n}",
    "bad": "const u = (a + b) / Math.SQRT2;\nreturn [u, (u - b) / Math.SQRT2];"
  },
  {
    "key": "L12",
    "name": "L12",
    "args": [
      "send",
      "read"
    ],
    "sig": "L12(send, read)",
    "stub": "function L12(send, read) {\n  return undefined; // L12\n}",
    "bad": "return send === read;"
  },
  {
    "key": "E07",
    "name": "diffCount",
    "args": [
      "a",
      "b"
    ],
    "sig": "diffCount(a, b)",
    "stub": "function diffCount(a, b) {\n  return undefined; // E07\n}",
    "bad": "return Math.abs(a.split(\"1\").length - b.split(\"1\").length);"
  },
  {
    "key": "E08",
    "name": "slotsFor",
    "args": [
      "n",
      "j"
    ],
    "sig": "slotsFor(n, j)",
    "stub": "function slotsFor(n, j) {\n  return undefined; // E08\n}",
    "bad": "return [2 * n + j, 2 * n + j + 1];"
  },
  {
    "key": "E09",
    "name": "xRead",
    "args": [
      "sign"
    ],
    "sig": "xRead(sign)",
    "stub": "function xRead(sign) {\n  return undefined; // E09\n}",
    "bad": "return (1 - sign) / 2;"
  },
  {
    "key": "E10",
    "name": "noLight",
    "args": [
      "p",
      "n"
    ],
    "sig": "noLight(p, n)",
    "stub": "function noLight(p, n) {\n  return undefined; // E10\n}",
    "bad": "return 1 - p ** n;"
  },
  {
    "key": "E11",
    "name": "probX",
    "args": [
      "p",
      "degrees"
    ],
    "sig": "probX(p, degrees)",
    "stub": "function probX(p, degrees) {\n  return undefined; // E11\n}",
    "bad": "return 0.5 - p * Math.cos(degrees * Math.PI / 180);"
  },
  {
    "key": "E12",
    "name": "checkBits",
    "args": [
      "rows"
    ],
    "sig": "checkBits(rows)",
    "stub": "function checkBits(rows) {\n  return undefined; // E12\n}",
    "bad": "return [rows.length, 0, 0];"
  }
];
  const ref=window.wallLab.evo.batch(42,false);
  const task = mode => catalog.find(x=>x.key===mode);
  function trimMargin84(text) {
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (!lines.length) return '';
    // 樣板字串或跨行字串裡的空白可能是資料。保留每行原樣。
    if (text.includes('\x60') || /\\\r?\n/.test(text)) return lines.join('\n');
    let prefix = lines[0].match(/^[ \t]*/)[0];
    for (const line of lines) {
      if (!line.trim()) continue;
      while (!line.startsWith(prefix)) prefix = prefix.slice(0, -1);
    }
    return lines.map(line => line.slice(prefix.length)).join('\n');
  }
  const format = (name,args,body) => {
    const preserve = body.includes('\x60') || /\\\r?\n/.test(body);
    const lines = preserve ? body : body.split('\n').map(line => line ? '  ' + line : '').join('\n');
    return 'function ' + name + '(' + args.join(', ') + ') {\n' + lines + '\n}';
  };
  function parse(raw,meta) {
    let body = trimMargin84(raw);
    const fence = body.trim().match(/^\x60{3}(?:javascript|js)?[ \t]*\n([\s\S]*?)\n\x60{3}$/i);
    if (fence) body = trimMargin84(fence[1]);
    if(!body)throw Error('先貼上 '+meta.name+' 的 JavaScript。');
    if(body.length>6000)throw Error('只需要這一支函式，請移除說明文字。');
    const match=body.trim().match(/^function\s+([\w$]+)\s*\(([^)]*)\)\s*\{([\s\S]*)\}\s*;?$/);
    if(match) {
      if(match[1]!==meta.name || match[2].replace(/\s/g,'')!==meta.args.join(',')) {
        throw Error('貼錯位置或參數不同。這裡需要 '+meta.sig+'。');
      }
      body=trimMargin84(match[3]);
    }
    if(!/\breturn\b/.test(body))throw Error('沒有 return。請貼上函式本體，保留回傳值。');
    if(/\b(?:window|document|globalThis|fetch|importScripts|postMessage|self|eval|Function|constructor|prototype|__proto__|navigator|location|import|export|XMLHttpRequest|WebSocket|Worker|localStorage|indexedDB|setTimeout|setInterval|alert|require|prompt|process|this|new|async|await|class|function)\b/.test(body)) {
      throw Error('本題只收純計算。請移除網路、檔案、畫面操作、巢狀函式或其他額外指令。');
    }
    return body;
  }

  function appendix(i,text) {
    const field=el('memo'+i);
    field.value += (field.value ? '\n\n' : '')+text;
    field.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function draftModel() {
    let content=starter.replace(/^window\.WALL_NAME = [^\n]+/,()=> 'window.WALL_NAME = '+JSON.stringify(displayName)+';');
    for(const meta of catalog){
      const choice=checked.get(meta.key);
      const orig=window[meta.name];
      const body=choice?.body;
      const source=body ? format(meta.name,meta.args,body) :
        !window.SHOWCASE && typeof orig==='function' ? orig.toString() : null;
      if(source) content=content.replace(meta.stub,()=>source);
    }
    return content;
  }
  function badge() {
    const keys=Array.from(checked.keys());
    for(const n of $all('.draft7')) {
      if (window.SHOWCASE) {
        n.textContent=keys.length ? '講師示範 '+keys.join('、')+'。僅供示範，請在學生副本下載 model.js。' : '講師示範站不提供 model.js 匯出。';
        continue;
      }
      n.textContent=keys.length?'待匯出 '+keys.join('、')+'。檔案進度仍看頁首。':'尚無已採用的試跑版本。';
    }
    for(const n of $all('.export7'))n.disabled=!keys.length || window.SHOWCASE===true;
  }
  function exportFile(){
    if(!checked.size || window.SHOWCASE)return;
    if(catalog.some(m=>!checked.has(m.key) && typeof window[m.name]!=='function')){
      $all('.draft7').forEach(n=>n.textContent='本人檔案有函式未載入，請先備份並修正原檔，避免遺失程式。');
      return;
    }
    const f=new Blob([draftModel()],{type:'text/javascript;charset=utf-8'});
    const a=document.createElement('a');
    a.download='model.js';
    a.href=URL.createObjectURL(f);
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),8000);
    $all('.draft7').forEach(n=>n.textContent='已要求下載。請備份原檔、放回本人資料夾，確認名稱 model.js，再重新整理。');
  }
  $all('.export7').forEach(button=>button.onclick=exportFile);
  for(const block of blocks){
    const key=block.dataset.key;
    const meta=task(key);
    const get=className=>block.querySelector('.'+className);
    const code=get('paste7');
    const prediction=get('guess7');
    const origin=get('origin7');
    const verdict=get('verdict7');
    const explain=get('explain7');
    const confirm=get('accept7');
    const archive=get('archive7');
    const main=key[0]==='L';
    const i=Number(key.slice(1))-7;
    const prompt=el((main?'ask':'extendAsk')+i);
    const trials=bank[key];
    let last=null;
    let ticket=0;
const samples = {
      L07: [2, 5], E07: ['010','100'],
      L08: [0.4], E08: [4, 2],
      L09: [1], E09: [-1],
      L10: [0.2, 0.5, 1], E10: [0.25, 3],
      L11: [0.8, -0.6], E11: [0.64, 60],
      L12: ['X', 'Z'], E12: [[['Z','Z',1,0],['X','Z',1,1]]]
    };
    const testBox = document.createElement('details');
    testBox.id = 'custom35' + key;
    testBox.className = 'more';
    testBox.innerHTML = '<summary>用自訂資料試草稿（採用前）</summary>' +
      '<p>這裡只跑上方貼上區的程式。中括號內依序放參數，字串用半形雙引號。' +
      '按下方按鈕後，請自己比較預測和實得。若不同，先查原因再決定要不要採用。' +
      '下方的「執行自己的函式」另讀上次載入的 model.js，放回檔案並重整後才會更新。</p>' +
      '<p>電腦儲存小數時，末幾位可能有微小誤差。例如 0.6000000000000001 和 0.6 相差小於十億分之一，本題組固定測試視為相符。請保留原值計算。</p>' +
      '<label>自訂輸入 <input class="args35" type="text" maxlength="2000" spellcheck="false"></label>' +
      '<label>我預測會得到 <input class="estimate35" type="text" maxlength="300" placeholder="先獨立驗算，再填入預測"></label>' +
      '<button class="run35" type="button">試跑這筆草稿</button>' +
      '<output class="out35" role="status"></output>';
    verdict.after(testBox);
    const customInput = get('args35');
    const estimate = get('estimate35');
    const customResult = get('out35');
    customInput.value = JSON.stringify(samples[key]);
    let trace35 = '';
    let revision35 = 0;
    function clear35() {
      revision35 += 1;
      trace35 = '';
      customResult.textContent = '';
    }
    customInput.oninput = estimate.oninput = clear35;
    get('run35').onclick = async () => {
      clear35();
      const current = revision35;
      if (!estimate.value.trim()) {
        customResult.textContent = '先寫下這一筆的預測。';
        return;
      }
      let args;
      try {
        args = JSON.parse(customInput.value);
      } catch {
        customResult.textContent = '請用半形中括號包住參數。文字需要半形雙引號。';
        return;
      }
      if (!Array.isArray(args) || args.length !== meta.args.length) {
        customResult.textContent = meta.sig + ' 需要 ' + meta.args.length + ' 個參數。';
        return;
      }
      try {
        const body = parse(code.value, meta);
        customResult.textContent = '試跑中…';
        const {results} = await isolateTrial({body,args:meta.args,name:meta.name,inputs:[args]});
        if (revision35 !== current) return;
        trace35 = '草稿自訂測試　' + key + ' 輸入 ' + JSON.stringify(args) +
          '，預測 ' + estimate.value.trim() + '，實得 ' + String(show(results[0])).slice(0,500);
        customResult.textContent = trace35 + '。請把比較結果寫進採用或退回的理由。';
      } catch (err) {
        if (revision35 === current) customResult.textContent = '未完成試跑。' + err.message;
      }
    };

    const retry=get('retry7');
    const grid=get('grid7');
    const fix=get('fix7');
    function tell(s,bad=false){
      verdict.textContent=s;
      verdict.classList.toggle('bad',bad);
    }
    function preserve() {
      try {
        localStorage.setItem(prefix+key,JSON.stringify([code.value,prediction.value,origin.value,explain.value]));
      }catch{get('warn7').textContent='瀏覽器限制暫存，切換頁面前請另存草稿。';}
    }
    try {
      const saved=JSON.parse(localStorage.getItem(prefix+key));
      if(saved) [code.value,prediction.value,origin.value,explain.value]=saved;
    }catch{}
    const invalidate=()=>{
      clear35();
      ticket++;
      last=null;
      checked.delete(key);
      grid.replaceChildren();
      retry.hidden=true;
      get('mini7').hidden=true;
      confirm.disabled=archive.disabled=true;
      tell('內容已變更，請重新試跑。');
      preserve();
      badge();
    };
    code.oninput=invalidate;
    prediction.oninput=invalidate;
    origin.onchange=preserve;
    explain.oninput=preserve;
    get('mistake7').onclick=()=>{
      if(code.value.trim() && !window.confirm('要以這題的錯例取代貼上區嗎？本人檔案不會改變。'))return;
      code.value=meta.bad;
      origin.value='教材錯例';
      invalidate();
    };
    document.querySelector('[data-target="'+key+'"]').onclick=()=>{
      if(code.value.trim() && !window.confirm('要把頁內示範放入貼上區嗎？本人檔案不會改變。'))return;
      code.value=el((main?'code':'extendCode')+i).textContent;
      origin.value='教材示範';
      code.focus();
      invalidate();
    };
    get('load7').onclick=()=>{
      if(window.SHOWCASE){tell('講師站沒有本人檔案，請解壓學員包操作。',true);return;}
      if(typeof window[meta.name]!=='function'){tell('本人檔案未載入，請核對 model.js。',true);return;}
      if(code.value.trim() && !window.confirm('要用本人現有函式取代貼上區嗎？'))return;
      code.value=window[meta.name].toString();
      origin.value='自行撰寫';
      invalidate();
    };
    function discuss(issue) {
      fix.textContent=prompt.textContent.trim()+'\n\n我的 '+meta.sig+' 遇到下列問題。\n'+
        issue+'\n目前的程式如下。\n'+code.value.trim()+
        '\n請先用這筆輸入逐行算出錯在哪，再只改必要部分，保留函式名稱和參數。另提一筆新反例。';
      retry.hidden=false;
    }
    get('test7').onclick=async()=>{
      invalidate();
      const marker=ticket;
      const raw=code.value;
      if(!prediction.value.trim()){tell('請先寫你認為會得到的結果與理由，再試跑。',true);prediction.focus();return;}
      try{
        const body=parse(raw,meta);
        tell('逐筆驗算中…');
        const {results,walls}=await isolateTrial({body,args:meta.args,name:meta.name,inputs:trials.map(t=>t[0])});
        if(marker!==ticket)return;
        let hits=0, first='';
        for(const [idx,[args,expected]] of trials.entries()) {
          const got=results[idx],ok=equal(got,expected);
          const row=grid.insertRow();
          const actual=show(got).slice(0,130);
          const label=args.map(show).join(', ');
          if(ok)hits++;
          else if(!first)first=meta.name+'('+label+') 應得 '+show(expected)+'，實得 '+actual+'。';
          for(const part of [label,show(expected),actual,ok?'✓':'×'])row.insertCell().textContent=part;
        }
        if(walls === false || (walls && !equal(walls,ref)))first=first||'種子 42 的三條電路與逐格基準不同，請檢查中途量測及振幅。';
        const pass=!first && hits===trials.length;
        const status=hits+'/'+trials.length+'　'+(pass?'試跑通過。尚未更新檔案。':first);
        last={pass,body,status,usage:raw};
        tell(status,!pass);
        confirm.disabled=!pass;
        archive.disabled=false;
        if(!pass) {discuss(first);return;}
        const view=main && [1,4].includes(i) ? '此圖使用你的 '+meta.name+' 重算。' :
          '此圖重播同一批電路。'+meta.name+' 的結果在下表，不改變原始燈號。';
        get('mini7').hidden=false;
        get('caption7').textContent=view;
        window.replayTrial7(get('tiles7'),walls||ref,key,view);
      }catch(err){
        if(marker!==ticket)return;
        const msg='未完成試跑。'+err.message;
        tell(msg,true);
        last={pass:false,status:msg,usage:raw};
        archive.disabled=!raw.trim();
        discuss(msg);
      }
    };
    function log(adopt) {
      if(!last||last.usage!==code.value || (adopt&&!last.pass))return;
      if(!origin.value || !explain.value.trim()){
        tell('請選擇程式來源，並寫下採用或退回的理由。',true);
        return;
      }
      if(adopt){
        if(origin.value==='教材錯例'){tell('請確認修正後的程式來源。',true);return;}
        checked.set(key,last);
      }
      appendix(i,[key+'　'+origin.value+'　'+(adopt?'採用':'保留測試紀錄'),
        '預測　'+prediction.value,'題目　'+prompt.textContent.trim(),
        '候選程式',code.value,'驗算　'+last.status,...(trace35?[trace35]:[]),'判斷　'+explain.value].join('\n'));
      if (window.SHOWCASE) {
        tell('已附到講師示範紀錄。僅供示範，請在學生副本採用並下載 model.js。');
        return;
      }
      tell(adopt ? '已附到本節紀錄並列入匯出。請在重新載入前先下載 model.js。' : '已附到本節紀錄，未列入匯出。');
      badge();
    }
    archive.onclick=()=>log(false);
    confirm.onclick=()=>log(true);
  }
  badge();
  el('submitFirst7').onclick=()=>{
    const n=el('chance7').value;
    if(!n){el('guessFeedback7').textContent='先選一個機率。';return;}
    const first=el('guessFeedback7').dataset.first;
    if(!first){
      el('guessFeedback7').dataset.first=n;
      appendix(2,'例題核對　中途讀到 0，H 旋轉到 90°。本輪初選 '+n+'%。驗算後，直接亮燈機率為 (1 − 0.5) / 2 = 25%。');
    }
    el('guessFeedback7').textContent='例題首次選 '+(first||n)+'%，這次選 '+n+'%。'+(n==='25'?'算對了。':'再核對分子。')+
      ' (1 − 0.5) / 2 = 0.25。把中途讀值換成 1，z 變成 −0.5，再算一遍。';
  };
}
window.addEventListener('DOMContentLoaded', practiceAI);


// 2.0　固定的教學參照，不使用或覆寫學員待完成的 L11。
(() => {
  const half = Math.SQRT1_2;
  const starts = [[half,half],[half,-half],[1,0],[0,1]];
  const labels = ['加態','減態','零態','一態'];
  const panel = document.querySelector('#compare8');
  const work = document.querySelector('#work8');
  const picks = [...document.querySelectorAll('[data-in8]')];
  const num = v => Math.abs(v)<1e-10 ? '0' : String(Number(v.toFixed(4))).replace('-','−');
  function state([a,b], title) {
    const marks = [a,b].map((v,i) => {
      const x = 45 + i*90, r = 29*Math.abs(v), y = 36 - 29*v;
      const color = v<0 ? '#a53b1d' : '#006965';
      let m = '<circle cx="'+x+'" cy="36" r="29" stroke="#8398a8" fill="white"/>';
      if (r > 1e-9) {
        m += '<circle cx="'+x+'" cy="36" r="'+r+'" fill="'+color+'" opacity=".21"/>';
        m += '<path stroke="'+color+'" stroke-width="2" d="M'+x+' 36V'+y+'"/>';
        m += '<circle cx="'+x+'" cy="'+y+'" r="2.4" fill="'+color+'"/>';
      }
      return m;
    }).join('');
    return '<div><p>'+title+'</p><svg aria-hidden="true" class="q8svg pair8" viewBox="0 0 180 72">'+marks+
      '</svg><div>振幅　('+num(a)+', '+num(b)+')</div><div>直接讀到 1　'+num(100*b*b)+'%</div></div>';
  }
  let which, v, step;
  function show(i) {
    which = i;
    step = 0;
    v = starts[i];
    picks.forEach((p,j) => p.setAttribute('aria-pressed',String(j===i)));
    panel.innerHTML = state(v,labels[i]+' · 準備完畢')+'<div class="wait8"><span>先預測，再按</span><span>「做一次 H」。</span></div>';
    work.textContent = '還沒做 H。若此刻直接量測，右圓的面積占幾成？';
  }
  picks.forEach((p,i) => p.onclick = () => show(i));
  document.querySelector('#reset8').onclick = () => show(which);
  document.querySelector('#doH8').onclick = () => {
    const [a,b] = v;
    const out = [(a+b)/Math.SQRT2,(a-b)/Math.SQRT2];
    step++;
    panel.innerHTML = state(v,'這一步的輸入') + state(out,'第 '+step+' 道 H 的輸出');
    work.textContent = '左圓　['+num(a)+' + ('+num(b)+')] / √2 ≈ '+num(out[0])+'。'+
      '右圓　['+num(a)+' − ('+num(b)+')] / √2 ≈ '+num(out[1])+
      '。平方後讀到 1 的機率為 '+num(out[1]*out[1]*100)+'%。顯示值取到小數第 4 位。';
    v = out;
  };
  show(0);
})();

document.querySelectorAll('a[href="#allgates8"],a[href="#tele8"]').forEach(link => {
  link.addEventListener('click', () => { document.querySelector(link.hash).open = true; });
});
if (location.hash === '#tele8' || location.hash === '#allgates8') {
  document.querySelector(location.hash).open = true;
}


// §2.0.3 見 lab/dual.js


document.querySelectorAll('[data-memo84]').forEach(button => {
  button.addEventListener('click', () => {
    const note = document.getElementById(button.dataset.memo84);
    const end = note.value.length;
    note.focus();
    note.setSelectionRange(end, end);
    note.scrollTop = note.scrollHeight;
  });
});

;

// 表 2.0a 第四列。兩個數皆為實數振幅。
(() => {
  function afterH84(a, b) {
    const right = (a - b) / Math.SQRT2;
    return right ** 2;
  }

  const get = id => document.getElementById(id);
  const pressed = (id, flag) => get(id).setAttribute('aria-pressed', String(flag));
  let scale = 1;
  let sign = 1;

  function mathSymbol(letter) {
    const variable = document.createElement('var');
    variable.className = 'symbol87';
    variable.textContent = letter;
    return variable;
  }

  function draw() {
    for (const i of [0, 1]) {
      const length = (i ? 8 : 6) * scale;
      const radius = 10 * scale;
      const direction = i ? sign : 1;
      const tip = 99 - 7 * length * direction / scale;
      get('needle84-' + i).setAttribute('y2', tip);
      get('tip84-' + i).setAttribute('cy', tip);
      get('length84-' + i).textContent  = '針長 ' + length + ' mm';
      get('radius84-' + i).textContent = '半徑 ' + radius + ' mm';
      const percent = Math.round(100 * (length / radius) ** 2);
      get('ratio84-' + i).replaceChildren(
        String(length ** 2), mathSymbol('π'), ' / ',
        String(radius ** 2), mathSymbol('π'), ' = ' + percent + '%'
      );
    }
    get('scale84').textContent = '外圓半徑改為 ' + (scale === 1 ? 20 : 10) + ' 毫米';
    pressed('scale84', scale === 2);
    pressed('flip84', sign < 0);
    get('note84').replaceChildren(
      '振幅 (0.6, ' + (sign > 0 ? '0.8' : '−0.8') + ')　直接量測　',
      mathSymbol('P'), '(0) = 36%　', mathSymbol('P'), '(1) = 64%'
    );
  }

  get('flip84').onclick = () => { sign *= -1; draw(); };
  get('scale84').onclick = () => { scale = 3 - scale; draw(); };
  get('reset84').onclick = () => { sign = 1; scale = 1; draw(); };
  draw();

  function calculate(b) {
    pressed('up84', b > 0);
    pressed('down84', b < 0);
    const probabilities = [b ** 2, afterH84(0.6, b)];
    document.querySelectorAll('#work84 .meter84').forEach((row, i) => {
      const result = Math.round(100 * probabilities[i]) + '%';
      row.querySelector('i').style.width = result;
      row.querySelector('b').textContent = result;
    });
    get('calc84').replaceChildren(
      '原來的差 ' + (b > 0 ? '−0.2' : '1.4') +
      '　做完 H 的右振幅 ≈ ' + ((0.6 - b) / Math.SQRT2).toFixed(4) + '　',
      mathSymbol('P'), '(1) = ' + probabilities[1].toFixed(2)
    );
  }
  get('up84').onclick = () => calculate(0.8);
  get('down84').onclick = () => calculate(-0.8);
  calculate(0.8);
})();

// §2.0.6 這一頁的兩種驗算。上方列舉分支，下方只走一次。
(() => {
  const el = id => document.getElementById(id);
  const r = 1 / Math.SQRT2;
  const pairs = [[0.6, 0.8], [r, r], [1, 0]];
  const pct = x => Math.round(100 * x) + '%';
  const probabilityAfterH = (a, b) => ((a - b) / Math.SQRT2) ** 2;

  function readOnce(a, b, u) {
    const p1 = b * b;
    const bit = u < p1 ? 1 : 0;
    const next = bit === 1 ? [0, 1] : [1, 0];
    return { p1, bit, next };
  }
  function circles(values) {
    return values.map((v, i) => {
      const radius = 22 * Math.abs(v);
      return `<svg viewBox="0 0 52 70" width="52" height="70" aria-hidden="true">
        <circle cx="26" cy="25" r="22" fill="white" stroke="#385769"/>
        <circle cx="26" cy="25" r="${radius}" fill="${i ? '#bd551f' : '#186597'}"/>
        <text x="26" y="65" font-size="14" text-anchor="middle" fill="#163449">${i}</text>
      </svg>`;
    }).join('');
  }
  function display(index) {
    const [a, b] = pairs[index];
    let total = 0;
    const direct = probabilityAfterH(a, b);
    el('paths85').innerHTML = [null, 0, 1].map(bit => {
      const keep = bit === null;
      const p = keep ? 1 : (bit === 0 ? a * a : b * b);
      const title = keep ? '不量，保留振幅' : '中途讀到 ' + bit;
      if (p === 0) {
        return `<div><b>${title}</b><span>機率 0%，這條路不會發生。跳過正規化。</span></div>`;
      }
      const input = keep ? [a, b] : bit === 0 ? [1, 0] : [0, 1];
      const label = keep && index === 1 ? '(r, r)' : '(' + input.join(', ') + ')';
      const final = probabilityAfterH(...input);
      if (!keep) total += p * final;
      const detail = keep ? '兩個振幅一起運算' : '這條路占 ' + pct(p);
      const term = keep ? '直接算右振幅再平方' : pct(p) + ' × ' + pct(final) + ' ＝ ' + pct(p * final);
      return `<div>
        <span><b>${title}</b><br>${detail}</span>
        <span class="pair85">${circles(input)}<span>送入 H<br>${label}</span></span>
        <span><b>做完 H，讀到 1 的機率為 ${pct(final)}</b><br>${term}</span>
      </div>`;
    }).join('');
    el('weighted85').textContent = '末次讀到 1　中途沒量 ' + pct(direct) + '　／　中途有量，合計 ' + pct(total);
    document.querySelectorAll('[data-pair85]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.pair85) === index));
    });
  }
  document.querySelectorAll('[data-pair85]').forEach(button => {
    button.onclick = () => display(Number(button.dataset.pair85));
  });
  document.querySelectorAll('[data-u85]').forEach(button => {
    button.onclick = () => {
      const { p1, bit, next } = readOnce(0.6, 0.8, Number(button.dataset.u85));
      el('single85').textContent = 'u = ' + button.dataset.u85 + '　p1 ≈ ' + p1.toFixed(2) +
        '　bit = ' + bit + '　next = [' + next.join(', ') + ']';
    };
  });
  display(0);
  function revealSection() {
    if (['#snapshot85', '#trace85'].includes(location.hash)) {
      el('csvMore').open = true;
      el(location.hash.slice(1)).scrollIntoView();
    }
  }
  window.addEventListener('hashchange', revealSection);
  revealSection();

  // 工作區保留原來的驗算規則。圖旁只讀回實際判定，不另猜批次。
  function showStatus() {
    el('status85').textContent = el('last').textContent.trim() + ' ' + el('verdict').textContent.trim();
  }
  const monitor = new MutationObserver(showStatus);
  for (const id of ['last', 'verdict']) {
    monitor.observe(el(id), { childList: true, characterData: true, subtree: true });
  }
  showStatus();
})();


// Keep a single selected display equation readable when pasted as plain text.
document.addEventListener('copy', event => {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !event.clipboardData) return;
  const range = selection.getRangeAt(0);
  const root = range.commonAncestorContainer;
  const block = (root.nodeType === 1 ? root : root.parentElement)
    .closest('.mathrow87, .ket87, .calc87, .root87');
  if (!block) return;
  const formula = block.matches('.root87') ? block : block.querySelector('math[data-linear]');
  if (!formula) return;
  const compact = s => s.replace(/\s+/g, '');
  if (compact(range.toString()) !== compact(block.textContent)) return;
  const label = block.querySelector('span')?.textContent ||
    (block.classList.contains('calc87') ? block.firstChild.textContent.trim() : '');
  const prefix = label && block.firstChild !== formula ? label + ' ' : '';
  event.clipboardData.setData('text/plain', prefix + formula.dataset.linear);
  event.preventDefault();
});

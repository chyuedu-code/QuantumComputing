// W02 §2.0.3、§2.5.5 共用兩套本機引擎。
// 這裡不執行編輯器輸入的程式。編輯器另有獨立的 Worker。
window.W02Lab = (() => {
  let modulePromise;
  async function load() {
    if (typeof QuantumCircuit !== "function" || typeof load_stim_module !== "function") {
      throw Error("請確認 lab 資料夾包含 quantum-circuit.min.js 與 stim.js。");
    }
    const stim = await (modulePromise ||= load_stim_module());
    function evaluate(engine, start, hCount, read = false) {
      if (engine === "quantum-circuit") {
        const c = new QuantumCircuit(1);
        let col = 0;
        if (start) c.addGate("x", col++, 0);
        for (let i = 0; i < hCount; i++) c.addGate("h", col++, 0);
        c.run();
        return read ? Number(c.measure(0)) : c.probability(0);
      }
      if (engine !== "Stim") throw Error("無此引擎");
      const sim = new stim.TableauSimulator();
      try {
        stim.labPrepare(sim, 1);
        if (start) sim.X(0);
        for (let i = 0; i < hCount; i++) sim.H(0);
        if (read) return Number(sim.measure(0));
        // v0.3 的 WASM 介面以三進位編碼 x+1、y+1、z+1。最高位是 z+1。
        const z = Math.floor(stim.labBloch(sim, 0) / 9) - 1;
        return (1 - z) / 2;
      } finally {
        sim.delete();
      }
    }
    return evaluate;
  }
  return { load, engines: ["quantum-circuit", "Stim"] };
})();

(() => {
  const byId = id => document.getElementById(id);
  const frame = byId("labFrame");
  const state = byId("state81");
  const ready = [false, false];
  const controls = [byId("zero81"), byId("one81")];
  async function measure81(value) {
    controls.forEach(b => b.disabled = true);
    const outputs = [byId("out" + value + "81"), byId("stim" + value + "81")];
    state.textContent = "兩套引擎正在分別量測…";
    try {
      const evaluate = await W02Lab.load();
      const readings = W02Lab.engines.map(name => evaluate(name, value, 0, true));
      outputs.forEach((out, i) => out.textContent = readings[i]);
      ready[value] = readings.every(bit => bit === value);
      if (!ready[value]) throw Error("準備值與讀回值不一致。");
      state.textContent = ready.every(Boolean) ? "兩套引擎都讀對了 0 和 1。" :
        "都讀到 " + value + "。接著按「準備" + (value ? "零" : "一") + "態」。";
    } catch (e) {
      ready[value] = false;
      outputs.forEach(out => out.textContent = "—");
      state.textContent = "量測失敗。" + e.message;
    } finally {
      controls.forEach(b => b.disabled = false);
    }
  }
  controls.forEach((b, i) => b.onclick = () => measure81(i));
  document.querySelectorAll("[data-w02]").forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.w02;
      frame.contentWindow.postMessage({w02Example:id}, "*");
      frame.scrollIntoView({block:"start"});
    };
  });
})();

const first = new QuantumCircuit(1);
first.addGate("h", 0, 0);
first.run();
const bit = first.readZ(0);
console.log("中途", bit);

const c = new QuantumCircuit(1);
if (bit === 1) c.addGate("x", 0, 0);
c.addGate("h", 1, 0);
c.addGate("h", 2, 0);
c.run();
console.log("末次", c.readZ(0));

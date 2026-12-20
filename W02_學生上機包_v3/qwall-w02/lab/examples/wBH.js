const c = new QuantumCircuit(1);
c.addGate("h", 0, 0);
c.addGate("h", 1, 0);
c.addGate("h", 2, 0);
c.run();
console.log("末次", c.readZ(0));

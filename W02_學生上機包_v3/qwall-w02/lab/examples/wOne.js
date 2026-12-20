const c = new QuantumCircuit(1);
c.addGate("x", 0, 0);
c.run();
console.log(c.readZ(0));

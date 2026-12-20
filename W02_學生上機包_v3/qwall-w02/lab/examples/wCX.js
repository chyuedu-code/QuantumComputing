const c = new QuantumCircuit(2);
c.addGate("x", 0, 1);
c.addGate("cx", 1, [1, 0]);
c.run();
console.log("q1", c.readZ(1), "q0", c.readZ(0));

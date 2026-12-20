function createGHZ(n) {
    const circuit = new QuantumCircuit(n);
    circuit.addGate("h", 0, 0);

    for (let i = 1; i < n; i++) {
        circuit.addGate("cx", i, [0, i]);
    }

    circuit.run();
    return circuit;
}

const result = createGHZ(3);
console.log(result.stateAsString(true));

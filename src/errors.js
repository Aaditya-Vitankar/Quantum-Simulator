/**
 * Typed error hierarchy for predictable validation, memory, capability, and execution error handling.
 */

export class QuantumSimulatorError extends Error {
  /**
   * @param {string} message
   * @param {string} [code]
   * @param {Record<string, unknown>} [details]
   */
  constructor(message, code = "ERR_QUANTUM_SIMULATOR", details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export class ValidationError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_VALIDATION", details);
  }
}

export class UnsupportedOperationError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_UNSUPPORTED_OPERATION", details);
  }
}

export class MemoryLimitError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_MEMORY_LIMIT", details);
  }
}

export class NumericalValidationError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_NUMERICAL_VALIDATION", details);
  }
}

export class ExecutionTimeoutError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_EXECUTION_TIMEOUT", details);
  }
}

export class CapabilityError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_CAPABILITY", details);
  }
}

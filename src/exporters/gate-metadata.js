/**
 * Full QConvert / QuantumCircuit (v0.9.252) compatibility metadata (drawingInfo, exportInfo,
 * numControlQubits, numTargetQubits, description) for all 55 built-in gates.
 * Applied at wrapper construction so core numerical engine files remain untouched.
 */

export const GATE_COMPAT_METADATA = {
  "id": {
    "description": "Single qubit identity gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "ID"
    },
    "exportInfo": {
      "quil": {
        "name": "I"
      },
      "cirq": {
        "name": "I",
        "notTfqSupported": true
      },
      "quest": {
        "name": "compactUnitary",
        "params": {
          "alpha": "(Complex) { .real = 1, .imag = 0 }",
          "beta": "(Complex) {.real = 0, .imag = 0}"
        }
      },
      "qsharp": {
        "name": "I"
      },
      "qiskit": {
        "name": "id"
      },
      "braket": {
        "name": "i"
      },
      "aqasm": {
        "name": "I"
      },
      "cudaq": {
        "name": "i",
        "matrix": "[[1, 0], [0, 1]]"
      },
      "quirk": {
        "name": "…",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "x": {
    "description": "Pauli X (PI rotation over X-axis) aka \"NOT\" gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "X"
    },
    "exportInfo": {
      "quil": {
        "name": "X"
      },
      "cirq": {
        "name": "X"
      },
      "quest": {
        "name": "pauliX"
      },
      "qsharp": {
        "name": "X"
      },
      "quirk": {
        "name": "X",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "x"
      },
      "aqasm": {
        "name": "X"
      },
      "ionq": {
        "names": [
          "x",
          "not"
        ]
      },
      "cudaq": {
        "name": "x"
      }
    }
  },
  "y": {
    "description": "Pauli Y (PI rotation over Y-axis)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Y"
    },
    "exportInfo": {
      "quil": {
        "name": "Y"
      },
      "cirq": {
        "name": "Y"
      },
      "quest": {
        "name": "pauliY"
      },
      "qsharp": {
        "name": "Y"
      },
      "quirk": {
        "name": "Y",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "y"
      },
      "aqasm": {
        "name": "Y"
      },
      "ionq": {
        "name": "y"
      },
      "cudaq": {
        "name": "y"
      }
    }
  },
  "z": {
    "description": "Pauli Z (PI rotation over Z-axis)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z"
    },
    "exportInfo": {
      "quil": {
        "name": "Z"
      },
      "cirq": {
        "name": "Z"
      },
      "quest": {
        "name": "pauliZ"
      },
      "qsharp": {
        "name": "Z"
      },
      "quirk": {
        "name": "Z",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "z"
      },
      "aqasm": {
        "name": "Z"
      },
      "ionq": {
        "name": "z"
      },
      "cudaq": {
        "name": "z"
      }
    }
  },
  "h": {
    "description": "Hadamard gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "H"
    },
    "exportInfo": {
      "quil": {
        "name": "H"
      },
      "cirq": {
        "name": "H"
      },
      "quest": {
        "name": "hadamard"
      },
      "qsharp": {
        "name": "H"
      },
      "quirk": {
        "name": "H",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "h"
      },
      "aqasm": {
        "name": "H"
      },
      "ionq": {
        "name": "h"
      },
      "cudaq": {
        "name": "h"
      }
    }
  },
  "srn": {
    "description": "Square root of NOT",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "&#x221A;X"
    },
    "exportInfo": {
      "quil": {
        "name": "srn",
        "defgate": "DEFGATE srn:\n    0.5+0.5i, 0.5-0.5i\n    0.5-0.5i, 0.5+0.5i"
      },
      "pyquil": {
        "name": "srn",
        "array": "[[0.5+0.5j, 0.5-0.5j], [0.5-0.5j, 0.5+0.5j]]"
      },
      "cirq": {
        "name": "X**(1/2)"
      },
      "quest": {
        "name": "unitary",
        "matrix": [
          [
            [
              "0.5",
              "0.5"
            ],
            [
              "0.5",
              "-0.5"
            ]
          ],
          [
            [
              "0.5",
              "-0.5"
            ],
            [
              "0.5",
              "0.5"
            ]
          ]
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "name": "sx"
      },
      "braket": {
        "name": "v"
      },
      "aqasm": {
        "matrix": [
          [
            "0.5+0.5i",
            "0.5-0.5i"
          ],
          [
            "0.5-0.5i",
            "0.5+0.5i"
          ]
        ],
        "array": "[[0.5+0.5j, 0.5-0.5j], [0.5-0.5j, 0.5+0.5j]]"
      },
      "ionq": {
        "name": "v"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "name": "X^½",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "srndg": {
    "description": "Inverse square root of NOT",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "&#x221A;X&#8224;"
    },
    "exportInfo": {
      "quil": {
        "name": "srndg",
        "defgate": "DEFGATE srndg:\n    0.5-0.5i, 0.5+0.5i\n    0.5+0.5i, 0.5-0.5i"
      },
      "pyquil": {
        "name": "srndg",
        "array": "[[0.5-0.5j, 0.5+0.5j], [0.5+0.5j, 0.5-0.5j]]"
      },
      "cirq": {
        "name": "X**(-1/2)"
      },
      "quest": {
        "name": "unitary",
        "matrix": [
          [
            [
              "0.5",
              "-0.5"
            ],
            [
              "0.5",
              "0.5"
            ]
          ],
          [
            [
              "0.5",
              "0.5"
            ],
            [
              "0.5",
              "-0.5"
            ]
          ]
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "name": "sxdg"
      },
      "braket": {
        "name": "vi"
      },
      "aqasm": {
        "matrix": [
          [
            "0.5-0.5i",
            "0.5+0.5i"
          ],
          [
            "0.5+0.5i",
            "0.5-0.5i"
          ]
        ],
        "array": "[[0.5-0.5j, 0.5+0.5j], [0.5+0.5j, 0.5-0.5j]]"
      },
      "ionq": {
        "name": "vi"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "name": "X^-½",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "r2": {
    "description": "PI/2 rotation over Z-axis aka \"Phase PI/2\"",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z&#x1D6D1;/2"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "s"
        }
      },
      "cirq": {
        "replacement": {
          "name": "s"
        }
      },
      "quest": {
        "name": "sGate"
      },
      "qsharp": {
        "replacement": {
          "name": "s"
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "s",
            "params": {}
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "s",
            "params": {}
          }
        ]
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "s"
      },
      "aqasm": {
        "name": "S"
      },
      "cudaq": {
        "name": "s"
      }
    }
  },
  "r4": {
    "description": "PI/4 rotation over Z-axis aka \"Phase PI/4\"",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z&#x1D6D1;/4"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "t"
        }
      },
      "cirq": {
        "replacement": {
          "name": "t"
        }
      },
      "quest": {
        "name": "tGate"
      },
      "qsharp": {
        "replacement": {
          "name": "t"
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "t",
            "params": {}
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "t",
            "params": {}
          }
        ]
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "t"
      },
      "aqasm": {
        "name": "T"
      },
      "cudaq": {
        "name": "t"
      }
    }
  },
  "r8": {
    "description": "PI/8 rotation over Z-axis aka \"Phase PI/8\"",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z&#x1D6D1;/8"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "quest": {
        "name": "phaseShift",
        "params": {
          "theta": "M_PI/8"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "u1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "u1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^⅛",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "phaseshift",
        "params": {
          "theta": "pi/8"
        }
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0
          ],
          [
            0,
            "exp(i * pi / 8)"
          ]
        ],
        "array": "[[1,0],[0,np.exp(1j * np.pi / 8)]]"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "pi/8"
            }
          }
        ]
      }
    }
  },
  "rx": {
    "description": "Rotation around the X-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RX"
    },
    "exportInfo": {
      "quil": {
        "name": "RX",
        "params": [
          "theta"
        ]
      },
      "cirq": {
        "name": "rx",
        "params": [
          "theta"
        ]
      },
      "quest": {
        "name": "rotateX",
        "params": [
          "theta"
        ]
      },
      "qsharp": {
        "name": "Rx",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "rx",
        "params": [
          "theta"
        ]
      },
      "aqasm": {
        "name": "RX"
      },
      "ionq": {
        "name": "rx",
        "paramsKey": "rotation"
      },
      "cudaq": {
        "name": "rx"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "ry": {
    "description": "Rotation around the Y-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RY"
    },
    "exportInfo": {
      "quil": {
        "name": "RY",
        "params": [
          "theta"
        ]
      },
      "cirq": {
        "name": "ry",
        "params": [
          "theta"
        ]
      },
      "quest": {
        "name": "rotateY",
        "params": [
          "theta"
        ]
      },
      "qsharp": {
        "name": "Ry",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "ry",
        "params": [
          "theta"
        ]
      },
      "aqasm": {
        "name": "RY"
      },
      "ionq": {
        "name": "ry",
        "paramsKey": "rotation"
      },
      "cudaq": {
        "name": "ry"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "rz": {
    "description": "Rotation around the Z-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RZ"
    },
    "exportInfo": {
      "quil": {
        "name": "RZ",
        "params": [
          "phi"
        ]
      },
      "cirq": {
        "name": "rz",
        "params": [
          "theta"
        ]
      },
      "quest": {
        "name": "rZ",
        "func": "TODO"
      },
      "qsharp": {
        "name": "Rz",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "rz",
        "params": [
          "phi"
        ]
      },
      "aqasm": {
        "name": "RZ"
      },
      "ionq": {
        "name": "rz",
        "paramsKey": "rotation"
      },
      "cudaq": {
        "name": "rz"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "u1": {
    "description": "Single-qubit rotation about the Z axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "U1"
    },
    "exportInfo": {
      "quil": {
        "name": "PHASE",
        "params": [
          "lambda"
        ]
      },
      "cirq": {
        "name": "u1",
        "params": [
          "lambda"
        ],
        "array": "[[1, 0], [0, np.exp(1j*p_lambda)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "phaseShift",
        "params": [
          "lambda"
        ]
      },
      "braket": {
        "name": "phaseshift",
        "params": [
          "lambda"
        ]
      },
      "qiskit": {
        "name": "p"
      },
      "aqasm": {
        "name": "PH"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "u2": {
    "description": "Single-qubit rotation about the X+Z axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "U2"
    },
    "exportInfo": {
      "quil": {
        "name": "u2",
        "params": [
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE u2(%phi, %lambda):\n    1/SQRT(2), -1*EXP(i*%lambda)*1/SQRT(2)\n    EXP(i*%phi)*1/SQRT(2), EXP(i*%lambda + i*%phi)*1/SQRT(2)"
      },
      "pyquil": {
        "name": "u2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1/quil_sqrt(2),-quil_exp(1j*p_lambda)*1/quil_sqrt(2)],[quil_exp(1j*p_phi)*1/quil_sqrt(2),quil_exp(1j*p_lambda+1j*p_phi)*1/quil_sqrt(2)]]"
      },
      "cirq": {
        "name": "u2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)], [np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "unitary",
        "params": [
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "-cos(lambda)/sqrt(2)",
              "-sin(lambda)/sqrt(2)"
            ]
          ],
          [
            [
              "cos(phi)/sqrt(2)",
              "sin(phi)/sqrt(2)"
            ],
            [
              "cos(lambda+phi)/sqrt(2)",
              "sin(lambda+phi)/sqrt(2)"
            ]
          ]
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)], [np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]"
      },
      "aqasm": {
        "matrix": [
          [
            "1 / sqrt(2)",
            "-exp(i * lambda) * 1 / sqrt(2)"
          ],
          [
            "exp(i * phi) * 1 / sqrt(2)",
            "exp(i * lambda + i * phi) * 1 / sqrt(2)"
          ]
        ],
        "array": "[[1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)], [np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "params": [
          "phi",
          "lambda"
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "cudaq": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "u3": {
    "description": "Generic single-qubit rotation gate with 3 Euler angles",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "U3"
    },
    "exportInfo": {
      "quil": {
        "name": "u3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE u3(%theta, %phi, %lambda):\n    COS(%theta/2), -1*EXP(i*%lambda)*SIN(%theta/2)\n    EXP(i*%phi)*SIN(%theta/2), EXP(i*%lambda + i*%phi)*COS(%theta/2)"
      },
      "pyquil": {
        "name": "u3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[quil_cos(p_theta/2),-quil_exp(1j*p_lambda)*quil_sin(p_theta/2)],[quil_exp(1j*p_phi)*quil_sin(p_theta/2),quil_exp(1j*p_lambda+1j*p_phi)*quil_cos(p_theta/2)]]"
      },
      "cirq": {
        "name": "u3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[np.cos(p_theta/2), -np.exp(1j*p_lambda)*np.sin(p_theta/2)], [np.exp(1j*p_phi)*np.sin(p_theta/2), np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "unitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "-cos(lambda)*sin(theta/2)",
              "-sin(lambda)*sin(theta/2)"
            ]
          ],
          [
            [
              "cos(phi)*sin(theta/2)",
              "sin(phi)*sin(theta/2)"
            ],
            [
              "cos(lambda+phi)*cos(theta/2)",
              "sin(lambda+phi)*cos(theta/2)"
            ]
          ]
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[np.cos(p_theta/2), -np.exp(1j*p_lambda)*np.sin(p_theta/2)], [np.exp(1j*p_phi)*np.sin(p_theta/2), np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]"
      },
      "qiskit": {
        "name": "u"
      },
      "aqasm": {
        "matrix": [
          [
            "cos(theta/2)",
            "-exp(i * lambda) * sin(theta / 2)"
          ],
          [
            "exp(i * phi) * sin(theta / 2)",
            "exp(i * lambda + i * phi) * cos(theta / 2)"
          ]
        ],
        "array": "[[np.cos(p_theta/2), -np.exp(1j*p_lambda)*np.sin(p_theta/2)], [np.exp(1j*p_phi)*np.sin(p_theta/2), np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "params": [
          "theta",
          "phi",
          "lambda"
        ]
      },
      "cudaq": {
        "name": "u3"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "s": {
    "description": "PI/2 rotation over Z-axis (synonym for `r2`)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "S"
    },
    "exportInfo": {
      "quil": {
        "name": "S"
      },
      "cirq": {
        "name": "S"
      },
      "quest": {
        "name": "sGate"
      },
      "qsharp": {
        "name": "S"
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "s"
      },
      "aqasm": {
        "name": "S"
      },
      "ionq": {
        "name": "s"
      },
      "cudaq": {
        "name": "s"
      }
    }
  },
  "t": {
    "description": "PI/4 rotation over Z-axis (synonym for `r4`)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "T"
    },
    "exportInfo": {
      "quil": {
        "name": "T"
      },
      "cirq": {
        "name": "T"
      },
      "quest": {
        "name": "tGate"
      },
      "qsharp": {
        "name": "T"
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "t"
      },
      "aqasm": {
        "name": "T"
      },
      "ionq": {
        "name": "t"
      },
      "cudaq": {
        "name": "t"
      }
    }
  },
  "sdg": {
    "description": "(-PI/2) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "S&#8224;"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "quest": {
        "name": "phaseShift",
        "params": {
          "theta": "-M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "quirk": {
        "name": "Z^-½",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "si"
      },
      "aqasm": {
        "name": "S",
        "dagger": true
      },
      "ionq": {
        "name": "si"
      },
      "cudaq": {
        "name": "sdg"
      }
    }
  },
  "tdg": {
    "description": "(-PI/4) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "T&#8224;"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "quest": {
        "name": "phaseShift",
        "params": {
          "theta": "-M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "quirk": {
        "name": "Z^-¼",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "ti"
      },
      "aqasm": {
        "name": "T",
        "dagger": true
      },
      "ionq": {
        "name": "ti"
      },
      "cudaq": {
        "name": "tdg"
      }
    }
  },
  "gpi": {
    "description": "GPi gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "GPi"
    },
    "exportInfo": {
      "quil": {
        "name": "gpi",
        "params": [
          "phi"
        ],
        "defgate": "DEFGATE gpi(%phi):\n    0, EXP(-i * %phi)\n    EXP(i * %phi), 0"
      },
      "pyquil": {
        "name": "gpi",
        "params": [
          "phi"
        ],
        "array": "[ [0, quil_exp(-1j*p_phi)], [quil_exp(1j*p_phi), 0] ]"
      },
      "cirq": {
        "name": "gpi"
      },
      "quest": {
        "name": "gpi",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "phi",
              "lambda": "pi-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "phi",
              "lambda": "pi-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi"
        ],
        "array": "[ [0, np.exp(-1j*p_phi)], [np.exp(1j*p_phi), 0] ]"
      },
      "aqasm": {
        "matrix": [
          [
            0,
            "exp(-i*phi)"
          ],
          [
            "exp(i*phi)",
            0
          ]
        ],
        "array": "[ [0, np.exp(-1j*p_phi)], [np.exp(1j*p_phi), 0] ]",
        "params": [
          "phi"
        ]
      },
      "ionq": {
        "name": "gpi",
        "paramsKey": "phase"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "phi",
              "lambda": "pi-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "gpi2": {
    "description": "GPi2 gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "GPi2"
    },
    "exportInfo": {
      "quil": {
        "name": "gpi2",
        "params": [
          "phi"
        ],
        "defgate": "DEFGATE gpi2(%phi):\n    1/SQRT(2), (-i*EXP(-i * %phi)) / SQRT(2)\n    (-i*EXP(i * %phi)) / SQRT(2), 1/SQRT(2)"
      },
      "pyquil": {
        "name": "gpi2",
        "params": [
          "phi"
        ],
        "array": "[ [1/quil_sqrt(2), (-1j*quil_exp(-1j*p_phi))/quil_sqrt(2)], [(-1j*quil_exp(1j*p_phi))/quil_sqrt(2), 1/quil_sqrt(2)] ]"
      },
      "cirq": {
        "name": "gpi2"
      },
      "quest": {
        "name": "gpi2",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi-(pi/2)",
              "lambda": "(pi/2)-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi-(pi/2)",
              "lambda": "(pi/2)-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi"
        ],
        "array": "[ [1/np.sqrt(2), (-1j*np.exp(-1j*p_phi))/np.sqrt(2)], [(-1j*np.exp(1j*p_phi))/np.sqrt(2), 1/np.sqrt(2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "1/sqrt(2)",
            "(-i*exp(-i*phi))/sqrt(2)"
          ],
          [
            "(-i*exp(i*phi))/sqrt(2)",
            "1/sqrt(2)"
          ]
        ],
        "array": "[ [1/np.sqrt(2), (-1j*np.exp(-1j*p_phi))/np.sqrt(2)], [(-1j*np.exp(1j*p_phi))/np.sqrt(2), 1/np.sqrt(2)] ]",
        "params": [
          "phi"
        ]
      },
      "ionq": {
        "name": "gpi2",
        "paramsKey": "phase"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi-(pi/2)",
              "lambda": "(pi/2)-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "vz": {
    "description": "VirtualZ gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "VrtZ"
    },
    "exportInfo": {
      "quil": {
        "name": "vz",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE vz(%theta):\n    EXP(-i * %theta/2), 0\n    0, EXP(-i * %theta/2)"
      },
      "pyquil": {
        "name": "vz",
        "params": [
          "theta"
        ],
        "array": "[ [quil_exp(-1j*p_theta/2), 0], [0, quil_exp(1j*p_theta/2)] ]"
      },
      "cirq": {
        "name": "vz"
      },
      "quest": {
        "name": "vz",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "theta"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "theta"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[ [np.exp(-1j*p_theta/2), 0], [0, np.exp(1j*p_theta/2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "exp(-i*theta/2)",
            0
          ],
          [
            0,
            "exp(i*theta/2)"
          ]
        ],
        "array": "[ [np.exp(-1j*p_theta/2), 0], [0, np.exp(1j*p_theta/2)] ]",
        "params": [
          "theta"
        ]
      },
      "ionq": {
        "name": "vz",
        "paramsKey": "phase"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "theta"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "cx": {
    "description": "Controlled NOT (CNOT) gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "not"
      ],
      "label": "X",
      "root": "x"
    },
    "exportInfo": {
      "quil": {
        "name": "CNOT"
      },
      "cirq": {
        "name": "CNOT"
      },
      "quest": {
        "name": "controlledNot"
      },
      "qsharp": {
        "name": "CNOT"
      },
      "quirk": {
        "name": "X",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "cnot"
      },
      "aqasm": {
        "name": "CNOT"
      },
      "ionq": {
        "name": "cnot"
      },
      "cudaq": {
        "name": "cx"
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cy": {
    "description": "Controlled Y gate (controlled rotation over Y-axis by PI)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Y",
      "root": "y"
    },
    "exportInfo": {
      "quest": {
        "name": "controlledPauliY"
      },
      "cirq": {
        "replacement": {
          "name": "y",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "cy",
        "defgate": "DEFGATE cy:\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 0, -i\n    0, 0, i, 0"
      },
      "pyquil": {
        "name": "cy",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0,-1j],[0,0,1j,0]]"
      },
      "qsharp": {
        "name": "Controlled Y"
      },
      "quirk": {
        "name": "Y",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "cy"
      },
      "aqasm": {
        "name": "Y",
        "controlled": true
      },
      "cudaq": {
        "name": "cy"
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cz": {
    "description": "Controlled Z gate (controlled rotation over Z-axis by PI)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "dot"
      ],
      "label": "Z",
      "root": "z"
    },
    "exportInfo": {
      "quil": {
        "name": "CZ"
      },
      "cirq": {
        "name": "CZ"
      },
      "quest": {
        "name": "controlledPhaseFlip"
      },
      "qsharp": {
        "name": "Controlled Z"
      },
      "quirk": {
        "name": "Z",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "cz"
      },
      "aqasm": {
        "name": "CSIGN"
      },
      "cudaq": {
        "name": "cz"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ch": {
    "description": "Controlled Hadamard gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "H",
      "root": "h"
    },
    "exportInfo": {
      "quest": {
        "name": "controlledUnitary",
        "matrix": [
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "1/sqrt(2)",
              "0"
            ]
          ],
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "-1/sqrt(2)",
              "0"
            ]
          ]
        ]
      },
      "cirq": {
        "replacement": {
          "name": "h",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "ch",
        "defgate": "DEFGATE ch:\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 0.7071067811865475, 0.7071067811865475\n    0, 0, 0.7071067811865475, -0.7071067811865475"
      },
      "pyquil": {
        "name": "ch",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,1/np.sqrt(2),1/np.sqrt(2)],[0,0,1/np.sqrt(2),-1/np.sqrt(2)]]"
      },
      "qsharp": {
        "name": "Controlled H"
      },
      "quirk": {
        "name": "H",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,1/np.sqrt(2),1/np.sqrt(2)],[0,0,1/np.sqrt(2),-1/np.sqrt(2)]]"
      },
      "aqasm": {
        "name": "H",
        "controlled": true
      },
      "cudaq": {
        "name": "ch"
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "csrn": {
    "description": "Controlled square root of NOT",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "&#x221A;X",
      "root": "srn"
    },
    "exportInfo": {
      "quest": {
        "name": "controlledUnitary",
        "matrix": [
          [
            [
              "-1/sqrt(2)",
              "0"
            ],
            [
              "-1/sqrt(2)",
              "0"
            ]
          ],
          [
            [
              "-1/sqrt(2)",
              "0"
            ],
            [
              "1/sqrt(2)",
              "0"
            ]
          ]
        ]
      },
      "cirq": {
        "replacement": {
          "name": "srn",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "csrn",
        "defgate": "DEFGATE csrn:\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 0.5+0.5i, 0.5-0.5i\n    0, 0, 0.5-0.5i, 0.5+0.5i"
      },
      "qasm": {
        "name": "csx"
      },
      "qiskit": {
        "name": "csx"
      },
      "pyquil": {
        "name": "csrn",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0.5+0.5j,0.5-0.5j],[0,0,0.5-0.5j,0.5+0.5j]]"
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0.5+0.5j,0.5-0.5j],[0,0,0.5-0.5j,0.5+0.5j]]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            "0.5+0.5i",
            "0.5-0.5i"
          ],
          [
            0,
            0,
            "0.5-0.5i",
            "0.5+0.5i"
          ]
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0.5+0.5j,0.5-0.5j],[0,0,0.5-0.5j,0.5+0.5j]]"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              1
            ]
          },
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            },
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "h",
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "name": "X^½",
        "controlQubits": 1,
        "targetQubits": 1
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "swap": {
    "description": "Swaps the state of two qubits.",
    "drawingInfo": {
      "connectors": [
        "x",
        "x"
      ],
      "label": "SWP"
    },
    "exportInfo": {
      "quil": {
        "name": "SWAP"
      },
      "cirq": {
        "name": "SWAP"
      },
      "quest": {
        "name": "swap",
        "func": "void swap(Qureg qubits, const int q1, const int q2) {\n    controlledNot(qubits, q1, q2);\n    controlledNot(qubits, q2, q1);\n    controlledNot(qubits, q1, q2);\n}"
      },
      "qsharp": {
        "name": "SWAP"
      },
      "quirk": {
        "name": "Swap",
        "controlQubits": 0,
        "targetQubits": 2
      },
      "braket": {
        "name": "swap"
      },
      "aqasm": {
        "name": "SWAP"
      },
      "ionq": {
        "name": "swap"
      },
      "cudaq": {
        "name": "swap"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "srswap": {
    "description": "Square root of swap",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "&#x221A;SWP"
    },
    "exportInfo": {
      "quil": {
        "name": "srswap",
        "defgate": "DEFGATE srswap:\n    1, 0, 0, 0\n    0, 0.5+0.5i, 0.5-0.5i, 0\n    0, 0.5-0.5i, 0.5+0.5i, 0\n    0, 0, 0, 1"
      },
      "cirq": {
        "name": "SWAP**(1/2)"
      },
      "pyquil": {
        "name": "srswap",
        "array": "[[1,0,0,0],[0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,1]]"
      },
      "quest": {
        "name": "srswap",
        "func": "void srswap(Qureg qubits, const int q1, const int q2) {\n    controlledNot(qubits, q2, q1);\n    rotateY(qubits, q2, M_PI/2);\n    rotateZ(qubits, q2, M_PI/16);\n    controlledNot(qubits, q1, q2);\n    rotateZ(qubits, q1, M_PI/8);\n    rotateZ(qubits, q2, -M_PI/8);\n    controlledNot(qubits, q1, q2);\n    rotateZ(qubits, q2, M_PI/16);\n    rotateY(qubits, q2, -M_PI/2);\n    controlledNot(qubits, q2, q1);\n}"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi/2",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "7*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi",
              "lambda": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "-3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi/2",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "7*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi",
              "lambda": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "-3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,1]]"
      },
      "aqasm": {
        "name": "SQRTSWAP"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi/2",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "7*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi",
              "lambda": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "-3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "iswap": {
    "description": "Swaps the state of two qubits, applying a -i phase to q1 when it is in the 1 state and a -i phase to q2 when it is in the 0 state",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "iSWP"
    },
    "exportInfo": {
      "quil": {
        "name": "ISWAP"
      },
      "cirq": {
        "name": "ISWAP"
      },
      "quest": {
        "name": "iSWAP",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "3*pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "pi/4",
              "lambda": "-1*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "3*pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "pi/4",
              "lambda": "-1*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "braket": {
        "name": "iswap"
      },
      "aqasm": {
        "name": "ISWAP"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "3*pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "pi/4",
              "lambda": "-1*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "xx": {
    "description": "XX gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "XX"
    },
    "exportInfo": {
      "quil": {
        "name": "xx",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE xx(%theta):\n    COS(%theta/2), 0, 0, -i*SIN(%theta/2)\n    0, COS(%theta/2), -i*SIN(%theta/2), 0\n    0, -i*SIN(%theta/2), COS(%theta/2), 0\n    -i*SIN(%theta/2), 0, 0, COS(%theta/2)"
      },
      "pyquil": {
        "name": "xx",
        "params": [
          "theta"
        ],
        "array": "[ [quil_cos(p_theta/2), 0, 0, -1j*quil_sin(p_theta/2)], [0, quil_cos(p_theta/2), -1j*quil_sin(p_theta/2), 0], [0, -1j*quil_sin(p_theta/2), quil_cos(p_theta/2), 0], [-1j*quil_sin(p_theta/2), 0, 0, quil_cos(p_theta/2)] ]"
      },
      "cirq": {
        "name": "xx"
      },
      "quest": {
        "name": "xx",
        "func": "TODO"
      },
      "qasm": {
        "name": "rxx"
      },
      "qiskit": {
        "name": "rxx"
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[[np.cos(p_theta/2), 0, 0, -1j*np.sin(p_theta/2)], [0, np.cos(p_theta/2), -1j*np.sin(p_theta/2), 0], [0, -1j*np.sin(p_theta/2), np.cos(p_theta/2), 0], [-1j*np.sin(p_theta/2), 0, 0, np.cos(p_theta/2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "cos(theta/2)",
            0,
            0,
            "-i*sin(theta/2)"
          ],
          [
            0,
            "cos(theta/2)",
            "-i*sin(theta/2)",
            0
          ],
          [
            0,
            "-i*sin(theta/2)",
            "cos(theta/2)",
            0
          ],
          [
            "-i*sin(theta/2)",
            0,
            0,
            "cos(theta/2)"
          ]
        ],
        "array": "[[np.cos(p_theta/2), 0, 0, -1j*np.sin(p_theta/2)], [0, np.cos(p_theta/2), -1j*np.sin(p_theta/2), 0], [0, -1j*np.sin(p_theta/2), np.cos(p_theta/2), 0], [-1j*np.sin(p_theta/2), 0, 0, np.cos(p_theta/2)] ]",
        "params": [
          "theta"
        ]
      },
      "ionq": {
        "name": "xx",
        "paramsKey": "phase"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "yy": {
    "description": "YY gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "YY"
    },
    "exportInfo": {
      "quil": {
        "name": "yy",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE yy(%theta):\n    COS(%theta/2), 0, 0, i*SIN(%theta/2)\n    0, COS(%theta/2), -i*SIN(%theta/2), 0\n    0, -i*SIN(%theta/2), COS(%theta/2), 0\n    i*SIN(%theta/2), 0, 0, COS(%theta/2)"
      },
      "cirq": {
        "name": "YY"
      },
      "pyquil": {
        "name": "yy",
        "params": [
          "theta"
        ],
        "array": "[ [quil_cos(p_theta/2), 0, 0, 1j*quil_sin(p_theta/2)], [0, quil_cos(p_theta/2), -1j*quil_sin(p_theta/2), 0], [0, -1j*quil_sin(p_theta/2), quil_cos(p_theta/2), 0], [1j*quil_sin(p_theta/2), 0, 0, quil_cos(p_theta/2)] ]"
      },
      "quest": {
        "name": "yy",
        "func": "TODO"
      },
      "braket": {
        "name": "yy",
        "params": [
          "theta"
        ]
      },
      "aqasm": {
        "matrix": [
          [
            "cos(theta/2)",
            0,
            0,
            "i*sin(theta/2)"
          ],
          [
            0,
            "cos(theta/2)",
            "-i*sin(theta/2)",
            0
          ],
          [
            0,
            "-i*sin(theta/2)",
            "cos(theta/2)",
            0
          ],
          [
            "i*sin(theta/2)",
            0,
            0,
            "cos(theta/2)"
          ]
        ],
        "array": "[[np.cos(p_theta/2), 0, 0, 1j*np.sin(p_theta/2)], [0, np.cos(p_theta/2), -1j*np.sin(p_theta/2), 0], [0, -1j*np.sin(p_theta/2), np.cos(p_theta/2), 0], [1j*np.sin(p_theta/2), 0, 0, np.cos(p_theta/2)] ]",
        "params": [
          "theta"
        ]
      },
      "qasm": {
        "name": "ryy"
      },
      "qiskit": {
        "name": "ryy"
      },
      "ionq": {
        "name": "yy",
        "paramsKey": "phase"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "zz": {
    "description": "Parametric 2-qubit rotation about ZZ",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "ZZ"
    },
    "exportInfo": {
      "quil": {
        "name": "zz",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE zz(%theta):\n    EXP(-i * %theta / 2), 0, 0, 0\n    0, EXP(i * %theta / 2), 0, 0\n    0, 0, EXP(i * %theta / 2), 0\n    0, 0, 0, EXP(-i * %theta / 2)"
      },
      "pyquil": {
        "name": "zz",
        "params": [
          "theta"
        ],
        "array": "[ [quil_exp(-1j * p_theta / 2), 0, 0, 0], [0, quil_exp(1j * p_theta / 2), 0, 0], [0, 0, quil_exp(1j * p_theta / 2), 0], [0, 0, 0, quil_exp(-1j * p_theta / 2)] ]"
      },
      "quest": {
        "name": "zz",
        "func": "TODO"
      },
      "qasm": {
        "name": "rzz"
      },
      "qiskit": {
        "name": "rzz"
      },
      "ionq": {
        "name": "zz",
        "paramsKey": "phase"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "xy": {
    "description": "XY gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "XY"
    },
    "exportInfo": {
      "quil": {
        "name": "XY",
        "params": [
          "phi"
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-3*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-3*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "cirq": {
        "name": "xy",
        "params": [
          "phi"
        ],
        "array": "[[1, 0, 0, 0], [0, np.cos(p_phi/2), 1j*np.sin(p_phi/2), 0], [0, 1j*np.sin(p_phi/2), np.cos(p_phi/2), 0], [0, 0, 0, 1]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "xy",
        "func": "TODO"
      },
      "braket": {
        "name": "xy",
        "params": [
          "phi"
        ]
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            "cos(phi / 2)",
            "i * sin(phi / 2)",
            0
          ],
          [
            0,
            "i * sin(phi / 2)",
            "cos(phi / 2)",
            0
          ],
          [
            0,
            0,
            0,
            1
          ]
        ],
        "array": "[[1, 0, 0, 0], [0, np.cos(p_phi/2), 1j*np.sin(p_phi/2), 0], [0, 1j*np.sin(p_phi/2), np.cos(p_phi/2), 0], [0, 0, 0, 1]]",
        "params": [
          "phi"
        ]
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-3*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ms": {
    "description": "Mølmer-Sørensen gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "MS"
    },
    "exportInfo": {
      "quil": {
        "name": "ms",
        "params": [
          "phi0",
          "phi1"
        ],
        "defgate": "DEFGATE ms(%phi0, %phi1):\n    1/SQRT(2), 0, 0, (-i*EXP(-i*(%phi0+%phi1)))/SQRT(2)\n    0, 1/SQRT(2), (-i*EXP(-i*(%phi0-%phi1)))/SQRT(2), 0\n    0, (-i*EXP(i*(%phi0-%phi1)))/SQRT(2), 1/SQRT(2), 0\n    (-i*EXP(i*(%phi0+%phi1)))/SQRT(2), 0, 0, 1/SQRT(2)"
      },
      "pyquil": {
        "name": "ms",
        "params": [
          "phi0",
          "phi1"
        ],
        "array": "[ [1/quil_sqrt(2), 0, 0, (-1j*quil_exp(-1j*(p_phi0+p_phi1)))/quil_sqrt(2)], [0, 1/quil_sqrt(2), (-1j*quil_exp(-1j*(p_phi0-p_phi1)))/quil_sqrt(2), 0], [0, (-1j*quil_exp(1j*(p_phi0-p_phi1)))/quil_sqrt(2), 1/quil_sqrt(2), 0], [(-1j*quil_exp(1j*(p_phi0+p_phi1)))/quil_sqrt(2), 0, 0, 1/quil_sqrt(2)] ]"
      },
      "cirq": {
        "name": "ms"
      },
      "quest": {
        "name": "ms",
        "func": "TODO"
      },
      "qasm": {
        "name": "ms"
      },
      "qiskit": {
        "name": "ms"
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi0",
          "phi1"
        ],
        "array": "[ [1/np.sqrt(2), 0, 0, (-1j*np.exp(-1j*(p_phi0+p_phi1)))/np.sqrt(2)], [0, 1/np.sqrt(2), (-1j*np.exp(-1j*(p_phi0-p_phi1)))/np.sqrt(2), 0], [0, (-1j*np.exp(1j*(p_phi0-p_phi1)))/np.sqrt(2), 1/np.sqrt(2), 0], [(-1j*np.exp(1j*(p_phi0+p_phi1)))/np.sqrt(2), 0, 0, 1/np.sqrt(2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "1/sqrt(2)",
            0,
            0,
            "(-1i*exp(-1i*(phi0+phi1)))/sqrt(2)"
          ],
          [
            0,
            "1/sqrt(2)",
            "(-1i*exp(-1i*(phi0-phi1)))/sqrt(2)",
            0
          ],
          [
            0,
            "(-1i*exp(1i*(phi0-phi1)))/sqrt(2)",
            "1/sqrt(2)",
            0
          ],
          [
            "(-1i*exp(1i*(phi0+phi1)))/sqrt(2)",
            0,
            0,
            "1/sqrt(2)"
          ]
        ],
        "array": "[ [1/np.sqrt(2), 0, 0, (-1j*np.exp(-1j*(p_phi0+p_phi1)))/np.sqrt(2)], [0, 1/np.sqrt(2), (-1j*np.exp(-1j*(p_phi0-p_phi1)))/np.sqrt(2), 0], [0, (-1j*np.exp(1j*(p_phi0-p_phi1)))/np.sqrt(2), 1/np.sqrt(2), 0], [(-1j*np.exp(1j*(p_phi0+p_phi1)))/np.sqrt(2), 0, 0, 1/np.sqrt(2)] ]",
        "params": [
          "phi0",
          "phi1"
        ]
      },
      "ionq": {
        "name": "ms",
        "paramsKey": "phases"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cr2": {
    "description": "Controlled PI/2 rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Z&#x1D6D1;/2",
      "root": "r2"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 2)] ]"
      },
      "aqasm": {
        "name": "S",
        "controlled": true
      },
      "cudaq": {
        "name": "cs"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cr4": {
    "description": "Controlled PI/4 rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Z&#x1D6D1;/4",
      "root": "r4"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 4)] ]"
      },
      "aqasm": {
        "name": "T",
        "controlled": true
      },
      "cudaq": {
        "name": "ct"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cr8": {
    "description": "Controlled PI/8 rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Z&#x1D6D1;/8",
      "root": "r8"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/8"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^⅛",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 8)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            1,
            0
          ],
          [
            0,
            0,
            0,
            "exp(i * pi / 8)"
          ]
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 8)] ]"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "crx": {
    "description": "Controlled rotation around the X-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "RX",
      "root": "rx"
    },
    "exportInfo": {
      "quil": {
        "name": "crx",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE crx(%theta):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%theta/2), -i*SIN(%theta/2)\n    0, 0, -i*SIN(%theta/2), COS(%theta/2)"
      },
      "cirq": {
        "replacement": {
          "name": "rx",
          "params": {
            "theta": "theta"
          },
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "pyquil": {
        "name": "crx",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, quil_cos(p_theta / 2), -1j*quil_sin(p_theta / 2)], [0, 0, -1j*quil_sin(p_theta / 2), quil_cos(p_theta / 2)]]"
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "theta"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "0",
              "-sin(theta/2)"
            ]
          ],
          [
            [
              "0",
              "-sin(theta/2)"
            ],
            [
              "cos(theta/2)",
              "0"
            ]
          ]
        ]
      },
      "qsharp": {
        "name": "Controlled Rx",
        "params": [
          "theta"
        ]
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "theta",
              "phi": "-1*pi/2",
              "lambda": "pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "theta",
              "phi": "-1*pi/2",
              "lambda": "pi/2"
            }
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, np.cos(p_theta / 2), -1j*np.sin(p_theta / 2)], [0, 0, -1j*np.sin(p_theta / 2), np.cos(p_theta / 2)]]"
      },
      "aqasm": {
        "name": "RX",
        "controlled": true
      },
      "cudaq": {
        "name": "crx"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cry": {
    "description": "Controlled rotation around the Y-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "RY",
      "root": "ry"
    },
    "exportInfo": {
      "quil": {
        "name": "cry",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE cry(%theta):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%theta/2), -1*SIN(%theta/2)\n    0, 0, SIN(%theta/2), COS(%theta/2)"
      },
      "cirq": {
        "replacement": {
          "name": "ry",
          "params": {
            "theta": "theta"
          },
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "pyquil": {
        "name": "cry",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0],[0, 1, 0, 0],[0, 0, quil_cos(p_theta / 2), -1*quil_sin(p_theta / 2)],[0, 0, quil_sin(p_theta / 2), quil_cos(p_theta / 2)]]"
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "theta"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "-sin(theta/2)",
              "0"
            ]
          ],
          [
            [
              "sin(theta/2)",
              "0"
            ],
            [
              "cos(theta/2)",
              "0"
            ]
          ]
        ]
      },
      "qsharp": {
        "name": "Controlled Ry",
        "params": [
          "theta"
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "theta/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "-1*theta / 2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "theta/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "-1*theta / 2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0],[0, 1, 0, 0],[0, 0, np.cos(p_theta / 2), -1*np.sin(p_theta / 2)],[0, 0, np.sin(p_theta / 2), np.cos(p_theta / 2)]]"
      },
      "aqasm": {
        "name": "RY",
        "controlled": true
      },
      "cudaq": {
        "name": "cry"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "crz": {
    "description": "Controlled rotation around the Z-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "dot",
        "dot"
      ],
      "label": "RZ",
      "root": "rz"
    },
    "exportInfo": {
      "quil": {
        "name": "crz",
        "params": [
          "phi"
        ],
        "defgate": "DEFGATE crz(%phi):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%phi / 2) - i * SIN(%phi / 2), 0\n    0, 0, 0, COS(%phi / 2) + i * SIN(%phi / 2)"
      },
      "pyquil": {
        "name": "crz",
        "params": [
          "phi"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, quil_cos(p_phi / 2) - 1j * quil_sin(p_phi / 2), 0], [0, 0, 0, quil_cos(p_phi / 2) + 1j * quil_sin(p_phi / 2)]]"
      },
      "cirq": {
        "replacement": {
          "name": "rz",
          "params": {
            "phi": "phi"
          },
          "type": "controlled"
        }
      },
      "quest": {
        "name": "controlledRotateZ",
        "params": [
          "theta"
        ]
      },
      "qsharp": {
        "name": "Controlled Rz",
        "params": [
          "phi"
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, np.cos(p_phi / 2) - 1j * np.sin(p_phi / 2), 0], [0, 0, 0, np.cos(p_phi / 2) + 1j * np.sin(p_phi / 2)]]"
      },
      "aqasm": {
        "name": "RZ",
        "controlled": true
      },
      "cudaq": {
        "name": "crz"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cu1": {
    "description": "Controlled rotation about the Z axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "CU1",
      "root": "u1"
    },
    "exportInfo": {
      "quil": {
        "name": "CPHASE",
        "params": [
          "lambda"
        ]
      },
      "cirq": {
        "name": "cu1",
        "params": [
          "lambda"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j*p_lambda)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "lambda"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j*p_lambda)]]"
      },
      "aqasm": {
        "name": "PH",
        "controlled": true
      },
      "qiskit": {
        "name": "cp"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cu2": {
    "description": "Controlled rotation about the X+Z axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "CU2",
      "root": "u2"
    },
    "exportInfo": {
      "quil": {
        "name": "cu2",
        "params": [
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE cu2(%phi, %lambda):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 1/SQRT(2), -1*EXP(i*%lambda)*1/SQRT(2)\n    0, 0, EXP(i*%phi)*1/SQRT(2), EXP(i*%lambda + i*%phi)*1/SQRT(2)"
      },
      "pyquil": {
        "name": "cu2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/quil_sqrt(2), -quil_exp(1j*p_lambda)*1/quil_sqrt(2)],[0, 0, quil_exp(1j*p_phi)*1/quil_sqrt(2), quil_exp(1j*p_lambda+1j*p_phi)*1/quil_sqrt(2)]]"
      },
      "cirq": {
        "name": "cu2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)],[0, 0, np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "-cos(lambda)/sqrt(2)",
              "-sin(lambda)/sqrt(2)"
            ]
          ],
          [
            [
              "cos(phi)/sqrt(2)",
              "sin(phi)/sqrt(2)"
            ],
            [
              "cos(lambda+phi)/sqrt(2)",
              "sin(lambda+phi)/sqrt(2)"
            ]
          ]
        ]
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)],[0, 0, np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            "1 / sqrt(2)",
            "-exp(i * lambda) * 1 / sqrt(2)"
          ],
          [
            0,
            0,
            "exp(i * phi) * 1 / sqrt(2)",
            "exp(i * lambda + i * phi) * 1 / sqrt(2)"
          ]
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)],[0, 0, np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "params": [
          "phi",
          "lambda"
        ]
      },
      "cudaq": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cu3": {
    "description": "Controlled rotation gate with 3 Euler angles",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "CU3",
      "root": "u3"
    },
    "exportInfo": {
      "quil": {
        "name": "cu3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE cu3(%theta, %phi, %lambda):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%theta/2), -1*EXP(i*%lambda)*SIN(%theta/2)\n    0, 0, EXP(i*%phi)*SIN(%theta/2), EXP(i*%lambda + i*%phi)*COS(%theta/2)"
      },
      "pyquil": {
        "name": "cu3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, quil_cos(p_theta/2),-quil_exp(1j*p_lambda)*quil_sin(p_theta/2)],[0, 0, quil_exp(1j*p_phi)*quil_sin(p_theta/2),quil_exp(1j*p_lambda+1j*p_phi)*quil_cos(p_theta/2)]]"
      },
      "cirq": {
        "name": "cu3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, np.cos(p_theta/2),-np.exp(1j*p_lambda)*np.sin(p_theta/2)],[0, 0, np.exp(1j*p_phi)*np.sin(p_theta/2),np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "-cos(lambda)*sin(theta/2)",
              "-sin(lambda)*sin(theta/2)"
            ]
          ],
          [
            [
              "cos(phi)*sin(theta/2)",
              "sin(phi)*sin(theta/2)"
            ],
            [
              "cos(lambda+phi)*cos(theta/2)",
              "sin(lambda+phi)*cos(theta/2)"
            ]
          ]
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, np.cos(p_theta/2),-np.exp(1j*p_lambda)*np.sin(p_theta/2)],[0, 0, np.exp(1j*p_phi)*np.sin(p_theta/2),np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            "cos(theta/2)",
            "-exp(i * lambda) * sin(theta / 2)"
          ],
          [
            0,
            0,
            "exp(i * phi) * sin(theta / 2)",
            "exp(i * lambda + i * phi) * cos(theta / 2)"
          ]
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, np.cos(p_theta/2),-np.exp(1j*p_lambda)*np.sin(p_theta/2)],[0, 0, np.exp(1j*p_phi)*np.sin(p_theta/2),np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "params": [
          "theta",
          "phi",
          "lambda"
        ]
      },
      "qiskit": {
        "name": "cu"
      },
      "cudaq": {
        "controlled": true,
        "name": "u3",
        "controlWiresCount": 1
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cs": {
    "description": "Controlled PI/2 rotation over Z-axis (synonym for `cr2`)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "S",
      "root": "s"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(1j * np.pi / 2)]]"
      },
      "aqasm": {
        "name": "S",
        "controlled": true
      },
      "cudaq": {
        "name": "cs"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ct": {
    "description": "Controlled PI/4 rotation over Z-axis (synonym for `cr4`)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "T",
      "root": "t"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(1j * np.pi / 4)]]"
      },
      "aqasm": {
        "name": "T",
        "controlled": true
      },
      "cudaq": {
        "name": "ct"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "csdg": {
    "description": "Controlled (-PI/2) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "S&#8224;",
      "root": "sdg"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "-M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/2"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^-½",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(-1j * np.pi / 2)]]"
      },
      "aqasm": {
        "name": "S",
        "controlled": true,
        "dagger": true
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "cu3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/2"
            },
            "wires": [
              0,
              1
            ]
          }
        ]
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ctdg": {
    "description": "Controlled (-PI/4) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "T&#8224;",
      "root": "tdg"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "-M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/4"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/4"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^-¼",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(-1j * np.pi / 4)]]"
      },
      "aqasm": {
        "name": "T",
        "controlled": true,
        "dagger": true
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "cu3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/4"
            },
            "wires": [
              0,
              1
            ]
          }
        ]
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ccx": {
    "description": "Toffoli aka \"CCNOT\" gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "dot",
        "not"
      ],
      "label": "CCNOT",
      "root": "x"
    },
    "exportInfo": {
      "quil": {
        "name": "CCNOT"
      },
      "cirq": {
        "name": "CCX",
        "notTfqSupported": true
      },
      "quest": {
        "name": "ccx",
        "func": "void ccx(Qureg qubits, const int q1, const int q2, const int q3) {\n    hadamard(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q2);\n    tGate(qubits, q3);\n    controlledNot(qubits, q1, q2);\n    hadamard(qubits, q3);\n    tGate(qubits, q1);\n    phaseShift(qubits, q2, -M_PI/4);\n    controlledNot(qubits, q1, q2);\n}"
      },
      "qsharp": {
        "name": "CCNOT"
      },
      "quirk": {
        "name": "X",
        "controlQubits": 2,
        "targetQubits": 1
      },
      "braket": {
        "name": "ccnot"
      },
      "aqasm": {
        "name": "CCNOT"
      },
      "cudaq": {
        "name": "x",
        "controlled": true,
        "controlWiresCount": 2
      }
    },
    "numControlQubits": 2,
    "numTargetQubits": 1
  },
  "cswap": {
    "description": "Controlled swap aka \"Fredkin\" gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "x",
        "x"
      ],
      "label": "SWP",
      "root": "swap"
    },
    "exportInfo": {
      "cirq": {
        "name": "CSWAP"
      },
      "quest": {
        "name": "cswap",
        "func": "void cswap(Qureg qubits, const int q1, const int q2, const int q3) {\n    controlledNot(qubits, q3, q2);\n    hadamard(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q2);\n    tGate(qubits, q3);\n    hadamard(qubits, q3);\n    controlledNot(qubits, q1, q2);\n    tGate(qubits, q1);\n    phaseShift(qubits, q2, -M_PI/4);\n    controlledNot(qubits, q2, q3);\n    controlledNot(qubits, q3, q2);\n}"
      },
      "qsharp": {
        "name": "Controlled SWAP"
      },
      "quil": {
        "name": "CSWAP"
      },
      "pyquil": {
        "name": "CSWAP"
      },
      "quirk": {
        "name": "Swap",
        "controlQubits": 1,
        "targetQubits": 2
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0,0,0,0,0], [0,1,0,0,0,0,0,0], [0,0,1,0,0,0,0,0], [0,0,0,1,0,0,0,0], [0,0,0,0,1,0,0,0], [0,0,0,0,0,0,1,0], [0,0,0,0,0,1,0,0], [0,0,0,0,0,0,0,1]]"
      },
      "aqasm": {
        "name": "SWAP",
        "controlled": true
      },
      "cudaq": {
        "name": "swap",
        "controlled": true,
        "controlWiresCount": 1
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 2
  },
  "csrswap": {
    "description": "Controlled square root of swap",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box",
        "box"
      ],
      "label": "&#x221A;SWP",
      "root": "srswap"
    },
    "exportInfo": {
      "quest": {
        "name": "csrswap",
        "func": "TODO"
      },
      "cirq": {
        "replacement": {
          "name": "srswap",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "csrswap",
        "defgate": "DEFGATE csrswap:\n    1, 0, 0, 0, 0, 0, 0, 0\n    0, 1, 0, 0, 0, 0, 0, 0\n    0, 0, 1, 0, 0, 0, 0, 0\n    0, 0, 0, 1, 0, 0, 0, 0\n    0, 0, 0, 0, 1, 0, 0, 0\n    0, 0, 0, 0, 0, 0.5+0.5i, 0.5-0.5i, 0\n    0, 0, 0, 0, 0, 0.5-0.5i, 0.5+0.5i, 0\n    0, 0, 0, 0, 0, 0, 0, 1"
      },
      "pyquil": {
        "name": "csrswap",
        "array": "[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,1,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0,0,0,0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,0,0,0,0,1]]"
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,1,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0,0,0,0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,0,0,0,0,1]]"
      },
      "aqasm": {
        "name": "SQRTSWAP",
        "controlled": true
      },
      "cudaq": {
        "name": "csrswap",
        "matrix": "[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,1,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0,0,0,0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,0,0,0,0,1]]"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 3
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 2
  },
  "reset": {
    "description": "Resets qubit",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RST"
    },
    "exportInfo": {
      "quil": {
        "name": "RESET"
      },
      "cirq": {
        "name": "reset",
        "notTfqSupported": true
      },
      "quest": {
        "name": "reset",
        "func": "TODO"
      },
      "qsharp": {
        "name": "Reset"
      },
      "cudaq": {
        "name": "reset"
      },
      "quirk": {
        "name": "|0⟩⟨0|",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "measure": {
    "description": "Measures qubit and stores outcome (0 or 1) into classical register",
    "drawingInfo": {
      "connectors": [
        "gauge"
      ],
      "label": ""
    },
    "exportInfo": {
      "quil": {
        "name": "MEASURE"
      },
      "cirq": {
        "name": "measure"
      },
      "quest": {
        "name": "measure"
      },
      "qsharp": {
        "name": "M"
      },
      "cudaq": {
        "name": "mz"
      },
      "quirk": {
        "name": "Measure",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "barrier": {
    "description": "Barrier",
    "drawingInfo": {
      "connectors": [
        "barrier"
      ],
      "label": "BAR"
    },
    "exportInfo": {
      "quil": {
        "name": "FENCE"
      },
      "quest": {
        "name": "barrier",
        "func": "TODO"
      },
      "quirk": {
        "name": "…",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  }
};

export function applyGateExportMetadata(basicGates) {
  for (const [name, entry] of Object.entries(GATE_COMPAT_METADATA)) {
    const target = basicGates[name];
    if (!target) continue;
    if (entry.description !== undefined) target.description = entry.description;
    if (entry.drawingInfo !== undefined) target.drawingInfo = JSON.parse(JSON.stringify(entry.drawingInfo));
    if (entry.exportInfo !== undefined) target.exportInfo = JSON.parse(JSON.stringify(entry.exportInfo));
    if (entry.numControlQubits !== undefined) target.numControlQubits = entry.numControlQubits;
    if (entry.numTargetQubits !== undefined) target.numTargetQubits = entry.numTargetQubits;
  }
  return basicGates;
}

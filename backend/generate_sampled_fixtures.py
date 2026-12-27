"""Références de la commande numérique, calculées avec python-control.

    python generate_sampled_fixtures.py

Écrit frontend/shared/lib/engine/sampled.fixtures.json, lu par les tests du moteur TypeScript.
"""

import json
from pathlib import Path

import control as ct
import numpy as np

OUT = Path(__file__).parent.parent / "frontend/shared/lib/engine/sampled.fixtures.json"

# nom, numérateur, dénominateur, période, (Kp, Ki, Kd, Tf)
CASES = [
    ("premier", [2], [1.5, 1], 0.3, (1.2, 0.8, 0, 0.05)),
    ("oscillant", [50], [1, 4, 25], 0.04, (0.6, 3, 0.1, 0.02)),
    ("troisieme", [1], [1, 3, 3, 1], 0.2, (2, 0.7, 1.5, 0.15)),
    ("integrateur", [0.5], [0.8, 1, 0], 0.1, (2, 0.3, 1, 0.1)),
    ("biproper", [1, 3], [1, 1], 0.25, (0.2, 0.4, 0, 0.05)),
    ("zero", [-0.5, 1], [1, 2, 1], 0.2, (0.8, 0.5, 0.3, 0.06)),
]


def pid(kp, ki, kd, tf):
    c = ct.tf([kp], [1])
    if ki:
        c = c + ct.tf([ki], [1, 0])
    if kd:
        c = c + ct.tf([kd, 0], [tf, 1])
    return c


def reference(name, num, den, period, gains):
    g = ct.sample_system(ct.tf(num, den), period, "zoh")
    if len(num) == len(den):
        # La mesure précède la commande : le gain direct agit une période plus tard.
        direct = num[0] / den[0]
        g = ct.minreal(g - direct + ct.tf([direct], [1, 0], period), 1e-9, verbose=False)
    c = ct.sample_system(pid(*gains), period, "tustin")
    loop = ct.minreal(ct.feedback(g * c, 1), 1e-9, verbose=False)
    margin = ct.margin(g * c)[1]
    return {
        "name": name, "num": num, "den": den, "T": period, "pid": gains,
        "gnum": g.num[0][0].tolist(), "gden": g.den[0][0].tolist(),
        "y": ct.step_response(loop, np.arange(41) * period).outputs.tolist(),
        "pm": float(margin), "radius": float(max(abs(ct.poles(loop)))),
    }


if __name__ == "__main__":
    OUT.write_text(json.dumps([reference(*case) for case in CASES]) + "\n")

"""Références des maquettes animées : équations écrites à part et intégrées par scipy.

    python generate_rig_fixtures.py

Écrit frontend/features/maquettes/model/rigs.fixtures.json, lu par les tests du site.
"""

import json
from math import cos, pi, sin, sqrt
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp

OUT = Path(__file__).parent.parent / "frontend/features/maquettes/model/rigs.fixtures.json"


def pendulum(s, u, d, z, dz):
    m, l = 0.2, 0.5
    return [s[1], (m * 9.81 * l * sin(s[0]) + u + d) / (m * l**2)]


def motor(s, u, d, z, dz):
    r, l, k, j, f = 1, 0.01, 0.1, 0.002, 0.001
    angle, speed, current = s
    return [speed, (k * current - f * speed + d) / j, (u - r * current - k * speed) / l]


def tank(s, u, d, z, dz):
    area, rest, flow = 0.5, 1, 0.005
    return [(flow + (u + d) / 1000 - flow / sqrt(rest) * sqrt(max(s[0], 0))) / area]


def suspension(s, u, d, z, dz):
    m, c, k = 2, 4, 50
    return [s[1], (u + d + c * (dz - s[1]) + k * (z - s[0])) / m]


def bump(t):
    if not 0 < t < 0.5:
        return 0, 0
    return 0.04 * (1 - cos(4 * pi * t)), 0.04 * 4 * pi * sin(4 * pi * t)


# maquette, équations, état initial, consigne, (Kp, Ki, Kd, Tf), limites, effort constant, durée, instant de la bosse
CASES = [
    ("pendule", pendulum, [0.2, 0], 0, (8, 5, 1.2, 0.01), (-0.8, 0.8), 0, 2, None),
    ("pendule", pendulum, [0.5, 0], 0.1, (8, 5, 1.2, 0.01), (-0.8, 0.8), 0.1, 2, None),
    ("moteur", motor, [0, 0, 0], pi / 2, (8, 0, 0.3, 0.01), (-12, 12), 0, 1.5, None),
    ("moteur", motor, [0, 0, 0], 1, (5, 4, 0, 0.01), (-12, 12), -0.3, 2, None),
    ("cuve", tank, [0.4], 1, (20, 0.15, 0, 1), (-5, 10), 0, 600, None),
    ("cuve", tank, [1.5], 0.3, (20, 0.15, 0, 1), (-5, 10), 1, 600, None),
    ("suspension", suspension, [-0.12, 0], 0, (100, 200, 20, 0.02), (-25, 25), 0, 2, 0.6),
    ("suspension", suspension, [0, 0], 0, None, (-25, 25), 3, 3, 0.2),
]


def reference(name, equations, start, setpoint, gains, limits, push, duration, at):
    size = len(start)

    def slope(t, s):
        z = bump(t - at) if at is not None else (0, 0)
        if gains is None:
            return [*equations(s[:size], 0, push, *z), 0, 0]
        kp, ki, kd, tf = gains
        e = setpoint - s[0]
        wanted = kp * e + s[size] + kd * (e - s[size + 1]) / tf
        u = min(limits[1], max(limits[0], wanted))
        frozen = (wanted > limits[1] and e > 0) or (wanted < limits[0] and e < 0)
        return [*equations(s[:size], u, push, *z), 0 if frozen else ki * e, (e - s[size + 1]) / tf]

    times = np.linspace(0, duration, 21)
    run = solve_ivp(slope, (0, duration), [*start, 0, setpoint - start[0]], t_eval=times, rtol=1e-9, atol=1e-11, max_step=duration / 4000)
    return {
        "id": name, "start": start, "setpoint": setpoint, "gains": gains, "push": push, "bump": at,
        "t": times.tolist(), "y": run.y[0].tolist(),
    }


if __name__ == "__main__":
    OUT.write_text(json.dumps([reference(*case) for case in CASES]) + "\n")

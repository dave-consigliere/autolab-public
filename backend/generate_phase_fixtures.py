"""Références pour les systèmes non linéaires : scipy à haute précision, indépendant du moteur."""
import json
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import fsolve

SYSTEMS = {
    "pendule": lambda x, u: [x[1], -9.81 / 0.8 * np.sin(x[0]) - 0.6 * x[1] + u],
    "van-der-pol": lambda x, u: [x[1], 1.5 * (1 - x[0] ** 2) * x[1] - x[0] + u],
    "duffing": lambda x, u: [x[1], x[0] - x[0] ** 3 - 0.3 * x[1] + u],
    "proies": lambda x, u: [1.1 * x[0] - 0.4 * x[0] * x[1], 0.1 * x[0] * x[1] - 0.4 * x[1]],
    "cuves": lambda x, u: [(u - 0.8 * np.sqrt(x[0])) / 1.5, (0.8 * np.sqrt(x[0]) - 0.8 * np.sqrt(x[1])) / 1.5],
}
RUNS = {  # départ, commande, durée
    "pendule": ([2.5, 1.0], 2.0, 12), "van-der-pol": ([0.3, 0.0], 0.0, 20), "duffing": ([-1.8, 1.0], 0.1, 25),
    "proies": ([6.0, 1.5], 0.0, 30), "cuves": ([0.5, 2.0], 1.0, 20),
}
GUESS = {"pendule": [0.2, 0], "van-der-pol": [0.1, 0], "duffing": [1, 0], "proies": [4, 3], "cuves": [1.5, 1.5]}


def solve(f, x0, u, t, **more):
    return solve_ivp(lambda _, x: f(x, u), [0, t], x0, method="DOP853", rtol=1e-12, atol=1e-13, **more)


def jacobian(f, x, u, h=1e-6):
    x = np.array(x, float)
    a = np.column_stack([(np.array(f(x + h * e, u)) - np.array(f(x - h * e, u))) / (2 * h) for e in np.eye(2)])
    b = (np.array(f(x, u + h)) - np.array(f(x, u - h))) / (2 * h)
    return a.tolist(), b.tolist()


def cycle(f, x0, u):
    """Période et amplitude de l'orbite rejointe, par les montées de x1 par sa valeur moyenne."""
    x = solve(f, x0, u, 200).y[:, -1]
    long = solve(f, x, u, 60, dense_output=True)
    level = (long.y[0].min() + long.y[0].max()) / 2
    event = lambda _, x: x[0] - level
    event.direction = 1
    hits = solve_ivp(lambda _, x: f(x, u), [0, 60], x, method="DOP853", rtol=1e-12, atol=1e-13, events=event).t_events[0]
    fine = long.sol(np.linspace(hits[1], hits[2], 40001))
    return {"period": hits[2] - hits[1], "low": fine.min(axis=1).tolist(), "high": fine.max(axis=1).tolist()}


out = {}
for name, f in SYSTEMS.items():
    x0, u, t = RUNS[name]
    points = np.linspace(0, t, 9)[1:]
    at = fsolve(lambda x: f(x, u), GUESS[name], xtol=1e-14)
    a, b = jacobian(f, at, u)
    out[name] = {"x0": x0, "u": u, "duration": t, "t": points.tolist(), "x": solve(f, x0, u, t, t_eval=points).y.T.tolist(), "equilibrium": at.tolist(), "a": a, "b": b}
for name in ("van-der-pol", "proies"):
    out[name]["cycle"] = cycle(SYSTEMS[name], RUNS[name][0], RUNS[name][1])

path = Path(__file__).parent.parent / "frontend/shared/lib/engine/phase.fixtures.json"
path.write_text(json.dumps(out, indent=1) + "\n")

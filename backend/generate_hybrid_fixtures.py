"""Références des blocs mathématiques, logiques et à seuil de l'atelier.

    python generate_hybrid_fixtures.py

Chaque schéma est réécrit à la main en équations différentielles, puis intégré par scipy, qui s'arrête à chaque
franchissement de seuil. Écrit frontend/shared/lib/engine/hybrid.fixtures.json, lu par les tests du site.
"""

import json
from math import exp, sin, sqrt
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp

OUT = Path(__file__).parent.parent / "frontend/shared/lib/engine/hybrid.fixtures.json"


def integrate(rhs, start, duration, mode=None, crossing=None, switch=None, breaks=()):
    """Intègre par morceaux. crossing(t, x, mode) s'annule à un seuil, switch(t, x, mode) rend l'état suivant."""
    grid = np.linspace(0, duration, 41)
    x, t, out, dates = np.array(start, float), 0.0, [], []
    stops = sorted({b for b in breaks if 0 < b < duration} | {duration})
    while t < duration:
        stop = min(s for s in stops if s > t)
        event = None
        if crossing:
            def event(s, q, m=mode):
                return crossing(s, q, m)
            event.terminal = True
            event.direction = -1  # la marge avant le seuil diminue
        r = solve_ivp(lambda s, q: rhs(s, q, mode), (t, stop), x, events=event, dense_output=True, rtol=1e-10, atol=1e-12, max_step=0.05)
        inside = [g for g in grid if t <= g < r.t[-1]]
        out += [[float(g), *map(float, r.sol(g)), mode] for g in inside]
        t, x = float(r.t[-1]), r.y[:, -1]
        if r.status == 1:
            mode = switch(t, x, mode)
            dates.append(t)
    out.append([duration, *map(float, x), mode])
    return out, dates


def block(id, num, den, *inputs):
    return {"id": id, "h": {"num": num, "den": den}, "inputs": [{"from": f, "sign": s, "port": p} for f, s, p in inputs]}


def op(id, kind, *inputs, **settings):
    return {**block(id, [1], [1], *inputs), "op": {"type": kind, **settings}}


def source(id, amplitude, **settings):
    return {"id": id, "amplitude": amplitude, "time": 0, "role": "reference", **settings}


def case(name, duration, sources, blocks, probe, samples, value, dates=()):
    # Un instant voisin d'un saut n'a pas de valeur bien définie : il est écarté.
    kept = [s for s in samples if all(abs(s[0] - d) > 1e-3 for d in dates)]
    return {
        "name": name, "duration": duration, "sources": sources, "blocks": blocks, "probe": probe,
        "t": [s[0] for s in kept], "y": [value(*s) for s in kept], "dates": list(dates),
    }


cases = []

# Thermostat : relais de seuils 19 et 21 sur un premier ordre, τ = 5 s, 30 degrés au plus.
samples, dates = integrate(
    lambda t, x, m: [((30 if m else 0) - x[0]) / 5], [0], 30, mode=1,
    crossing=lambda t, x, m: 21 - x[0] if m else x[0] - 19, switch=lambda t, x, m: 0 if m else 1,
)
cases.append(case(
    "thermostat à hystérésis", 30, [source("r", 20)],
    [block("e", [1], [1], ("r", 1, 0), ("g", -1, 0)), op("k", "relay", ("e", 1, 0), on=1, off=-1, high=30, low=0), block("g", [1], [5, 1], ("k", 1, 0))],
    "g", samples, lambda t, x, m: x, dates,
))

# Cycle limite : relais ±1 sans seuil mort, hystérésis 0,1, procédé 2 / (s·(s+1)).
samples, dates = integrate(
    lambda t, x, m: [x[1], 2 * m - x[1]], [0, 0], 20, mode=1,
    crossing=lambda t, x, m: (1 - x[0]) + 0.1 if m > 0 else 0.1 - (1 - x[0]), switch=lambda t, x, m: -m,
)
cases.append(case(
    "cycle limite d'un relais", 20, [source("r", 1)],
    [block("e", [1], [1], ("r", 1, 0), ("g", -1, 0)), op("k", "relay", ("e", 1, 0), on=0.1, off=-0.1, high=1, low=-1), block("g", [2], [1, 1, 0], ("k", 1, 0))],
    "g", samples, lambda t, x, v, m: x, dates,
))

# Cuve : 2·h' = u − 0,8·√h, régulateur PI de gains 3 et 0,5, débit entre 0 et 2.
def tank(t, x, m):
    e = 1.5 - x[0]
    u = min(2, max(0, 3 * e + 0.5 * x[1]))
    return [(u - 0.8 * sqrt(max(x[0], 0))) / 2, e]


samples, _ = integrate(tank, [0, 0], 40)
cases.append(case(
    "cuve de Torricelli régulée", 40, [source("r", 1.5)],
    [
        block("e", [1], [1], ("r", 1, 0), ("h", -1, 0)), block("c", [3, 0.5], [1, 0], ("e", 1, 0)), {**block("u", [1], [1], ("c", 1, 0)), "limits": [0, 2]},
        op("q", "function", ("h", 1, 0), fn="sqrt"), block("k", [0.8], [1], ("q", 1, 0)), block("h", [0.5], [1, 0], ("u", 1, 0), ("k", -1, 0)),
    ],
    "h", samples, lambda t, h, i, m: h,
))

# Oscillateur de Van der Pol poussé par un échelon de 0,5 : x'' = 1,5·(1 − x²)·x' − x + 0,5.
samples, _ = integrate(lambda t, x, m: [x[1], 1.5 * (1 - x[0] ** 2) * x[1] - x[0] + 0.5], [0, 0], 25)
cases.append(case(
    "oscillateur de Van der Pol", 25, [source("r", 0.5), source("one", 1)],
    [
        op("sq", "function", ("x", 1, 0), fn="square"), block("f", [1.5], [1], ("one", 1, 0), ("sq", -1, 0)), op("p", "product", ("f", 1, 0), ("v", 1, 1)),
        block("v", [1], [1, 0], ("p", 1, 0), ("x", -1, 0), ("r", 1, 0)), block("x", [1], [1, 0], ("v", 1, 0)),
    ],
    "x", samples, lambda t, x, v, m: x,
))

# Pendule amorti : θ'' = 2,2·e^(−t/4) − 0,3·θ' − sin θ. L'effort est l'exponentielle d'une rampe.
samples, _ = integrate(lambda t, x, m: [x[1], 2.2 * exp(-0.25 * t) - 0.3 * x[1] - sin(x[0])], [0, 0], 30)
cases.append(case(
    "pendule poussé par une exponentielle", 30, [source("t", 1, wave="ramp")],
    [
        block("a", [-0.25], [1], ("t", 1, 0)), op("x", "function", ("a", 1, 0), fn="exp"), block("u", [2.2], [1], ("x", 1, 0)),
        op("s", "function", ("p", 1, 0), fn="sin"), block("w", [1], [1, 0.3], ("u", 1, 0), ("s", -1, 0)), block("p", [1], [1, 0], ("w", 1, 0)),
    ],
    "p", samples, lambda t, p, w, m: p,
))

# Remplissage entre deux niveaux : la bascule lance la pompe sous 1 et l'arrête au-dessus de 3, le débit de fuite vaut 0,4.
samples, dates = integrate(
    lambda t, x, m: [(1 if m else 0) - 0.4], [0], 40, mode=1,
    crossing=lambda t, x, m: 3 - x[0] if m else x[0] - 1, switch=lambda t, x, m: 0 if m else 1,
)
cases.append(case(
    "remplissage par bascule", 40, [source("low", 1), source("high", 3), source("leak", 0.4)],
    [
        op("s", "compare", ("h", 1, 0), ("low", 1, 1), test="<"), op("z", "compare", ("h", 1, 0), ("high", 1, 1), test=">"),
        op("q", "latch", ("s", 1, 0), ("z", 1, 1)), block("h", [1], [1, 0], ("q", 1, 0), ("leak", -1, 0)),
    ],
    "h", samples, lambda t, h, m: h, dates,
))

# Créneaux de période 3 à 40 %, choisis tant que la rampe reste sous 5, sinon un niveau de −1, vus par un premier ordre.
def chosen(t, x, m):
    return [((2 if (t + 1e-9) % 3 < 1.2 else 0) if t < 5 else -1) - x[0]]


edges = [k * 3 + d for k in range(5) for d in (0, 1.2)] + [5]
samples, _ = integrate(chosen, [0], 12, breaks=edges)
cases.append(case(
    "créneaux et commutateur", 12, [source("p", 2, wave="pulse", period=3, duty=0.4), source("t", 1, wave="ramp"), source("five", 5), source("n", -1)],
    [
        op("c", "compare", ("t", 1, 0), ("five", 1, 1), test=">="), op("no", "gate", ("c", 1, 0), gate="not"),
        op("w", "switch", ("p", 1, 0), ("no", 1, 1), ("n", 1, 2)), block("g", [1], [1, 1], ("w", 1, 0)),
    ],
    "g", samples, lambda t, x, m: x,
))

# Sans dynamique : zone morte, minimum, maximum, cosinus, valeur absolue et division d'un sinus.
def static(t):
    a = 2 * sin(1.7 * t)
    dead = a - 0.5 if a > 0.5 else a + 0.5 if a < -0.5 else 0
    return max(min(dead, 1), -1.2) / (1 + abs(a)) * np.cos(a)


grid = np.linspace(0, 10, 41)
cases.append(case(
    "chaîne sans dynamique", 10, [source("a", 2, wave="sine", omega=1.7), source("one", 1), source("low", -1.2)],
    [
        op("d", "dead-zone", ("a", 1, 0), low=-0.5, high=0.5), op("m", "min", ("d", 1, 0), ("one", 1, 1)), op("x", "max", ("m", 1, 0), ("low", 1, 1)),
        op("b", "function", ("a", 1, 0), fn="abs"), block("i", [1], [1], ("one", 1, 0), ("b", 1, 0)), op("q", "divide", ("x", 1, 0), ("i", 1, 1)),
        op("c", "function", ("a", 1, 0), fn="cos"), op("y", "product", ("q", 1, 0), ("c", 1, 1)),
    ],
    "y", [[float(t)] for t in grid], lambda t: float(static(t)),
))

# Boucle instantanée non linéaire : y = r − y² avec r = 2·sin(t) borné à 0, soit y = (−1 + √(1 + 4r)) / 2.
cases.append(case(
    "boucle instantanée", 6, [source("a", 2, wave="sine", omega=1), source("zero", 0)],
    [
        op("r", "max", ("a", 1, 0), ("zero", 1, 1)), block("y", [1], [1], ("r", 1, 0), ("s", -1, 0)), op("s", "function", ("y", 1, 0), fn="square"),
    ],
    "y", [[float(t)] for t in np.linspace(0, 6, 41)], lambda t: (-1 + sqrt(1 + 4 * max(2 * sin(t), 0))) / 2,
))

OUT.write_text(json.dumps(cases, ensure_ascii=False, indent=1) + "\n")
print(f"{len(cases)} schémas, {OUT.stat().st_size // 1024} ko")

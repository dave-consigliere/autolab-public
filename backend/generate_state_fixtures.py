"""Références de l'espace d'état, calculées avec python-control et scipy.

    python generate_state_fixtures.py

Écrit frontend/shared/lib/engine/state.fixtures.json, lu par les tests du moteur TypeScript.
"""

import json
from pathlib import Path

import control as ct
import numpy as np
from scipy.integrate import solve_ivp

OUT = Path(__file__).parent.parent / "frontend/shared/lib/engine/state.fixtures.json"


def random_model(n, seed):
    rng = np.random.default_rng(seed)
    unit = 10 ** rng.uniform(-1.5, 1.5, n)  # états d'unités très différentes
    a = rng.normal(size=(n, n)) * unit[:, None] / unit
    return a.tolist(), (rng.normal(size=n) * unit).tolist(), (rng.normal(size=n) / unit).tolist(), 0.0


# nom, (A, B, C, D), pôles de la boucle, pôles avec action intégrale, pôles de l'observateur
CASES = [
    ("moteur", ([[0, 1, 0], [0, -10, 1], [0, -0.02, -2]], [0, 0, 2], [1, 0, 0], 0),
     [-3 + 3j, -3 - 3j, -8], [-3 + 3j, -3 - 3j, -8, -4], [-15, -17, -19]),
    ("pendule", ([[0, 1, 0, 0], [0, -0.1818, 2.6727, 0], [0, 0, 0, 1], [0, -0.4545, 31.1818, 0]], [0, 1.8182, 0, 4.5455], [1, 0, 0, 0], 0),
     [-2 + 2j, -2 - 2j, -5, -6], [-2 + 2j, -2 - 2j, -5, -6, -2.5], [-12, -13, -14, -15]),
    ("direct", ([[0, 1], [-4, -0.4]], [0, 1], [1, 0.5], 0.5), [-2 + 1j, -2 - 1j], [-2 + 1j, -2 - 1j, -3], [-9, -11]),
    ("ordre5", random_model(5, 3), [-1 + 2j, -1 - 2j, -2, -3, -4], [-1 + 2j, -1 - 2j, -2, -3, -4, -5], [-6, -7, -8, -9, -10]),
    ("ordre6", random_model(6, 8), [-1 + 1j, -1 - 1j, -2 + 1j, -2 - 1j, -3, -4], [-1 + 1j, -1 - 1j, -2 + 1j, -2 - 1j, -3, -4, -5], [-6, -7, -8, -9, -10, -11]),
]


def closed_loop(model, k, ke, n, l, duration, x0, setpoint, disturbance):
    """Intègre les équations une à une, sans assembler de matrice."""
    a, b, c, d = model
    size = len(b)

    def signals(t, s):
        x, z, e = s[:size], s[size], s[size + 1:]
        u = -k @ (x if l is None else e) - (0 if ke is None else ke * z) + n * setpoint
        extra = disturbance if t >= duration / 2 else 0
        return u, c @ x + d * (u + extra), extra

    def slope(t, s):
        x, e = s[:size], s[size + 1:]
        u, y, extra = signals(t, s)
        gain = np.zeros(size) if l is None else l
        return np.concatenate([a @ x + b * (u + extra), [setpoint - y], a @ e + b * u + gain * (y - c @ e - d * u)])

    out = []
    start = np.concatenate([x0, np.zeros(size + 1)])
    for part in (0, 1):
        t = np.linspace(part, part + 1, 11) * duration / 2
        run = solve_ivp(slope, t[[0, -1]], start, t_eval=t, rtol=1e-11, atol=1e-13, method="LSODA")
        out += [signals(max(ti, duration / 2) if part else ti - 1e-9, s) for ti, s in zip(t[:-1], run.y.T)]
        start = run.y[:, -1]
    return [o[1] for o in out], [o[0] for o in out]


def phase_margin(model, k, ke, l):
    """Boucle ouverte à l'entrée du système, avec python-control."""
    a, b, c, d = model
    n = len(b)
    plant = ct.ss(a, b[:, None], np.vstack([c, np.eye(n)]), np.vstack([[[d]], np.zeros((n, 1))]))
    # Régulateur : entrées [y, x], sortie −u.
    if l is None:
        ac, bc = np.zeros((0, 0)), np.zeros((0, 1 + n))
        cc, dc = np.zeros((1, 0)), np.concatenate([[0], k])[None, :]
    else:
        ac = a - np.outer(l, c) - np.outer(b - l * d, k)
        bc = np.hstack([l[:, None], np.zeros((n, n))])
        cc, dc = k[None, :], np.zeros((1, 1 + n))
    if ke is not None:
        m = len(ac)
        drive = np.zeros((m, 1)) if l is None else -(b - l * d)[:, None] * ke
        ac = np.block([[ac, drive], [np.zeros((1, m)), np.zeros((1, 1))]])
        bc = np.vstack([bc, np.concatenate([[-1], np.zeros(n)])])
        cc = np.hstack([cc, [[ke]]])
    loop = ct.ss(ac, bc, cc, dc) * plant
    w = np.logspace(-4, 5, 400001)
    value = np.squeeze(loop(1j * w))
    cross = np.nonzero(np.diff(np.sign(np.abs(value) - 1)))[0]
    return float(min(abs(np.degrees(np.angle(-value[i]))) for i in cross)) if len(cross) else None


def reference(name, model, poles, with_integral, observer):
    a, b, c, d = np.array(model[0], float), np.array(model[1], float), np.array(model[2], float), float(model[3])
    n = len(b)
    system = ct.ss(a, b[:, None], c[None, :], [[d]])
    k = np.asarray(ct.place(a, b[:, None], poles)).ravel()
    ae = np.block([[a, np.zeros((n, 1))], [-c[None, :], np.zeros((1, 1))]])
    be = np.append(b, -d)
    ke = np.asarray(ct.place(ae, be[:, None], with_integral)).ravel()
    l = np.asarray(ct.place(a.T, c[:, None], observer)).ravel()
    q = np.arange(1, n + 1) / 2
    optimal = np.asarray(ct.lqr(a, b[:, None], np.diag(q), [[0.3]])[0]).ravel()
    gain = 1 / ((c - d * k) @ np.linalg.solve(np.outer(b, k) - a, b) + d)
    w = [0.1, 1, 10]
    x0 = [0.1 * (i + 1) for i in range(n)]
    m = (a, b, c, d)
    runs = [
        {"integral": integral, "observer": seen, "margin": phase_margin(m, *([ke[:n], ke[n]] if integral else [k, None]), l if seen else None),
         **dict(zip(("y", "u"), closed_loop(m, ke[:n] if integral else k, ke[n] if integral else None, 0 if integral else gain, l if seen else None, 6, x0, 1.5, 0.7)))}
        for integral in (False, True) for seen in (False, True)
    ]
    pairs = lambda z: [[float(p.real), float(p.imag)] for p in np.sort_complex(np.asarray(z, complex))]
    return {
        "name": name, "a": a.tolist(), "b": b.tolist(), "c": c.tolist(), "d": d,
        "eigen": pairs(np.linalg.eigvals(a)), "g": [[g.real, g.imag] for g in np.asarray(system(1j * np.array(w)))], "w": w,
        "poles": pairs(poles), "k": k.tolist(), "integralPoles": pairs(with_integral), "ke": ke.tolist(),
        "observer": pairs(observer), "l": l.tolist(), "q": q.tolist(), "r": 0.3, "lqr": optimal.tolist(), "n": float(gain),
        "x0": x0, "runs": runs,
    }


if __name__ == "__main__":
    OUT.write_text(json.dumps([reference(*case) for case in CASES]) + "\n")

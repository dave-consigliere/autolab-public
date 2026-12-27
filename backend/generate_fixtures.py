"""Produit les valeurs de référence du moteur web avec python-control et SciPy.

    python generate_fixtures.py

Écrit frontend/shared/lib/engine/fixtures.json, lu par les tests du moteur TypeScript.
"""
import json
from pathlib import Path

import control as ct
import numpy as np

OUT = Path(__file__).parent.parent / "frontend/shared/lib/engine/fixtures.json"


def pid_tf(kp, ki, kd, tf):
    c = ct.tf([kp], [1])
    if ki:
        c = c + ct.tf([ki], [1, 0])
    if kd:
        c = c + ct.tf([kd, 0], [tf, 1])
    return c


def finite(v):
    # Une marge de 1e10 ou plus correspond à un gain nul à cette pulsation.
    return None if v is None or not abs(v) < 1e10 else float(v)


PLANTS = {
    "premier": ([2], [1.5, 1]),
    "second": ([50], [1, 4, 25]),
    "resonant": ([400], [1, 0.4, 400]),
    "integrateur": ([1], [1, 1, 0]),
    "triple": ([1], [1, 3, 3, 1]),
    "ordre5": ([3, 6], np.poly([-1, -2, -3, -0.5, -10]).tolist()),
    "nonminimal": ([-1, 1], [1, 2, 1]),
    "instable": ([1], [1, -1]),
    "zeros_axe": ([1, 0, 4], [1, 2, 5, 3]),
    "biproper": ([1, 2], [2, 1]),
    "disperse": ([1e4], np.poly([-0.01, -1, -100, -1000]).tolist()),
}


def linear_cases():
    cases = []
    for name, (num, den) in PLANTS.items():
        g = ct.tf(num, den)
        T = np.linspace(0, 10, 41)
        _, y = ct.step_response(g, T)
        w = np.logspace(-2, 2, 41)
        h = np.asarray(ct.frequency_response(g, w).complex).flatten()
        gm, pm, sm, wpc, wgc, wms = ct.stability_margins(g)
        cases.append(
            {
                "name": name, "num": list(map(float, num)), "den": list(map(float, den)),
                "t": T.tolist(), "y": np.asarray(y).flatten().tolist(),
                "w": w.tolist(), "re": h.real.tolist(), "im": h.imag.tolist(),
                "gm": finite(gm), "pm": finite(pm), "sm": finite(sm),
                "wpc": finite(wpc), "wgc": finite(wgc),
                "poles": [[p.real, p.imag] for p in g.poles()],
                "closed_unstable": int(np.sum(ct.feedback(g).poles().real > 1e-9)),
            }
        )
    return cases


def closed_cases():
    cases = []
    for name, pid in [
        ("premier", (2, 1, 0, 0.05)), ("premier", (2, 1, 0.5, 0.05)), ("second", (0.3, 1, 0.05, 0.01)),
        ("integrateur", (3, 0, 1, 0.1)), ("triple", (2, 0.8, 1.5, 0.1)), ("instable", (4, 2, 0, 0.1)),
        ("triple", (10, 0, 0, 0.1)), ("nonminimal", (0.5, 0.3, 0, 0.1)), ("biproper", (1, 2, 0, 0.1)),
    ]:
        g = ct.tf(*PLANTS[name])
        c = pid_tf(*pid)
        T = np.linspace(0, 10, 41)
        td, d = 4.03, -0.5
        y = ct.step_response(ct.feedback(c * g, 1), T)[1]
        u = ct.step_response(ct.feedback(c, g), T)[1]
        gd = ct.ss(ct.feedback(g, c))
        yd = np.zeros_like(T)
        ud = np.zeros_like(T)
        gu = ct.ss(ct.feedback(c * g, 1))
        for k, tk in enumerate(T):
            if tk > td:
                yd[k] = ct.step_response(gd, np.linspace(0, tk - td, 400))[1][-1]
                ud[k] = -ct.step_response(gu, np.linspace(0, tk - td, 400))[1][-1]
        gm, pm, sm, *_ = ct.stability_margins(c * g)
        cases.append(
            {
                "name": f"{name} {pid}", "gm": finite(gm), "pm": finite(pm), "sm": finite(sm),
                "num": list(map(float, PLANTS[name][0])),
                "den": list(map(float, PLANTS[name][1])), "pid": pid, "td": td, "d": d,
                "t": T.tolist(), "y": (np.asarray(y).flatten() + d * yd).tolist(),
                "u": (np.asarray(u).flatten() + d * ud).tolist(),
            }
        )
    return cases


def integrate(num, den, pid, delay, sat, windup, td, d, duration, h):
    """Runge-Kutta 4 direct sur les équations, avec mémoire de la commande retardée."""
    kp, ki, kd, tf = pid
    sys = ct.ss(ct.tf(num, den))
    A, B, C = sys.A.tolist(), sys.B.flatten().tolist(), sys.C.flatten().tolist()
    n = len(A)
    lag = round(delay / h)
    steps = round(duration / h)
    lo, hi = sat or (-1e300, 1e300)
    history = []

    def control(z):
        y = sum(c * v for c, v in zip(C, z))
        e = 1 - y
        raw = kp * e + z[n] + (kd / tf * (e - z[n + 1]) if kd else 0)
        return y, e, raw, min(hi, max(lo, raw))

    def f(z, stage, k):
        _, e, raw, u = control(z)
        if lag:
            i = k - lag
            a = history[i] if i >= 0 else 0
            b = history[i + 1] if i >= 0 else 0
            u = a + (b - a) * stage
        td_index = round((td + delay) / h)
        v = u + (d if k >= td_index else 0)
        frozen = windup and ((raw > hi and ki * e > 0) or (raw < lo and ki * e < 0))
        dz = [sum(a * q for a, q in zip(A[i], z)) + B[i] * v for i in range(n)]
        return dz + [0 if frozen else ki * e, (e - z[n + 1]) / tf]

    z = [0.0] * (n + 2)
    out_y, out_u = [], []
    for k in range(steps + 1):
        y, _, _, u = control(z)
        history.append(u)
        out_y.append(y)
        out_u.append(u)
        k1 = f(z, 0, k)
        k2 = f([a + h / 2 * b for a, b in zip(z, k1)], 0.5, k)
        k3 = f([a + h / 2 * b for a, b in zip(z, k2)], 0.5, k)
        k4 = f([a + h * b for a, b in zip(z, k3)], 1, k)
        z = [a + h / 6 * (p + 2 * q + 2 * r + s) for a, p, q, r, s in zip(z, k1, k2, k3, k4)]
    return out_y, out_u


def stepwise_cases():
    cases = []
    for name, pid, delay, sat, windup in [
        ("premier", (1, 0.5, 0, 0.1), 0.4, None, False),
        ("triple", (1.5, 0.5, 0.8, 0.1), 0.3, None, False),
        ("triple", (4, 1.5, 2, 0.1), 0, (-0.5, 2), False),
        ("triple", (4, 1.5, 2, 0.1), 0, (-0.5, 2), True),
        ("integrateur", (3, 0, 1, 0.1), 0.2, (-1, 1), False),
        ("premier", (3, 2, 0, 0.1), 0.5, (0, 0.8), True),
    ]:
        num, den = PLANTS[name]
        h = 1e-3
        y, u = integrate(num, den, pid, delay, sat, windup, 6, -0.3, 12, h)
        pick = range(50, 12001, 250)
        cases.append(
            {
                "name": f"{name} {pid} L={delay} sat={sat} aw={windup}",
                "num": list(map(float, num)), "den": list(map(float, den)), "pid": pid,
                "delay": delay, "sat": sat, "windup": windup, "td": 6, "d": -0.3, "duration": 12,
                "t": [k * h for k in pick], "y": [y[k] for k in pick], "u": [u[k] for k in pick],
            }
        )
    return cases


def unstable_poles(num, den, delay):
    """Nombre de pôles instables de 1 + L(s)·e^(-Ls), par le principe de l'argument.

    Renvoie None si la courbe passe trop près de -1 pour conclure.
    """
    open_poles = np.roots(den)
    if np.min(np.abs(open_poles)) < 1e-9:  # intégrateur : approximation de Padé
        real = ct.feedback(ct.tf(num, den) * ct.tf(*ct.pade(delay, 8))).poles().real
        return None if np.min(np.abs(real)) < 1e-3 else int(np.sum(real > 0))
    w = np.concatenate((np.linspace(0, 200, 400001), np.logspace(np.log10(200), 6, 200001)[1:]))
    f = 1 + np.polyval(num, 1j * w) / np.polyval(den, 1j * w) * np.exp(-1j * w * delay)
    if np.min(np.abs(f)) < 1e-3:
        return None
    turns = np.sum(np.angle(f[1:] / f[:-1])) / np.pi
    return int(np.sum(open_poles.real > 0)) - round(turns)


def delay_cases():
    cases = []
    for name in ["premier", "second", "integrateur", "triple", "instable", "nonminimal", "resonant"]:
        for gain in [0.3, 1.5, 4]:
            for delay in [0.05, 0.3, 1]:
                num, den = PLANTS[name]
                num = [gain * v for v in num]
                count = unstable_poles(num, den, delay)
                if count is not None:
                    cases.append(
                        {"name": f"{name} x{gain} L={delay}", "num": num, "den": list(map(float, den)),
                         "delay": delay, "unstable": count}
                    )
    return cases


def diagram_cases():
    """Schémas aléatoires résolus dans l'espace d'état : u = M·y + r, y = C·x + D·u."""
    rng = np.random.default_rng(7)
    library = [([2.0], [1.5, 1.0]), ([3.0], [1.0, 0.8, 4.0]), ([1.0], [1.0, 0.0]), ([0.7], [1.0]),
               ([1.0, 2.0], [0.2, 1.0]), ([2.0, 1.0], [0.05, 1.0, 0.0])]
    cases = []
    while len(cases) < 24:
        n = int(rng.integers(2, 7))
        chosen = [library[k] for k in rng.integers(0, len(library), n)]
        # Une chaîne, plus des liaisons au hasard : retours, branches et rebouclages croisés.
        M = np.diag(np.ones(n - 1), -1)
        for _ in range(int(rng.integers(1, 4))):
            M[rng.integers(0, n), rng.integers(0, n)] = rng.choice([-1, 1])
        systems = [ct.ss(ct.tf(*h)) for h in chosen]
        A, B, C, D = (np.zeros((0, 0)),) * 4
        for g in systems:
            A, B, C, D = (np.block([[X, np.zeros((X.shape[0], Y.shape[1]))], [np.zeros((Y.shape[0], X.shape[1])), Y]])
                          for X, Y in ((A, g.A), (B, g.B), (C, g.C), (D, g.D)))
        E = np.zeros((n, 1))
        E[0] = 1
        loop = np.eye(n) - D @ M
        if abs(np.linalg.det(loop)) < 1e-3 or len(A) == 0:
            continue
        S = np.linalg.inv(loop)
        closed = ct.ss(A + B @ M @ S @ C, B @ (E + M @ S @ D @ E), S @ C, S @ D @ E)
        poles = np.linalg.eigvals(closed.A)
        if poles.real.max() > 1.5:
            continue
        t = np.linspace(0, 8, 9)
        fine = np.linspace(0, 8, 8001)
        y = np.asarray(ct.step_response(closed, fine).outputs).reshape(n, -1)[:, ::1000]
        links = [[int(j), int(i), int(M[i, j])] for i in range(n) for j in range(n) if M[i, j]]
        cases.append({"name": f"schema {len(cases) + 1}, {n} blocs", "blocks": [{"num": a, "den": b} for a, b in chosen],
                      "links": links, "t": t.tolist(), "y": y.tolist(),
                      "poles": [[float(p.real), float(p.imag)] for p in poles]})
    return cases


if __name__ == "__main__":
    data = {
        "linear": linear_cases(), "closed": closed_cases(),
        "stepwise": stepwise_cases(), "delay": delay_cases(), "diagrams": diagram_cases(),
    }
    text = json.dumps(data, separators=(",", ":"))
    text = json.dumps(json.loads(text, parse_float=lambda v: float(f"{float(v):.10g}")), separators=(",", ":"))
    OUT.write_text(text + "\n", encoding="utf-8")
    print({k: len(v) for k, v in data.items()}, len(text))

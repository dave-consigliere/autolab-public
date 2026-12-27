"""API AutoLab : calculs de référence fondés sur python-control.

L'interface web calcule directement dans le navigateur. Cette API sert aux
scripts externes et produit les valeurs de référence des tests du moteur web
(voir generate_fixtures.py).
"""
import math

import control as ct
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="AutoLab API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

MIN_POINTS = 500
MAX_POINTS = 20000
POINTS_PER_PERIOD = 40
MAX_ORDER = 20


# --- Modèles ---
class FiniteModel(BaseModel):
    model_config = {"allow_inf_nan": False}


class FirstOrderParams(FiniteModel):
    K: float
    tau: float = Field(gt=0)
    duration: float = Field(default=10.0, gt=0, le=10000)


class SecondOrderParams(FiniteModel):
    K: float
    omega_n: float = Field(gt=0)
    zeta: float
    duration: float = Field(default=10.0, gt=0, le=10000)


class PIDParams(FiniteModel):
    process_K: float
    process_tau: float = Field(gt=0)
    Kp: float
    Ki: float
    Kd: float
    duration: float = Field(default=10.0, gt=0, le=10000)
    dist_time: float = Field(default=5.0, ge=0)
    dist_amp: float = 0.0


class FreqParams(FiniteModel):
    K: float
    omega_n: float = Field(gt=0)
    zeta: float


class GeneralParams(FiniteModel):
    num: list[float] = Field(min_length=1, max_length=MAX_ORDER + 1)  # [1, 2] pour s + 2
    den: list[float] = Field(min_length=1, max_length=MAX_ORDER + 1)  # [1, 3, 2] pour s^2 + 3s + 2
    duration: float = Field(default=10.0, gt=0, le=10000)


# --- Utilitaires ---
def make_tf(num, den):
    """Construit G(s) et refuse les fonctions que l'on ne peut pas simuler."""
    num = np.trim_zeros(np.asarray(num, dtype=float), "f")
    den = np.trim_zeros(np.asarray(den, dtype=float), "f")
    if len(den) == 0:
        raise HTTPException(422, "Le dénominateur ne peut pas être nul.")
    if len(num) == 0:
        num = np.zeros(1)
    if len(num) > len(den):
        raise HTTPException(
            422, "Système impropre : le degré du numérateur dépasse celui du dénominateur."
        )
    return ct.tf(num, den)


def is_stable(sys):
    return bool(np.all(np.real(sys.poles()) < 0))


def time_grid(sys, duration):
    """Assez de points pour décrire chaque oscillation, quelle que soit la durée."""
    poles = sys.poles()
    wd = float(np.max(np.abs(np.imag(poles)))) if len(poles) else 0.0
    wanted = duration * wd / (2 * math.pi) * POINTS_PER_PERIOD
    return np.linspace(0, duration, int(min(MAX_POINTS, max(MIN_POINTS, wanted))))


def step(sys, T):
    _, y = ct.step_response(sys, T)
    y = np.asarray(y, dtype=float).flatten()
    if not np.all(np.isfinite(y)):
        raise HTTPException(
            422, "La réponse diverge au-delà des valeurs calculables. Réduisez la durée."
        )
    return y


def calculate_metrics(T, y, final_value):
    """Dépassement (%), temps de réponse à 5 % et temps de montée 0-90 %.

    Une valeur None signifie que la grandeur n'est pas définie ou pas atteinte
    pendant la durée simulée.
    """
    if final_value is None or abs(final_value) < 1e-12:
        return {"overshoot": None, "tr_5": None, "tm": None}
    z = np.asarray(y, dtype=float) / final_value

    outside = np.where(np.abs(z - 1) > 0.05)[0]
    if len(outside) == 0:
        tr_5 = 0.0
    elif outside[-1] == len(z) - 1:
        tr_5 = None
    else:
        i = outside[-1]
        bound = 1.05 if z[i] > 1 else 0.95
        tr_5 = T[i] + (bound - z[i]) / (z[i + 1] - z[i]) * (T[i + 1] - T[i])

    above = np.where(z >= 0.9)[0]
    if len(above) == 0:
        tm = None
    elif above[0] == 0:
        tm = 0.0
    else:
        i = above[0]
        tm = T[i - 1] + (0.9 - z[i - 1]) / (z[i] - z[i - 1]) * (T[i] - T[i - 1])

    def clean(value):
        return None if value is None else round(float(value), 3)

    return {
        "overshoot": round(max(0.0, float(np.max(z)) - 1) * 100, 2),
        "tr_5": clean(tr_5),
        "tm": clean(tm),
    }


def step_result(sys, duration):
    T = time_grid(sys, duration)
    y = step(sys, T)
    stable = is_stable(sys)
    final_value = float(np.real(ct.dcgain(sys))) if stable else None
    return {
        "time": T.tolist(),
        "amplitude": y.tolist(),
        "stable": stable,
        "metrics": calculate_metrics(T, y, final_value),
    }


# --- Routes ---
@app.get("/")
def read_root():
    return {"status": "AutoLab Ready"}


@app.post("/simulate/first-order")
def simulate_first_order(params: FirstOrderParams):
    return step_result(make_tf([params.K], [params.tau, 1]), params.duration)


@app.post("/simulate/second-order")
def simulate_second_order(params: SecondOrderParams):
    w2 = params.omega_n**2
    sys = make_tf([params.K * w2], [1, 2 * params.zeta * params.omega_n, w2])
    return step_result(sys, params.duration)


@app.post("/simulate/general")
def simulate_general(params: GeneralParams):
    return step_result(make_tf(params.num, params.den), params.duration)


@app.post("/simulate/pid")
def simulate_pid(params: PIDParams):
    # C = (Kd s² + Kp s + Ki) / s et G = K / (tau s + 1). Les deux transferts de
    # boucle fermée partagent le même dénominateur, sans simplification cachée.
    K, tau = params.process_K, params.process_tau
    if params.Ki != 0:
        num = [K * params.Kd, K * params.Kp, K * params.Ki]
        den = [tau + K * params.Kd, 1 + K * params.Kp, K * params.Ki]
        num_dist = [K, 0]
    else:
        num = [K * params.Kd, K * params.Kp]
        den = [tau + K * params.Kd, 1 + K * params.Kp]
        num_dist = [K]
    sys_ref = make_tf(num, den)
    T = time_grid(sys_ref, params.duration)
    y = step(sys_ref, T)
    after = T >= params.dist_time
    if params.dist_amp != 0 and np.any(after):
        # La réponse est évaluée exactement à t - dist_time.
        delayed = np.concatenate(([0.0], T[after] - params.dist_time))
        fine = np.linspace(0, params.duration, len(T))
        y_dist = step(make_tf(num_dist, den), fine)
        y[after] += params.dist_amp * np.interp(delayed[1:], fine, y_dist)
    return {"time": T.tolist(), "amplitude": y.tolist(), "stable": is_stable(sys_ref)}


@app.post("/simulate/frequency")
def simulate_frequency(params: FreqParams):
    if params.K == 0:
        raise HTTPException(422, "Le gain K doit être non nul pour tracer un diagramme en dB.")
    w2 = params.omega_n**2
    sys = make_tf([params.K * w2], [1, 2 * params.zeta * params.omega_n, w2])
    # La grille est centrée sur la pulsation propre pour ne pas manquer la résonance.
    omega = np.unique(
        np.concatenate(
            (np.logspace(-2, 3, 1000), params.omega_n * np.logspace(-2, 2, 1001))
        )
    )
    response = ct.frequency_response(sys, omega)
    H = np.asarray(response.complex).flatten()
    return {
        "omega": omega.tolist(),
        "magnitude": (20 * np.log10(np.abs(H))).tolist(),
        "phase": np.degrees(np.unwrap(np.angle(H))).tolist(),
        "real": H.real.tolist(),
        "imag": H.imag.tolist(),
    }

import math

import control as ct
import numpy as np

from ..validation import SimulationError

MIN_POINTS = 500
MAX_POINTS = 20000
POINTS_PER_PERIOD = 40


def is_stable(sys) -> bool:
    return bool(np.all(np.real(sys.poles()) < 0))


def time_grid(sys, duration: float):
    """Assez de points pour décrire chaque oscillation, quelle que soit la durée."""
    poles = sys.poles()
    wd = float(np.max(np.abs(np.imag(poles)))) if len(poles) else 0.0
    wanted = duration * wd / (2 * math.pi) * POINTS_PER_PERIOD
    return np.linspace(0, duration, int(min(MAX_POINTS, max(MIN_POINTS, wanted))))


def step_response(sys, T):
    _, y = ct.step_response(sys, T)
    y = np.asarray(y, dtype=float).flatten()
    if not np.all(np.isfinite(y)):
        raise SimulationError(
            "La réponse diverge au-delà des valeurs calculables. Réduisez la durée."
        )
    return y

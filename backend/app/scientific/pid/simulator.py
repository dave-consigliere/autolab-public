import numpy as np

from ...validation import build_transfer_function
from ..step_response import is_stable, step_response, time_grid


def compute_pid_response(
    process_K: float,
    process_tau: float,
    Kp: float,
    Ki: float,
    Kd: float,
    duration: float,
    dist_time: float,
    dist_amp: float,
):
    """Boucle à retour unitaire, C = Kp + Ki/s + Kd·s et G = K/(tau·s + 1).

    Les transferts consigne et perturbation partagent le même dénominateur,
    sans simplification cachée.
    """
    K, tau = process_K, process_tau
    if Ki != 0:
        num = [K * Kd, K * Kp, K * Ki]
        den = [tau + K * Kd, 1 + K * Kp, K * Ki]
        num_dist = [K, 0]
    else:
        num = [K * Kd, K * Kp]
        den = [tau + K * Kd, 1 + K * Kp]
        num_dist = [K]
    closed_loop = build_transfer_function(num, den)
    T = time_grid(closed_loop, duration)
    y = step_response(closed_loop, T)
    after = T >= dist_time
    if dist_amp != 0 and np.any(after):
        y_dist = step_response(build_transfer_function(num_dist, den), T)
        y[after] += dist_amp * np.interp(T[after] - dist_time, T, y_dist)
    return T, y, is_stable(closed_loop)

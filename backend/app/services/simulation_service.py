import control as ct
import numpy as np

from ..metrics import calculate_metrics
from ..scientific import (
    compute_frequency_response,
    compute_pid_response,
    first_order_system,
    is_stable,
    second_order_system,
    step_response,
    time_grid,
)
from ..validation import build_transfer_function


def _step_result(sys, duration: float):
    T = time_grid(sys, duration)
    y = step_response(sys, T)
    stable = is_stable(sys)
    final_value = float(np.real(ct.dcgain(sys))) if stable else None
    return {
        "time": T.tolist(),
        "amplitude": y.tolist(),
        "stable": stable,
        "metrics": calculate_metrics(T, y, final_value),
    }


def run_first_order_simulation(K: float, tau: float, duration: float):
    return _step_result(first_order_system(K, tau), duration)


def run_second_order_simulation(K: float, omega_n: float, zeta: float, duration: float):
    return _step_result(second_order_system(K, omega_n, zeta), duration)


def run_general_simulation(num, den, duration: float):
    return _step_result(build_transfer_function(num, den), duration)


def run_pid_simulation(
    process_K: float,
    process_tau: float,
    Kp: float,
    Ki: float,
    Kd: float,
    duration: float,
    dist_time: float,
    dist_amp: float,
):
    T, y, stable = compute_pid_response(
        process_K, process_tau, Kp, Ki, Kd, duration, dist_time, dist_amp
    )
    return {"time": T.tolist(), "amplitude": y.tolist(), "stable": stable}


def run_frequency_analysis(K: float, omega_n: float, zeta: float):
    omega, H = compute_frequency_response(K, omega_n, zeta)
    return {
        "omega": omega.tolist(),
        "magnitude": (20 * np.log10(np.abs(H))).tolist(),
        "phase": np.degrees(np.unwrap(np.angle(H))).tolist(),
        "real": H.real.tolist(),
        "imag": H.imag.tolist(),
    }

import numpy as np

from backend.app.metrics import calculate_metrics
from backend.app.scientific import (
    compute_first_order_step_response,
    compute_frequency_response,
    compute_general_step_response,
    compute_pid_response,
    compute_second_order_step_response,
)


def run_first_order_simulation(K: float, tau: float, duration: float):
    T, yout = compute_first_order_step_response(K, tau, duration)
    return {"time": np.array(T).flatten().tolist(), "amplitude": np.array(yout).flatten().tolist()}


def run_second_order_simulation(K: float, omega_n: float, zeta: float, duration: float):
    T, yout = compute_second_order_step_response(K, omega_n, zeta, duration)
    y_clean = np.array(yout).flatten()
    metrics = calculate_metrics(np.array(T).flatten(), y_clean, K)
    return {"time": T.tolist(), "amplitude": y_clean.tolist(), "metrics": metrics}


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
    T, y_total = compute_pid_response(
        process_K, process_tau, Kp, Ki, Kd, duration, dist_time, dist_amp
    )
    return {"time": T.tolist(), "amplitude": y_total.tolist()}


def run_general_simulation(num, den, duration: float):
    T, yout, final_val = compute_general_step_response(num, den, duration)
    y_clean = np.array(yout).flatten()
    metrics = calculate_metrics(np.array(T).flatten(), y_clean, float(final_val))
    return {"time": T.tolist(), "amplitude": y_clean.tolist(), "metrics": metrics}


def run_frequency_analysis(K: float, omega_n: float, zeta: float):
    mag, phase, omega = compute_frequency_response(K, omega_n, zeta)
    return {
        "omega": np.array(omega).flatten().tolist(),
        "magnitude": (20 * np.log10(np.array(mag).flatten())).tolist(),
        "phase": (np.degrees(np.array(phase).flatten())).tolist(),
        "real": (np.array(mag).flatten() * np.cos(np.array(phase).flatten())).tolist(),
        "imag": (np.array(mag).flatten() * np.sin(np.array(phase).flatten())).tolist(),
    }

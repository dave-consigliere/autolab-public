import control as ct
import numpy as np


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
    T = np.linspace(0, duration, 500)
    process = ct.tf([process_K], [process_tau, 1])
    controller = ct.tf([Kd, Kp, Ki], [1, 0])
    sys_ref = ct.feedback(controller * process)
    _, y_ref = ct.step_response(sys_ref, T)
    y_total = np.array(y_ref).flatten()
    if dist_amp != 0:
        sys_dist = process / (1 + controller * process)
        _, y_dist_step = ct.step_response(sys_dist, T)
        y_dist_step = np.array(y_dist_step).flatten()
        start_index = np.searchsorted(T, dist_time)
        y_disturbance = np.zeros_like(T)
        if len(T) - start_index > 0:
            y_disturbance[start_index:] = y_dist_step[: len(T) - start_index] * dist_amp
        y_total = y_total + y_disturbance
    return T, y_total

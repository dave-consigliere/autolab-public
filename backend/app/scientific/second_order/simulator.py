import numpy as np
import control as ct
from backend.app.validation import (
    validate_duration_assumption,
    validate_frequency_assumption,
    validate_positivity_assumption,
    validate_transfer_function_assumption,
)


def compute_second_order_step_response(K: float, omega_n: float, zeta: float, duration: float):
    K = validate_positivity_assumption("K", K)
    omega_n, zeta = validate_frequency_assumption(omega_n, zeta)
    duration = validate_duration_assumption(duration)
    w2 = omega_n ** 2
    sys = validate_transfer_function_assumption([K * w2], [1, 2 * zeta * omega_n, w2])
    T, yout = ct.step_response(sys, T=np.linspace(0, duration, 500))
    return T, yout

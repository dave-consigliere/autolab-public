import numpy as np
import control as ct
from backend.app.validation import (
    validate_duration_assumption,
    validate_positivity_assumption,
    validate_transfer_function_assumption,
)


def compute_first_order_step_response(K: float, tau: float, duration: float):
    K = validate_positivity_assumption("K", K)
    tau = validate_positivity_assumption("tau", tau)
    duration = validate_duration_assumption(duration)
    sys = validate_transfer_function_assumption([K], [tau, 1])
    T, yout = ct.step_response(sys, T=np.linspace(0, duration, 500))
    return T, yout

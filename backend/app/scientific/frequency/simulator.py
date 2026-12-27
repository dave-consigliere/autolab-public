import control as ct
from backend.app.validation import (
    validate_frequency_assumption,
    validate_frequency_grid_assumption,
    validate_positivity_assumption,
    validate_transfer_function_assumption,
)


def compute_frequency_response(K: float, omega_n: float, zeta: float):
    K = validate_positivity_assumption("K", K)
    omega_n, zeta = validate_frequency_assumption(omega_n, zeta)
    w2 = omega_n ** 2
    sys = validate_transfer_function_assumption([K * w2], [1, 2 * zeta * omega_n, w2])
    omega = validate_frequency_grid_assumption()
    mag, phase, omega = ct.freqresp(sys, omega)
    return mag, phase, omega

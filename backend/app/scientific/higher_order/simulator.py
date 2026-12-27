import numpy as np
import control as ct
from backend.app.validation import (
    validate_denominator_assumption,
    validate_duration_assumption,
    validate_final_value_assumption,
    validate_general_schema_assumption,
    validate_transfer_function_assumption,
)


def compute_general_step_response(num, den, duration: float):
    num, den, duration = validate_general_schema_assumption(num, den, duration)
    den = validate_denominator_assumption(den)
    duration = validate_duration_assumption(duration)
    # Creation directe via numerateur/denominateur (behavior unchanged).
    sys = validate_transfer_function_assumption(num, den)

    T, yout = ct.step_response(sys, T=np.linspace(0, duration, 500))

    # On essaie de deviner la valeur finale (DC Gain) pour les métriques
    final_val = ct.dcgain(sys)
    # Preserve existing fallback for integrator-like systems.
    final_val = validate_final_value_assumption(final_val, yout[-1])

    return T, yout, final_val

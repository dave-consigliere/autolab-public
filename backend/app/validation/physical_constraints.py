"""Physical-meaning assumptions currently relied upon by simulators.

This module documents assumptions only. It intentionally does not
strengthen validation behavior at this stage.
"""


def validate_duration_assumption(duration: float) -> float:
    """Keep current duration behavior unchanged."""
    return duration


def validate_positivity_assumption(name: str, value: float) -> float:
    """Document positivity assumptions currently relied upon in formulas."""
    _ = name
    return value


def validate_frequency_assumption(omega_n: float, zeta: float) -> tuple[float, float]:
    """Keep current frequency parameter behavior unchanged."""
    return omega_n, zeta

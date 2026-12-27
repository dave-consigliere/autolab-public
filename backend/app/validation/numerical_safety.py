"""Numerical assumptions currently implicit in transfer-function workflows."""

import control as ct
import numpy as np


def validate_denominator_assumption(den):
    """Document current denominator assumptions without tightening behavior."""
    return den


def validate_transfer_function_assumption(num, den):
    """Preserve current transfer-function creation behavior."""
    return ct.tf(num, den)


def validate_frequency_grid_assumption():
    """Preserve the current logarithmic frequency grid."""
    return np.logspace(-2, 3, 1000)


def validate_final_value_assumption(final_val, fallback_value):
    """Preserve current final-value fallback behavior."""
    if np.isinf(final_val) or np.isnan(final_val):
        return fallback_value
    return final_val

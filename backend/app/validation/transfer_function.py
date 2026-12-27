import control as ct
import numpy as np

from .errors import SimulationError


def build_transfer_function(num, den):
    """Construit G(s) et refuse les fonctions que l'on ne peut pas simuler."""
    num = np.trim_zeros(np.asarray(num, dtype=float), "f")
    den = np.trim_zeros(np.asarray(den, dtype=float), "f")
    if len(den) == 0:
        raise SimulationError("Le dénominateur ne peut pas être nul.")
    if len(num) == 0:
        num = np.zeros(1)
    if len(num) > len(den):
        raise SimulationError(
            "Système impropre : le degré du numérateur dépasse celui du dénominateur."
        )
    return ct.tf(num, den)

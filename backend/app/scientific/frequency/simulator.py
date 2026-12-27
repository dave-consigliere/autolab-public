import control as ct
import numpy as np

from ...validation import SimulationError
from ..second_order import second_order_system


def compute_frequency_response(K: float, omega_n: float, zeta: float):
    if K == 0:
        raise SimulationError("Le gain K doit être non nul pour tracer un diagramme en dB.")
    # La grille est complétée autour de la pulsation propre pour ne pas manquer la résonance.
    omega = np.unique(
        np.concatenate((np.logspace(-2, 3, 1000), omega_n * np.logspace(-2, 2, 1001)))
    )
    response = ct.frequency_response(second_order_system(K, omega_n, zeta), omega)
    return omega, np.asarray(response.complex).flatten()

import numpy as np


def calculate_metrics(T, y, final_value):
    """Dépassement (%), temps de réponse à 5 % et temps de montée 0-90 %.

    Une valeur None signifie que la grandeur n'est pas définie ou pas atteinte
    pendant la durée simulée.
    """
    if final_value is None or abs(final_value) < 1e-12:
        return {"overshoot": None, "tr_5": None, "tm": None}
    z = np.asarray(y, dtype=float) / final_value

    outside = np.where(np.abs(z - 1) > 0.05)[0]
    if len(outside) == 0:
        tr_5 = 0.0
    elif outside[-1] == len(z) - 1:
        tr_5 = None
    else:
        i = outside[-1]
        bound = 1.05 if z[i] > 1 else 0.95
        tr_5 = T[i] + (bound - z[i]) / (z[i + 1] - z[i]) * (T[i + 1] - T[i])

    above = np.where(z >= 0.9)[0]
    if len(above) == 0:
        tm = None
    elif above[0] == 0:
        tm = 0.0
    else:
        i = above[0]
        tm = T[i - 1] + (0.9 - z[i - 1]) / (z[i] - z[i - 1]) * (T[i] - T[i - 1])

    def clean(value):
        return None if value is None else round(float(value), 3)

    return {
        "overshoot": round(max(0.0, float(np.max(z)) - 1) * 100, 2),
        "tr_5": clean(tr_5),
        "tm": clean(tm),
    }

import numpy as np


def calculate_metrics(T, y, final_value):
    y = np.array(y).flatten()
    T = np.array(T).flatten()
    peak_value = np.max(y)
    overshoot = 0.0
    # Si final_value est 0 (ex: système dérivateur), l'overshoot n'a pas de sens classique
    if final_value != 0 and peak_value > final_value:
        overshoot = (peak_value - final_value) / final_value * 100

    margin = 0.05 * (final_value if final_value != 0 else 1.0)
    unsettled_indices = np.where(np.abs(y - final_value) > margin)[0]

    tr_5 = 0.0
    if len(unsettled_indices) == 0:
        tr_5 = 0.0
    elif unsettled_indices[-1] == len(y) - 1:
        tr_5 = float(T[-1])
    else:
        tr_5 = float(T[unsettled_indices[-1]])

    tm = 0.0
    # Calcul Tm basique
    if final_value != 0:
        idx_90 = np.where(y >= 0.9 * final_value)[0]
        if len(idx_90) > 0:
            tm = float(T[idx_90[0]])

    return {
        "overshoot": round(float(overshoot), 2),
        "tr_5": round(float(tr_5), 2),
        "tm": round(float(tm), 2),
    }

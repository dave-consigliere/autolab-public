from ...validation import build_transfer_function


def second_order_system(K: float, omega_n: float, zeta: float):
    w2 = omega_n**2
    return build_transfer_function([K * w2], [1, 2 * zeta * omega_n, w2])

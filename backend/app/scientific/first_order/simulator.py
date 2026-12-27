from ...validation import build_transfer_function


def first_order_system(K: float, tau: float):
    return build_transfer_function([K], [tau, 1])

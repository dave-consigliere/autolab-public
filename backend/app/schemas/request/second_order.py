from ..common.base import RequestBaseModel


class SecondOrderParams(RequestBaseModel):
    K: float
    omega_n: float
    zeta: float
    duration: float = 10.0

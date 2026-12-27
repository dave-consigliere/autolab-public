from ..common.base import RequestBaseModel


class FreqParams(RequestBaseModel):
    K: float
    omega_n: float
    zeta: float

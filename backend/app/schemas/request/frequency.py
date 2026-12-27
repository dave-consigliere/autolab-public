from ..common.base import RequestBaseModel
from ..common.fields import Positive


class FreqParams(RequestBaseModel):
    K: float
    omega_n: Positive
    zeta: float

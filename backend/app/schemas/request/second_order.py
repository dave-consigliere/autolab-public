from ..common.base import RequestBaseModel
from ..common.fields import Duration, Positive


class SecondOrderParams(RequestBaseModel):
    K: float
    omega_n: Positive
    zeta: float
    duration: Duration = 10.0

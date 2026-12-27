from ..common.base import RequestBaseModel
from ..common.fields import Coefficients, Duration


class GeneralParams(RequestBaseModel):
    num: Coefficients
    den: Coefficients
    duration: Duration = 10.0

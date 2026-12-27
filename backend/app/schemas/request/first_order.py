from ..common.base import RequestBaseModel
from ..common.fields import Duration, Positive


class FirstOrderParams(RequestBaseModel):
    K: float
    tau: Positive
    duration: Duration = 10.0

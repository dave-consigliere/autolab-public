from ..common.base import RequestBaseModel


class FirstOrderParams(RequestBaseModel):
    K: float
    tau: float
    duration: float = 10.0

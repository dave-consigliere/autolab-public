from ..common.base import RequestBaseModel


class PIDParams(RequestBaseModel):
    process_K: float
    process_tau: float
    Kp: float
    Ki: float
    Kd: float
    duration: float = 10.0
    dist_time: float = 5.0
    dist_amp: float = 0.0

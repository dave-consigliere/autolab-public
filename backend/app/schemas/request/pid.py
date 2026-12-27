from pydantic import Field

from ..common.base import RequestBaseModel
from ..common.fields import Duration, Positive


class PIDParams(RequestBaseModel):
    process_K: float
    process_tau: Positive
    Kp: float
    Ki: float
    Kd: float
    duration: Duration = 10.0
    dist_time: float = Field(default=5.0, ge=0)
    dist_amp: float = 0.0

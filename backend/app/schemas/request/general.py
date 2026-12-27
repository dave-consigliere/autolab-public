from typing import List

from ..common.base import RequestBaseModel


class GeneralParams(RequestBaseModel):
    num: List[float]
    den: List[float]
    duration: float = 10.0

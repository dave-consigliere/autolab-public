from typing import Annotated

from pydantic import Field

MAX_ORDER = 20

Positive = Annotated[float, Field(gt=0)]
Duration = Annotated[float, Field(gt=0, le=10000)]
# Coefficients par puissances décroissantes : [1, 3, 2] pour s² + 3s + 2.
Coefficients = Annotated[list[float], Field(min_length=1, max_length=MAX_ORDER + 1)]

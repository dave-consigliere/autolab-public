from pydantic import BaseModel, ConfigDict


class RequestBaseModel(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)

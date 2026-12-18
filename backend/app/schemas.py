from datetime import date, time
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SimulatedEvent(StrictModel):
    source_event_id: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9_-]+$")
    external_identity_ref: str | None = Field(default=None, min_length=1, max_length=120)
    device_id: Literal["DEMO-ENTRADA-01", "DEMO-ENTRADA-02"] = "DEMO-ENTRADA-01"
    occurred_at: AwareDatetime


class SessionInput(StrictModel):
    school_date: date
    opens_at: time
    on_time_until: time
    closes_at: time

    @model_validator(mode="after")
    def valid_window(self):
        values = (self.opens_at, self.on_time_until, self.closes_at)
        if any(t.tzinfo is not None for t in values):
            raise ValueError("Los horarios son locales de America/Lima, sin offset")
        if not self.opens_at <= self.on_time_until <= self.closes_at:
            raise ValueError("El inicio debe preceder al límite puntual y al cierre")
        return self




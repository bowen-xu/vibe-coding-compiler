from dataclasses import dataclass


@dataclass(frozen=True)
class ChartPoint:
    label: str
    value: float

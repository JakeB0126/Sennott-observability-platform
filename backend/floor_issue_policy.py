"""Pure floor policy for later live and replay consumers. No database writes or alerts."""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from enum import Enum
from math import isfinite
import json
from pathlib import Path
import re
from zoneinfo import ZoneInfo


PITTSBURGH = ZoneInfo("America/New_York")
QUARTER = timedelta(minutes=15)
HOUR = timedelta(hours=1)


class Rule(Enum):
    BOUNDS = "Temperature outside bounds"
    DEVIATION = "Temperature deviation"
    OFFLINE = "Sensor offline"
    ABSENT = "Not reporting"

    @property
    def severity(self):
        return "High" if self is Rule.BOUNDS else "Review"


class Finding(Enum):
    OPEN = "open"
    CLEAR = "clear"
    UNKNOWN = "insufficient evidence"


def utc(t):
    if t.utcoffset() is None:
        raise ValueError("An offset-aware timestamp is required")
    return t.astimezone(timezone.utc)


def valid_f(value):
    return type(value) in (int, float) and isfinite(value) and -40 <= value <= 185


@dataclass(frozen=True)
class Season:
    start: date
    end: date  # exclusive Pittsburgh local date
    low_f: float
    high_f: float


@dataclass(frozen=True)
class Bounds:
    seasons: tuple[Season, ...] = ()
    demo_only: bool = True
    facilities_reference: str = ""  # approval of both the limits and their effective dates

    def __post_init__(self):
        if not self.demo_only and not self.facilities_reference.strip():
            raise ValueError("Facilities approval for the dates and limits is required")
        previous_end = None
        for season in self.seasons:
            if (season.end <= season.start or (previous_end and season.start < previous_end)
                    or not valid_f(season.low_f) or not valid_f(season.high_f)
                    or season.low_f >= season.high_f):
                raise ValueError("Invalid or overlapping seasonal bounds")
            previous_end = season.end

    @classmethod
    def from_file(cls, path):
        """Read explicit local dates and bounds. Only a reviewed policy can be used live."""
        config = json.loads(Path(path).read_text())
        scope = config["scope"]
        if scope not in ("demo", "facilities_approved"):
            raise ValueError("Expected demo or facilities_approved scope")
        seasons = tuple(Season(date.fromisoformat(s["start"]), date.fromisoformat(s["end"]),
                               s["low_f"], s["high_f"]) for s in config["seasons"])
        return cls(seasons, scope == "demo", config.get("facilities_reference", ""))

    def at(self, reading_time, mode):
        if mode not in ("live", "replay"):
            raise ValueError("Expected live or replay mode")
        if self.demo_only and mode == "live":
            return None
        day = utc(reading_time).astimezone(PITTSBURGH).date()
        return next((s for s in self.seasons if s.start <= day < s.end), None)


@dataclass(frozen=True)
class Reading:
    bucket: datetime
    available_at: datetime
    temperature: float | None


@dataclass(frozen=True)
class Poll:
    at: datetime
    online: bool | None


def mapped(room):
    return bool(room and re.fullmatch(r"6[0-9]{3}", room))


def quarter_findings(room, at, *, expected, reading=None, poll=None, bounds=Bounds(), mode):
    """Evaluate one registry sensor. Callers supply only evidence for that same sensor."""
    out = {r: Finding.UNKNOWN for r in (Rule.BOUNDS, Rule.OFFLINE, Rule.ABSENT)}
    if not mapped(room):
        return out
    now = utc(at)
    previous = now.replace(minute=now.minute//15*15, second=0, microsecond=0) - QUARTER
    online = None
    if poll and previous <= utc(poll.at) <= now and type(poll.online) is bool:
        online = poll.online
        out[Rule.OFFLINE] = Finding.CLEAR if online else Finding.OPEN
    fresh = False
    if reading:
        bucket = utc(reading.bucket)
        available = utc(reading.available_at)
        aligned = bucket.minute % 15 == 0 and bucket.second == 0 and bucket.microsecond == 0
        fresh = aligned and previous <= bucket <= available <= now and valid_f(reading.temperature)
        if fresh:
            band = bounds.at(bucket, mode)
            if band:
                out[Rule.BOUNDS] = (Finding.CLEAR if band.low_f <= reading.temperature <= band.high_f
                                    else Finding.OPEN)
    if expected:
        out[Rule.ABSENT] = Finding.CLEAR if fresh or online is False else Finding.OPEN
    return out


# Fixed, evaluated target identities. A research candidate or a peer is not a supported target.
WINTER = (12, 1, 2)
TARGETS = {
    "6105": ("H5100_4520-Emma_Off", "phase2-6105-peerT-q4-v1", WINTER + (6, 7, 8)),
    "6107": ("H5100_486E-Rosta_Off", "phase2-6107-peerT-q4-v1", WINTER),
}


@dataclass(frozen=True)
class HourMean:
    sensor: str
    end: datetime
    temperature: float | None
    valid_quarters: int  # distinct aligned valid quarters from the existing hourly aggregation
    available_at: datetime


@dataclass(frozen=True)
class Estimate:
    room: str
    version: str
    end: datetime
    temperature: float | None
    available_at: datetime


def deviation(room, at, measured, estimate):
    """Test one specified completed hour, never nearest-neighbor or another sensor's truth."""
    target = TARGETS.get(room)
    if not target or not measured or not estimate:
        return Finding.UNKNOWN
    sensor, version, months = target
    end = utc(measured.end)
    now = utc(at)
    if (measured.sensor != sensor or estimate.room != room or estimate.version != version
            or utc(estimate.end) != end or end.minute or end.second or end.microsecond
            or (end-HOUR).astimezone(PITTSBURGH).month not in months
            or not end <= utc(measured.available_at) <= now or not end <= utc(estimate.available_at) <= now
            or measured.valid_quarters != 4 or not valid_f(measured.temperature)
            or type(estimate.temperature) not in (int,float) or not isfinite(estimate.temperature)):
        return Finding.UNKNOWN
    return Finding.OPEN if abs(measured.temperature-estimate.temperature) > 1 else Finding.CLEAR


@dataclass(frozen=True)
class IssueState:
    """Latest evaluation for a single (room, sensor, rule, policy version, run) key."""
    at: datetime
    finding: Finding
    opened_at: datetime | None = None


def advance(rule, previous, evidence_time, finding):
    """Apply once per evidence slot. A qualification gap ends continuity without proving recovery."""
    at = utc(evidence_time)
    if previous and at <= previous.at:
        return previous
    opened = None
    if finding is Finding.OPEN:
        cadence = HOUR if rule is Rule.DEVIATION else QUARTER
        continuous = previous and previous.finding is Finding.OPEN and at-previous.at <= cadence
        opened = previous.opened_at if continuous else at
    return IssueState(at, finding, opened)


def priority_key(rule, latest_evidence, room, sensor):
    """Equal severity shares a rank. More recent evidence sorts first within that rank."""
    return (0 if rule is Rule.BOUNDS else 1, -utc(latest_evidence).timestamp(), room, sensor, rule.value)

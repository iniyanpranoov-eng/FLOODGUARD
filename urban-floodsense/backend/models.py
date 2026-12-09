"""Pydantic schemas for request validation and API responses."""

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


SensorType = Literal["HC-SR04", "JSN-SR04T", "ULTRASONIC_GENERIC", "DIRECT_DEPTH"]
LocationMode = Literal["GPS", "FIXED"]
DataSource = Literal["REAL", "SIMULATED"]
RiskLevel = Literal["SAFE", "WARNING", "DANGER", "UNKNOWN"]


class DeviceCreate(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64, examples=["ESP32-BUS-004"])
    vehicle_id: str = Field(..., min_length=2, max_length=32, examples=["BUS-004"])
    vehicle_type: str = Field(..., min_length=2, max_length=48, examples=["City Bus"])
    sensor_type: SensorType = "HC-SR04"
    mounting_height: float = Field(65.0, gt=5.0, le=400.0)
    safe_threshold: float = Field(5.0, ge=0.0, le=200.0)
    warning_threshold: float = Field(15.0, gt=0.0, le=250.0)
    danger_threshold: float = Field(30.0, gt=0.0, le=350.0)
    location_mode: LocationMode = "FIXED"
    configured_latitude: float = Field(12.9784, ge=-90.0, le=90.0)
    configured_longitude: float = Field(80.2186, ge=-180.0, le=180.0)
    road_name: str = Field("Ram Nagar Main Road", min_length=2, max_length=120)
    locality: str = Field("Ram Nagar, Velachery", min_length=2, max_length=120)
    route_number: str = Field("Route 5B", min_length=1, max_length=48)

    @field_validator("device_id", "vehicle_id")
    @classmethod
    def strip_upper(cls, v: str) -> str:
        return v.strip().upper()

    @field_validator("danger_threshold")
    @classmethod
    def check_thresholds(cls, v: float, info) -> float:
        warn = info.data.get("warning_threshold", 15.0)
        safe = info.data.get("safe_threshold", 5.0)
        if warn <= safe:
            raise ValueError("warning_threshold must be greater than safe_threshold")
        if v <= warn:
            raise ValueError("danger_threshold must be greater than warning_threshold")
        return v


class DeviceCalibrationUpdate(BaseModel):
    mounting_height: Optional[float] = Field(None, gt=5.0, le=400.0)
    safe_threshold: Optional[float] = Field(None, ge=0.0, le=200.0)
    warning_threshold: Optional[float] = Field(None, gt=0.0, le=250.0)
    danger_threshold: Optional[float] = Field(None, gt=0.0, le=350.0)
    location_mode: Optional[LocationMode] = None
    configured_latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    configured_longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    road_name: Optional[str] = Field(None, min_length=2, max_length=120)
    locality: Optional[str] = Field(None, min_length=2, max_length=120)
    route_number: Optional[str] = Field(None, min_length=1, max_length=48)


class ReadingIngest(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    device_token: Optional[str] = Field(None, description="Can also be passed via X-Device-Token header")
    raw_distance: Optional[float] = Field(None, description="Measured distance from sensor to water surface (cm)")
    water_depth: Optional[float] = Field(None, description="Direct water depth (cm) for non-ultrasonic sensors")
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    road_name: Optional[str] = None
    locality: Optional[str] = None
    timestamp: Optional[str] = None
    sensor_uptime_ms: Optional[int] = None
    tx_started_ms: Optional[int] = None
    last_tx_latency_ms: Optional[float] = None
    esp32_tx_latency_ms: Optional[float] = None

    @field_validator("device_id")
    @classmethod
    def normalize_device_id(cls, v: str) -> str:
        return v.strip().upper()


class DeviceAuthRequest(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    device_token: Optional[str] = Field(None, description="Can also be passed via X-Device-Token header")

    @field_validator("device_id")
    @classmethod
    def normalize_auth_device_id(cls, v: str) -> str:
        return v.strip().upper()


class SettingsUpdate(BaseModel):
    online_window_seconds: Optional[int] = Field(None, ge=10, le=3600)
    stale_window_seconds: Optional[int] = Field(None, ge=30, le=7200)
    location_match_radius_meters: Optional[int] = Field(None, ge=20, le=2000)
    simulation_interval_seconds: Optional[int] = Field(None, ge=2, le=120)
    max_valid_distance_cm: Optional[float] = Field(None, ge=50.0, le=1000.0)
    min_valid_distance_cm: Optional[float] = Field(None, ge=0.0, le=50.0)
    flood_confirm_readings: Optional[int] = Field(None, ge=1, le=20)
    flood_resolve_readings: Optional[int] = Field(None, ge=1, le=20)

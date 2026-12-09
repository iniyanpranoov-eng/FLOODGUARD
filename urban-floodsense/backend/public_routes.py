"""Public-facing API routes for the Urban FloodSense user website."""

import base64
import json
import os
import re
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from database import db_session
from services import (
    compute_device_status_and_freshness,
    compute_trend,
    get_settings_dict,
    haversine_meters,
    utc_now_iso,
)

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
DATA_URL_RE = re.compile(r"^data:image/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$", re.IGNORECASE)
MAX_PHOTO_BYTES = 3 * 1024 * 1024  # 3 MB


class PublicReportCreate(BaseModel):
    road_name: str = Field(..., min_length=2, max_length=150)
    locality: str = Field("Velachery, Chennai", min_length=2, max_length=150)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    description: str = Field(..., min_length=5, max_length=1000)
    reported_water_depth: Optional[float] = Field(None, ge=0.0, le=500.0)
    photo_data_url: Optional[str] = None


def create_public_router(ws_manager: Any) -> APIRouter:
    """Create APIRouter for public commuter endpoints."""
    router = APIRouter(prefix="/api/public", tags=["public"])

    @router.get("/summary")
    def get_public_summary() -> Dict[str, Any]:
        with db_session() as conn:
            settings = get_settings_dict(conn)
            online_win = settings.get("online_window_seconds", 90.0)
            stale_win = settings.get("stale_window_seconds", 180.0)

            locs = conn.execute("SELECT * FROM locations").fetchall()
            warning_roads = 0
            critical_roads = 0
            unknown_roads = 0
            no_recent_flood_roads = 0
            latest_ts: Optional[str] = None

            for loc in locs:
                ts = loc["latest_report_time"]
                if ts and (latest_ts is None or ts > latest_ts):
                    latest_ts = ts
                _, freshness, _ = compute_device_status_and_freshness(ts, online_win, stale_win)
                eff = "UNKNOWN" if freshness == "UNAVAILABLE" else loc["latest_risk_level"]
                if eff == "DANGER":
                    critical_roads += 1
                elif eff == "WARNING":
                    warning_roads += 1
                elif eff == "SAFE":
                    no_recent_flood_roads += 1
                else:
                    unknown_roads += 1

            active_incidents = conn.execute(
                "SELECT COUNT(*) FROM flood_reports WHERE status IN ('Active', 'Monitoring')"
            ).fetchone()[0]
            critical_incidents = conn.execute(
                "SELECT COUNT(*) FROM flood_reports WHERE status != 'Resolved' AND risk_level = 'DANGER'"
            ).fetchone()[0]
            warning_incidents = conn.execute(
                "SELECT COUNT(*) FROM flood_reports WHERE status != 'Resolved' AND risk_level = 'WARNING'"
            ).fetchone()[0]
            resolved_incidents = conn.execute(
                "SELECT COUNT(*) FROM flood_reports WHERE status = 'Resolved'"
            ).fetchone()[0]
            public_unverified_count = conn.execute(
                "SELECT COUNT(*) FROM public_reports"
            ).fetchone()[0]

            latest_rep = conn.execute(
                "SELECT MAX(last_updated_at) FROM flood_reports"
            ).fetchone()[0]
            if latest_rep and (latest_ts is None or latest_rep > latest_ts):
                latest_ts = latest_rep

            return {
                "active_flood_reports": active_incidents,
                "roads_under_warning": max(warning_roads, warning_incidents),
                "critical_flood_locations": max(critical_roads, critical_incidents),
                "resolved_reports": resolved_incidents,
                "monitored_roads": len(locs),
                "no_recent_flood_roads": no_recent_flood_roads,
                "unknown_roads": unknown_roads,
                "public_unverified_reports": public_unverified_count,
                "last_updated_at": latest_ts,
                "server_time": utc_now_iso(),
            }

    def _enrich_road(conn, loc_row, devices_by_id: Dict[str, Any], reports: List[Any], online_win: float, stale_win: float, match_radius: float) -> Dict[str, Any]:
        item = dict(loc_row)
        _, freshness, age_sec = compute_device_status_and_freshness(
            item["latest_report_time"], online_win, stale_win
        )
        item["freshness"] = freshness
        item["age_seconds"] = age_sec
        item["effective_risk_level"] = (
            "UNKNOWN" if freshness == "UNAVAILABLE" else item["latest_risk_level"]
        )

        dev = devices_by_id.get(item.get("reporting_device_id"))
        item["route_number"] = dev["route_number"] if dev else "Unassigned"
        item["vehicle_type"] = dev["vehicle_type"] if dev else "Monitoring Vehicle"

        # Match best flood_report (prefer active/monitoring over resolved)
        matched_report = None
        for rep in reports:
            same_road = (
                rep["road_name"].lower() == item["road_name"].lower()
                and rep["locality"].lower() == item["locality"].lower()
            )
            dist = haversine_meters(
                item["latitude"], item["longitude"], rep["latitude"], rep["longitude"]
            )
            if same_road or dist <= match_radius:
                matched_report = rep
                break

        if matched_report:
            try:
                vehicles = json.loads(matched_report["reporting_vehicles"] or "[]")
            except json.JSONDecodeError:
                vehicles = []
            item["active_report"] = {
                "id": matched_report["id"],
                "status": matched_report["status"],
                "risk_level": matched_report["risk_level"],
                "peak_water_depth": matched_report["peak_water_depth"],
                "latest_water_depth": matched_report["latest_water_depth"],
                "primary_vehicle_id": matched_report["primary_vehicle_id"],
                "primary_route_number": matched_report["primary_route_number"],
                "reporting_vehicles": vehicles,
                "vehicle_count": max(1, len(vehicles)),
                "reading_count": matched_report["reading_count"],
                "detected_at": matched_report["detected_at"],
                "last_updated_at": matched_report["last_updated_at"],
                "resolved_at": matched_report["resolved_at"],
                "data_source": matched_report["data_source"],
            }
            item["vehicle_count"] = max(1, len(vehicles))
        else:
            item["active_report"] = None
            item["vehicle_count"] = 1 if item.get("reporting_vehicle_id") else 0

        return item

    @router.get("/roads")
    def get_public_roads(
        risk: Optional[str] = Query(None, description="SAFE|WARNING|DANGER|UNKNOWN"),
        q: Optional[str] = Query(None),
    ) -> List[Dict[str, Any]]:
        with db_session() as conn:
            settings = get_settings_dict(conn)
            online_win = settings.get("online_window_seconds", 90.0)
            stale_win = settings.get("stale_window_seconds", 180.0)
            match_radius = settings.get("location_match_radius_meters", 120.0)

            locs = conn.execute(
                "SELECT * FROM locations ORDER BY latest_report_time DESC"
            ).fetchall()
            devices = conn.execute("SELECT * FROM devices").fetchall()
            devices_by_id = {d["device_id"]: dict(d) for d in devices}
            reports = conn.execute(
                """
                SELECT * FROM flood_reports
                ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'Monitoring' THEN 1 ELSE 2 END,
                         last_updated_at DESC
                """
            ).fetchall()

            result = [
                _enrich_road(conn, loc, devices_by_id, reports, online_win, stale_win, match_radius)
                for loc in locs
            ]

        if risk:
            target = risk.upper()
            result = [r for r in result if r["effective_risk_level"] == target]
        if q:
            needle = q.lower()
            result = [
                r
                for r in result
                if needle in r["road_name"].lower() or needle in r["locality"].lower()
            ]
        return result

    @router.get("/roads/{road_id}")
    def get_public_road_detail(road_id: int) -> Dict[str, Any]:
        with db_session() as conn:
            settings = get_settings_dict(conn)
            online_win = settings.get("online_window_seconds", 90.0)
            stale_win = settings.get("stale_window_seconds", 180.0)
            match_radius = settings.get("location_match_radius_meters", 120.0)

            loc = conn.execute("SELECT * FROM locations WHERE id = ?", (road_id,)).fetchone()
            if not loc:
                raise HTTPException(status_code=404, detail=f"Road #{road_id} not found.")

            devices = conn.execute("SELECT * FROM devices").fetchall()
            devices_by_id = {d["device_id"]: dict(d) for d in devices}
            reports = conn.execute(
                """
                SELECT * FROM flood_reports
                ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'Monitoring' THEN 1 ELSE 2 END,
                         last_updated_at DESC
                """
            ).fetchall()

            enriched = _enrich_road(conn, loc, devices_by_id, reports, online_win, stale_win, match_radius)

            # Gather recent readings for this road (by primary reporting device or active report)
            reading_rows = []
            if enriched["active_report"]:
                reading_rows = conn.execute(
                    """
                    SELECT r.*, d.vehicle_id, d.route_number, d.vehicle_type, d.sensor_type
                    FROM readings r
                    JOIN devices d ON d.device_id = r.device_id
                    WHERE r.report_id = ? AND r.transmission_status = 'SUCCESS'
                    ORDER BY r.timestamp DESC
                    LIMIT 40
                    """,
                    (enriched["active_report"]["id"],),
                ).fetchall()

            if not reading_rows and enriched.get("reporting_device_id"):
                reading_rows = conn.execute(
                    """
                    SELECT r.*, d.vehicle_id, d.route_number, d.vehicle_type, d.sensor_type
                    FROM readings r
                    JOIN devices d ON d.device_id = r.device_id
                    WHERE r.device_id = ? AND r.transmission_status = 'SUCCESS'
                    ORDER BY r.timestamp DESC
                    LIMIT 40
                    """,
                    (enriched["reporting_device_id"],),
                ).fetchall()

            readings = [dict(r) for r in reading_rows]
            enriched["recent_readings"] = readings
            enriched["trend"] = compute_trend(readings)

            # Build reporting vehicles details
            vehicle_ids = set()
            if enriched["active_report"] and enriched["active_report"].get("reporting_vehicles"):
                for v in enriched["active_report"]["reporting_vehicles"]:
                    if isinstance(v, dict) and v.get("vehicle_id"):
                        vehicle_ids.add(v["vehicle_id"])
                    elif isinstance(v, str):
                        vehicle_ids.add(v)
            if enriched.get("reporting_vehicle_id"):
                vehicle_ids.add(enriched["reporting_vehicle_id"])

            vehicle_details = []
            for d in devices:
                if d["vehicle_id"] in vehicle_ids:
                    vehicle_details.append(
                        {
                            "device_id": d["device_id"],
                            "vehicle_id": d["vehicle_id"],
                            "vehicle_type": d["vehicle_type"],
                            "route_number": d["route_number"],
                            "data_source": d["data_source"],
                        }
                    )
            enriched["reporting_vehicles_details"] = vehicle_details

            stale_notice = None
            if enriched["freshness"] == "UNAVAILABLE":
                stale_notice = (
                    "Sensor data for this road is outdated or unavailable. "
                    "Do not assume the road is safe — exercise caution or check alternative routes."
                )
            elif enriched["freshness"] == "STALE":
                stale_notice = (
                    "The latest sensor reading is aging (stale). Conditions may have changed since the last report."
                )
            elif len(readings) < 2:
                stale_notice = (
                    "Limited historical readings available for this road."
                )
            enriched["data_notice"] = stale_notice
            return enriched

    @router.get("/reports")
    def list_public_unverified_reports(limit: int = Query(50, ge=1, le=200)) -> List[Dict[str, Any]]:
        with db_session() as conn:
            rows = conn.execute(
                "SELECT * FROM public_reports ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    @router.post("/reports", status_code=status.HTTP_201_CREATED)
    async def submit_public_report(payload: PublicReportCreate) -> Dict[str, Any]:
        photo_path: Optional[str] = None
        if payload.photo_data_url:
            match = DATA_URL_RE.match(payload.photo_data_url.strip())
            if not match:
                raise HTTPException(
                    status_code=422,
                    detail="Invalid photo format. Supported formats: PNG, JPEG, WEBP.",
                )
            ext = match.group(1).lower()
            if ext == "jpeg":
                ext = "jpg"
            try:
                raw_bytes = base64.b64decode(match.group(2), validate=True)
            except Exception:
                raise HTTPException(status_code=422, detail="Invalid base64 image data.")
            if len(raw_bytes) > MAX_PHOTO_BYTES:
                raise HTTPException(
                    status_code=422,
                    detail="Photo exceeds maximum allowed size of 3 MB.",
                )
            os.makedirs(UPLOAD_DIR, exist_ok=True)
            filename = f"pub_{uuid.uuid4().hex[:12]}.{ext}"
            full_path = os.path.join(UPLOAD_DIR, filename)
            with open(full_path, "wb") as fh:
                fh.write(raw_bytes)
            photo_path = f"/api/public/uploads/{filename}"

        created_at = utc_now_iso()
        verification_status = "Public Report - Unverified"

        with db_session() as conn:
            cur = conn.execute(
                """
                INSERT INTO public_reports (
                    road_name, locality, latitude, longitude,
                    description, reported_water_depth, photo_path,
                    verification_status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.road_name.strip(),
                    payload.locality.strip(),
                    payload.latitude,
                    payload.longitude,
                    payload.description.strip(),
                    payload.reported_water_depth,
                    photo_path,
                    verification_status,
                    created_at,
                ),
            )
            row = conn.execute(
                "SELECT * FROM public_reports WHERE id = ?", (cur.lastrowid,)
            ).fetchone()
            item = dict(row)

        await ws_manager.broadcast(
            {
                "type": "public_report_created",
                "report_id": item["id"],
                "road_name": item["road_name"],
                "timestamp": created_at,
            }
        )
        return item

    @router.get("/uploads/{filename}")
    def get_uploaded_photo(filename: str):
        safe_name = os.path.basename(filename)
        full_path = os.path.join(UPLOAD_DIR, safe_name)
        if not os.path.isfile(full_path):
            raise HTTPException(status_code=404, detail="Photo not found.")
        return FileResponse(full_path)

    return router

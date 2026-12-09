"""Core business logic: sensor processing, risk classification, location matching, and auth."""

import hashlib
import json
import math
import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Tuple


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    return utc_now().isoformat()


def parse_iso(ts: Optional[str]) -> Optional[datetime]:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def generate_device_token() -> str:
    return f"ufs_{secrets.token_urlsafe(24)}"


def get_settings_dict(conn: sqlite3.Connection) -> Dict[str, float]:
    rows = conn.execute("SELECT key, value FROM settings").fetchall()
    result: Dict[str, float] = {}
    for row in rows:
        try:
            result[row["key"]] = float(row["value"])
        except ValueError:
            pass
    return result


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def compute_device_connection_state(
    last_seen: Optional[str],
    online_window_seconds: float,
    stale_window_seconds: float,
) -> Tuple[str, str, str, Optional[float]]:
    """Return (status, connection_state, freshness, age_seconds).

    - status: ONLINE | OFFLINE (for legacy/UI badge compatibility)
    - connection_state: ONLINE | STALE | OFFLINE | NEVER_CONNECTED
    - freshness: FRESH | STALE | UNAVAILABLE
    """
    dt = parse_iso(last_seen)
    if dt is None:
        return "OFFLINE", "NEVER_CONNECTED", "UNAVAILABLE", None
    age = max(0.0, (utc_now() - dt).total_seconds())
    if age <= online_window_seconds:
        return "ONLINE", "ONLINE", "FRESH", round(age, 1)
    if age <= stale_window_seconds:
        return "OFFLINE", "STALE", "STALE", round(age, 1)
    return "OFFLINE", "OFFLINE", "UNAVAILABLE", round(age, 1)


def compute_device_status_and_freshness(
    last_seen: Optional[str],
    online_window_seconds: float,
    stale_window_seconds: float,
) -> Tuple[str, str, Optional[float]]:
    """Return (ONLINE|OFFLINE, FRESH|STALE|UNAVAILABLE, age_seconds)."""
    status, _, freshness, age = compute_device_connection_state(
        last_seen, online_window_seconds, stale_window_seconds
    )
    return status, freshness, age


def classify_water_depth(
    water_depth: Optional[float],
    warning_threshold: float,
    danger_threshold: float,
    freshness: str = "FRESH",
) -> str:
    """Classify flood risk. Returns UNKNOWN when reading is missing or outdated."""
    if water_depth is None or freshness == "UNAVAILABLE":
        return "UNKNOWN"
    if water_depth >= danger_threshold:
        return "DANGER"
    if water_depth >= warning_threshold:
        return "WARNING"
    return "SAFE"


def compute_trend(readings: list[Dict[str, Any]]) -> str:
    """Determine RISING, FALLING, STABLE, or UNKNOWN from recent valid readings (newest first)."""
    valid = [r["water_depth"] for r in readings if r.get("transmission_status") == "SUCCESS" and r.get("water_depth") is not None]
    if len(valid) < 2:
        return "STABLE" if len(valid) == 1 else "UNKNOWN"
    latest = valid[0]
    prev = valid[1]
    diff = latest - prev
    if diff >= 1.5:
        return "RISING"
    if diff <= -1.5:
        return "FALLING"
    return "STABLE"


def _is_valid_coords(lat: Optional[float], lon: Optional[float]) -> bool:
    """Return True if coordinates are present and not the (0.0, 0.0) no-fix sentinel."""
    if lat is None or lon is None:
        return False
    return not (abs(float(lat)) < 1e-6 and abs(float(lon)) < 1e-6)


def process_and_store_reading(
    conn: sqlite3.Connection,
    device: sqlite3.Row,
    raw_distance: Optional[float],
    direct_water_depth: Optional[float],
    latitude: Optional[float],
    longitude: Optional[float],
    road_name: Optional[str],
    locality: Optional[str],
    timestamp_str: Optional[str],
    data_source: str,
    settings: Dict[str, float],
    use_server_timestamp: bool = True,
    latency_meta: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Validate, calculate water depth, classify risk, store reading, and update device & location."""
    now_iso = utc_now_iso()
    meta = latency_meta or {}
    received_at = meta.get("received_at") or now_iso
    if use_server_timestamp:
        reading_ts = received_at
    else:
        parsed_ts = parse_iso(timestamp_str)
        reading_ts = timestamp_str if (timestamp_str and parsed_ts is not None) else now_iso

    min_dist = settings.get("min_valid_distance_cm", 2.0)
    max_dist = settings.get("max_valid_distance_cm", 500.0)
    match_radius = settings.get("location_match_radius_meters", 120.0)
    stale_window = settings.get("stale_window_seconds", 180.0)

    sensor_type = device["sensor_type"]
    mounting_height = float(device["mounting_height"])

    # Determine water depth modularly by sensor type
    error_message: Optional[str] = None
    calculated_depth: Optional[float] = None
    stored_raw_distance: Optional[float] = raw_distance

    if sensor_type == "DIRECT_DEPTH":
        if direct_water_depth is None:
            error_message = "Missing water_depth for DIRECT_DEPTH sensor."
        elif direct_water_depth < 0 or direct_water_depth > mounting_height + 50:
            error_message = f"water_depth {direct_water_depth} cm is outside valid range."
        else:
            calculated_depth = round(float(direct_water_depth), 2)
    else:
        # Ultrasonic sensors (HC-SR04, JSN-SR04T, ULTRASONIC_GENERIC)
        if raw_distance is not None:
            if raw_distance < min_dist or raw_distance > max_dist:
                error_message = f"raw_distance {raw_distance} cm outside sensor limits ({min_dist}-{max_dist} cm)."
            else:
                raw_calc = mounting_height - float(raw_distance)
                if raw_calc < -10.0:
                    error_message = (
                        f"Invalid reading: measured distance ({raw_distance} cm) exceeds mounting height "
                        f"({mounting_height} cm) beyond calibration tolerance."
                    )
                elif raw_calc < 0:
                    # Minor sensor jitter near dry road surface: clamp safely to 0.0 cm
                    calculated_depth = 0.0
                else:
                    calculated_depth = round(raw_calc, 2)
        elif direct_water_depth is not None:
            if direct_water_depth < 0 or direct_water_depth > mounting_height + 50:
                error_message = f"water_depth {direct_water_depth} cm is outside valid range."
            else:
                calculated_depth = round(float(direct_water_depth), 2)
        else:
            error_message = "Missing raw_distance for ultrasonic sensor."

    # Resolve coordinates (GPS mode vs FIXED mode) without fabricating GPS
    if device["location_mode"] == "GPS":
        if _is_valid_coords(latitude, longitude):
            resolved_lat: Optional[float] = float(latitude)
            resolved_lon: Optional[float] = float(longitude)
            location_source = "GPS"
        else:
            resolved_lat = None
            resolved_lon = None
            location_source = "GPS_UNAVAILABLE"
    else:
        cfg_lat = float(device["configured_latitude"])
        cfg_lon = float(device["configured_longitude"])
        if _is_valid_coords(cfg_lat, cfg_lon):
            resolved_lat = cfg_lat
            resolved_lon = cfg_lon
            location_source = "FIXED_DEMO" if data_source == "SIMULATED" else "FIXED"
        else:
            resolved_lat = None
            resolved_lon = None
            location_source = "UNAVAILABLE"

    resolved_road = (road_name or device["road_name"]).strip()
    resolved_locality = (locality or device["locality"]).strip()

    if error_message is not None:
        conn.execute(
            """
            INSERT INTO readings (
                device_id, raw_distance, water_depth, latitude, longitude,
                location_source, timestamp, device_timestamp, risk_level, data_source,
                transmission_status, error_message
            ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 'UNKNOWN', ?, 'FAILED', ?)
            """,
            (
                device["device_id"],
                stored_raw_distance,
                resolved_lat,
                resolved_lon,
                location_source,
                reading_ts,
                timestamp_str,
                data_source,
                error_message,
            ),
        )
        return {
            "accepted": False,
            "error": error_message,
            "device_id": device["device_id"],
            "timestamp": reading_ts,
        }

    risk_level = classify_water_depth(
        calculated_depth,
        float(device["warning_threshold"]),
        float(device["danger_threshold"]),
        freshness="FRESH",
    )

    sensor_uptime_ms = meta.get("sensor_uptime_ms")
    tx_started_ms = meta.get("tx_started_ms")
    esp32_tx_latency_ms = meta.get("esp32_tx_latency_ms")

    cursor = conn.execute(
        """
        INSERT INTO readings (
            device_id, raw_distance, water_depth, latitude, longitude,
            location_source, timestamp, device_timestamp, risk_level, data_source,
            transmission_status, error_message,
            sensor_uptime_ms, tx_started_ms, esp32_tx_latency_ms, received_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SUCCESS', NULL, ?, ?, ?, ?)
        """,
        (
            device["device_id"],
            stored_raw_distance,
            calculated_depth,
            resolved_lat,
            resolved_lon,
            location_source,
            reading_ts,
            timestamp_str,
            risk_level,
            data_source,
            sensor_uptime_ms,
            tx_started_ms,
            esp32_tx_latency_ms,
            received_at,
        ),
    )
    reading_id = cursor.lastrowid

    # Update device last_seen & status using authoritative server timestamp
    conn.execute(
        "UPDATE devices SET last_seen = ?, status = 'ONLINE' WHERE device_id = ?",
        (reading_ts, device["device_id"]),
    )

    if resolved_lat is None or resolved_lon is None:
        return {
            "accepted": True,
            "reading_id": reading_id,
            "location_id": None,
            "report_id": None,
            "device_id": device["device_id"],
            "vehicle_id": device["vehicle_id"],
            "route_number": device["route_number"] if "route_number" in device.keys() else "Unassigned",
            "road_name": resolved_road,
            "locality": resolved_locality,
            "latitude": None,
            "longitude": None,
            "raw_distance": stored_raw_distance,
            "water_depth": calculated_depth,
            "risk_level": risk_level,
            "location_risk_level": risk_level,
            "location_source": location_source,
            "data_source": data_source,
            "timestamp": reading_ts,
            "received_at": received_at,
        }

    # Fast indexed lookup on road_name + locality first; fallback to haversine only if needed
    matched_loc: Optional[sqlite3.Row] = conn.execute(
        "SELECT * FROM locations WHERE LOWER(road_name) = LOWER(?) AND LOWER(locality) = LOWER(?) LIMIT 1",
        (resolved_road, resolved_locality),
    ).fetchone()
    if matched_loc is None:
        locations = conn.execute("SELECT * FROM locations").fetchall()
        for loc in locations:
            if haversine_meters(resolved_lat, resolved_lon, loc["latitude"], loc["longitude"]) <= match_radius:
                matched_loc = loc
                break

    # Multi-report agreement / safety policy:
    # Do not downgrade a road to SAFE if another recent valid report at this location is WARNING/DANGER.
    effective_risk = risk_level
    agreement_note = "Single recent report"
    if matched_loc is not None and matched_loc["latest_report_time"]:
        prev_dt = parse_iso(matched_loc["latest_report_time"])
        if prev_dt is not None and (utc_now() - prev_dt).total_seconds() <= stale_window:
            prev_risk = matched_loc["latest_risk_level"]
            prev_dev = matched_loc["reporting_device_id"]
            if prev_dev != device["device_id"]:
                severity = {"UNKNOWN": 0, "SAFE": 1, "WARNING": 2, "DANGER": 3}
                if severity.get(prev_risk, 0) > severity.get(risk_level, 0):
                    effective_risk = prev_risk
                    agreement_note = (
                        f"Conflicting reports: {device['vehicle_id']} reported {risk_level} ({calculated_depth} cm), "
                        f"retaining higher recent {prev_risk} alert."
                    )
                elif prev_risk == risk_level:
                    agreement_note = f"Corroborated by multiple vehicles ({risk_level})"
                else:
                    agreement_note = f"Updated by {device['vehicle_id']} ({risk_level})"

    if matched_loc is not None:
        conn.execute(
            """
            UPDATE locations
            SET latest_water_depth = ?,
                latest_risk_level = ?,
                latest_report_time = ?,
                reporting_device_id = ?,
                reporting_vehicle_id = ?,
                data_source = ?,
                location_source = ?,
                report_count = report_count + 1,
                agreement_note = ?
            WHERE id = ?
            """,
            (
                calculated_depth,
                effective_risk,
                reading_ts,
                device["device_id"],
                device["vehicle_id"],
                data_source,
                location_source,
                agreement_note,
                matched_loc["id"],
            ),
        )
        location_id = matched_loc["id"]
    else:
        loc_cur = conn.execute(
            """
            INSERT INTO locations (
                road_name, locality, latitude, longitude,
                latest_water_depth, latest_risk_level, latest_report_time,
                reporting_device_id, reporting_vehicle_id, data_source,
                location_source, report_count, agreement_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (
                resolved_road,
                resolved_locality,
                resolved_lat,
                resolved_lon,
                calculated_depth,
                effective_risk,
                reading_ts,
                device["device_id"],
                device["vehicle_id"],
                data_source,
                location_source,
                agreement_note,
            ),
        )
        location_id = loc_cur.lastrowid

    # Flood Report Management (group readings by location + data_source, require confirmation)
    report_id = _update_flood_report(
        conn=conn,
        reading_id=reading_id,
        device=device,
        road_name=resolved_road,
        locality=resolved_locality,
        latitude=resolved_lat,
        longitude=resolved_lon,
        water_depth=calculated_depth,
        risk_level=risk_level,
        reading_ts=reading_ts,
        data_source=data_source,
        match_radius=match_radius,
        confirm_needed=int(settings.get("flood_confirm_readings", 2)),
        resolve_needed=int(settings.get("flood_resolve_readings", 3)),
    )

    return {
        "accepted": True,
        "reading_id": reading_id,
        "location_id": location_id,
        "report_id": report_id,
        "device_id": device["device_id"],
        "vehicle_id": device["vehicle_id"],
        "route_number": device["route_number"] if "route_number" in device.keys() else "Unassigned",
        "road_name": resolved_road,
        "locality": resolved_locality,
        "latitude": resolved_lat,
        "longitude": resolved_lon,
        "raw_distance": stored_raw_distance,
        "water_depth": calculated_depth,
        "risk_level": risk_level,
        "location_risk_level": effective_risk,
        "location_source": location_source,
        "data_source": data_source,
        "timestamp": reading_ts,
        "received_at": received_at,
    }


def _update_flood_report(
    conn: sqlite3.Connection,
    reading_id: int,
    device: sqlite3.Row,
    road_name: str,
    locality: str,
    latitude: float,
    longitude: float,
    water_depth: float,
    risk_level: str,
    reading_ts: str,
    data_source: str,
    match_radius: float,
    confirm_needed: int,
    resolve_needed: int,
) -> Optional[int]:
    """Create, update, or resolve a grouped flood report incident."""
    open_reports = conn.execute(
        "SELECT * FROM flood_reports WHERE status != 'Resolved' AND data_source = ?",
        (data_source,),
    ).fetchall()

    matched_report: Optional[sqlite3.Row] = None
    for rep in open_reports:
        same_road = rep["road_name"].lower() == road_name.lower() and rep["locality"].lower() == locality.lower()
        dist_m = haversine_meters(latitude, longitude, rep["latitude"], rep["longitude"])
        if same_road or dist_m <= match_radius:
            matched_report = rep
            break

    route_num = device["route_number"] if "route_number" in device.keys() else "Unassigned"
    vehicle_entry = {
        "device_id": device["device_id"],
        "vehicle_id": device["vehicle_id"],
        "route_number": route_num,
    }

    if risk_level in ("WARNING", "DANGER"):
        if matched_report is None:
            initial_status = "Active" if confirm_needed <= 1 else "Monitoring"
            cur = conn.execute(
                """
                INSERT INTO flood_reports (
                    road_name, locality, latitude, longitude, data_source,
                    status, risk_level, peak_water_depth, latest_water_depth,
                    primary_device_id, primary_vehicle_id, primary_route_number,
                    reporting_vehicles, reading_count, consecutive_elevated_count,
                    consecutive_normal_count, detected_at, last_updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?, ?)
                """,
                (
                    road_name,
                    locality,
                    latitude,
                    longitude,
                    data_source,
                    initial_status,
                    risk_level,
                    water_depth,
                    water_depth,
                    device["device_id"],
                    device["vehicle_id"],
                    route_num,
                    json.dumps([vehicle_entry]),
                    reading_ts,
                    reading_ts,
                ),
            )
            rep_id = cur.lastrowid
        else:
            rep_id = matched_report["id"]
            try:
                vehicles = json.loads(matched_report["reporting_vehicles"] or "[]")
            except json.JSONDecodeError:
                vehicles = []
            if not any(v.get("device_id") == device["device_id"] for v in vehicles):
                vehicles.append(vehicle_entry)

            new_elev = int(matched_report["consecutive_elevated_count"]) + 1
            new_status = "Active" if (matched_report["status"] == "Active" or new_elev >= confirm_needed) else "Monitoring"
            severity = {"SAFE": 1, "WARNING": 2, "DANGER": 3}
            new_risk = risk_level if severity.get(risk_level, 0) >= severity.get(matched_report["risk_level"], 0) else matched_report["risk_level"]
            new_peak = max(float(matched_report["peak_water_depth"]), water_depth)

            conn.execute(
                """
                UPDATE flood_reports
                SET status = ?,
                    risk_level = ?,
                    peak_water_depth = ?,
                    latest_water_depth = ?,
                    reporting_vehicles = ?,
                    reading_count = reading_count + 1,
                    consecutive_elevated_count = ?,
                    consecutive_normal_count = 0,
                    last_updated_at = ?
                WHERE id = ?
                """,
                (
                    new_status,
                    new_risk,
                    new_peak,
                    water_depth,
                    json.dumps(vehicles),
                    new_elev,
                    reading_ts,
                    rep_id,
                ),
            )

        conn.execute("UPDATE readings SET report_id = ? WHERE id = ?", (rep_id, reading_id))
        return rep_id

    if risk_level == "SAFE" and matched_report is not None:
        rep_id = matched_report["id"]
        try:
            vehicles = json.loads(matched_report["reporting_vehicles"] or "[]")
        except json.JSONDecodeError:
            vehicles = []
        if not any(v.get("device_id") == device["device_id"] for v in vehicles):
            vehicles.append(vehicle_entry)

        new_norm = int(matched_report["consecutive_normal_count"]) + 1
        if new_norm >= resolve_needed:
            conn.execute(
                """
                UPDATE flood_reports
                SET status = 'Resolved',
                    latest_water_depth = ?,
                    reporting_vehicles = ?,
                    reading_count = reading_count + 1,
                    consecutive_elevated_count = 0,
                    consecutive_normal_count = ?,
                    last_updated_at = ?,
                    resolved_at = ?
                WHERE id = ?
                """,
                (water_depth, json.dumps(vehicles), new_norm, reading_ts, reading_ts, rep_id),
            )
        else:
            conn.execute(
                """
                UPDATE flood_reports
                SET latest_water_depth = ?,
                    reporting_vehicles = ?,
                    reading_count = reading_count + 1,
                    consecutive_elevated_count = 0,
                    consecutive_normal_count = ?,
                    last_updated_at = ?
                WHERE id = ?
                """,
                (water_depth, json.dumps(vehicles), new_norm, reading_ts, rep_id),
            )

        conn.execute("UPDATE readings SET report_id = ? WHERE id = ?", (rep_id, reading_id))
        return rep_id

    return None

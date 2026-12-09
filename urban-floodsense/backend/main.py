"""FastAPI backend for Urban FloodSense – IoT Monitoring Portal."""

import asyncio
import contextlib
import json
import logging
import os
import sqlite3
import time
from typing import Any, Dict, List, Optional, Set

from fastapi import FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware

from database import db_session, init_db
from models import (
    DeviceAuthRequest,
    DeviceCalibrationUpdate,
    DeviceCreate,
    ReadingIngest,
    SettingsUpdate,
)
from services import (
    classify_water_depth,
    compute_device_connection_state,
    compute_device_status_and_freshness,
    compute_trend,
    generate_device_token,
    get_settings_dict,
    hash_token,
    process_and_store_reading,
    utc_now_iso,
)
from simulator import simulator
from public_routes import create_public_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("floodsense")

DEMO_MODE = os.environ.get("FLOODGUARD_DEMO_MODE", "false").strip().lower() in ("1", "true", "yes")


class ConnectionManager:
    """Manages active WebSocket connections for live dashboard updates."""

    def __init__(self) -> None:
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.add(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        self.active_connections.discard(websocket)

    async def broadcast(self, payload: Dict[str, Any]) -> None:
        dead: List[WebSocket] = []
        for ws in list(self.active_connections):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.active_connections.discard(ws)


ws_manager = ConnectionManager()


async def simulation_loop() -> None:
    """Background loop that emits simulated vehicle readings at configured intervals."""
    while True:
        interval = 6.0
        try:
            with db_session() as conn:
                settings = get_settings_dict(conn)
                interval = max(2.0, settings.get("simulation_interval_seconds", 6.0))
            if simulator.running:
                results = simulator.step_simulation()
                if results:
                    await ws_manager.broadcast(
                        {
                            "type": "reading_batch",
                            "source": "SIMULATED",
                            "count": len(results),
                            "timestamp": utc_now_iso(),
                        }
                    )
        except Exception as exc:
            print(f"[Simulator] Loop error: {exc}")
        await asyncio.sleep(interval)


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    if DEMO_MODE:
        simulator.running = True
        simulator.seed_if_empty()
        logger.info("Server started in DEMO mode (simulated fleet enabled).")
    else:
        simulator.running = False
        logger.info("Server started in PRODUCTION mode (no automatic sample telemetry).")
    task = asyncio.create_task(simulation_loop())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


app = FastAPI(
    title="Urban FloodSense API",
    description="IoT Road Waterlogging Detection & Monitoring Backend",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(create_public_router(ws_manager))


def _enrich_device_row(conn, row, settings: Dict[str, float]) -> Dict[str, Any]:
    online_win = settings.get("online_window_seconds", 90.0)
    stale_win = settings.get("stale_window_seconds", 180.0)

    computed_status, connection_state, freshness, age_sec = compute_device_connection_state(
        row["last_seen"], online_win, stale_win
    )

    latest_valid = conn.execute(
        """
        SELECT * FROM readings
        WHERE device_id = ? AND transmission_status = 'SUCCESS'
        ORDER BY timestamp DESC LIMIT 1
        """,
        (row["device_id"],),
    ).fetchone()

    latest_any = conn.execute(
        """
        SELECT * FROM readings
        WHERE device_id = ?
        ORDER BY timestamp DESC LIMIT 1
        """,
        (row["device_id"],),
    ).fetchone()

    counts = conn.execute(
        """
        SELECT
            COUNT(*) AS total_readings,
            SUM(CASE WHEN transmission_status = 'SUCCESS' THEN 1 ELSE 0 END) AS success_count,
            SUM(CASE WHEN transmission_status = 'FAILED' THEN 1 ELSE 0 END) AS failed_count
        FROM readings WHERE device_id = ?
        """,
        (row["device_id"],),
    ).fetchone()

    latest_depth = latest_valid["water_depth"] if latest_valid else None
    risk_level = classify_water_depth(
        latest_depth,
        float(row["warning_threshold"]),
        float(row["danger_threshold"]),
        freshness=freshness,
    )

    default_loc_src = (
        "GPS_UNAVAILABLE"
        if row["location_mode"] == "GPS"
        else ("FIXED_DEMO" if row["data_source"] == "SIMULATED" else "FIXED")
    )
    default_lat = None if row["location_mode"] == "GPS" else row["configured_latitude"]
    default_lon = None if row["location_mode"] == "GPS" else row["configured_longitude"]

    return {
        "id": row["id"],
        "device_id": row["device_id"],
        "vehicle_id": row["vehicle_id"],
        "vehicle_type": row["vehicle_type"],
        "sensor_type": row["sensor_type"],
        "mounting_height": row["mounting_height"],
        "safe_threshold": row["safe_threshold"],
        "warning_threshold": row["warning_threshold"],
        "danger_threshold": row["danger_threshold"],
        "location_mode": row["location_mode"],
        "configured_latitude": row["configured_latitude"],
        "configured_longitude": row["configured_longitude"],
        "road_name": row["road_name"],
        "locality": row["locality"],
        "route_number": row["route_number"] if "route_number" in row.keys() else "Unassigned",
        "data_source": row["data_source"],
        "created_at": row["created_at"],
        "token_rotated_at": row["token_rotated_at"] if "token_rotated_at" in row.keys() else None,
        "last_seen": row["last_seen"],
        "status": computed_status,
        "connection_state": connection_state,
        "freshness": freshness,
        "last_seen_age_seconds": age_sec,
        "latest_water_depth": latest_depth,
        "latest_raw_distance": latest_valid["raw_distance"] if latest_valid else None,
        "latest_risk_level": risk_level,
        "latest_location_source": latest_valid["location_source"] if latest_valid else default_loc_src,
        "latest_latitude": latest_valid["latitude"] if latest_valid else default_lat,
        "latest_longitude": latest_valid["longitude"] if latest_valid else default_lon,
        "latest_packet_status": latest_any["transmission_status"] if latest_any else None,
        "latest_packet_error": latest_any["error_message"] if latest_any else None,
        "total_readings": counts["total_readings"] or 0,
        "success_count": counts["success_count"] or 0,
        "failed_count": counts["failed_count"] or 0,
        "active_report": _get_open_report_for_device(conn, row),
    }


def _get_open_report_for_device(conn, device_row) -> Optional[Dict[str, Any]]:
    rep = conn.execute(
        """
        SELECT * FROM flood_reports
        WHERE status != 'Resolved'
          AND data_source = ?
          AND (primary_device_id = ? OR (LOWER(road_name) = LOWER(?) AND LOWER(locality) = LOWER(?)))
        ORDER BY last_updated_at DESC
        LIMIT 1
        """,
        (
            device_row["data_source"],
            device_row["device_id"],
            device_row["road_name"],
            device_row["locality"],
        ),
    ).fetchone()
    if not rep:
        return None
    item = dict(rep)
    try:
        item["reporting_vehicles"] = json.loads(item["reporting_vehicles"] or "[]")
    except json.JSONDecodeError:
        item["reporting_vehicles"] = []
    return item


@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    try:
        with db_session() as conn:
            conn.execute("SELECT 1").fetchone()
    except sqlite3.Error as exc:
        logger.error("Health check database failure: %s", exc)
        raise HTTPException(status_code=503, detail="Database unavailable")
    return {
        "status": "ok",
        "service": "Urban FloodSense API",
        "mode": "demo" if DEMO_MODE else "production",
        "database": "connected",
        "timestamp": utc_now_iso(),
        "simulation_running": simulator.running,
    }


@app.get("/api/dashboard/stats")
def get_dashboard_stats() -> Dict[str, Any]:
    with db_session() as conn:
        settings = get_settings_dict(conn)
        online_win = settings.get("online_window_seconds", 90.0)
        stale_win = settings.get("stale_window_seconds", 180.0)

        devices = conn.execute("SELECT * FROM devices").fetchall()
        active_count = 0
        offline_count = 0
        real_count = 0
        sim_count = 0

        for d in devices:
            st, _, _ = compute_device_status_and_freshness(d["last_seen"], online_win, stale_win)
            if st == "ONLINE":
                active_count += 1
            else:
                offline_count += 1
            if d["data_source"] == "REAL":
                real_count += 1
            else:
                sim_count += 1

        total_readings = conn.execute("SELECT COUNT(*) FROM readings").fetchone()[0]
        locs = conn.execute("SELECT * FROM locations").fetchall()
        flagged_roads = 0
        for loc in locs:
            _, loc_freshness, _ = compute_device_status_and_freshness(
                loc["latest_report_time"], online_win, stale_win
            )
            if loc_freshness != "UNAVAILABLE" and loc["latest_risk_level"] in ("WARNING", "DANGER"):
                flagged_roads += 1

        active_incidents = conn.execute(
            "SELECT COUNT(*) FROM flood_reports WHERE status IN ('Active', 'Monitoring')"
        ).fetchone()[0]
        critical_locations = conn.execute(
            "SELECT COUNT(*) FROM flood_reports WHERE status != 'Resolved' AND risk_level = 'DANGER'"
        ).fetchone()[0]
        total_reports = conn.execute("SELECT COUNT(*) FROM flood_reports").fetchone()[0]

        return {
            "total_devices": len(devices),
            "active_devices": active_count,
            "offline_devices": offline_count,
            "real_devices": real_count,
            "simulated_devices": sim_count,
            "total_readings": total_readings,
            "flagged_roads": flagged_roads,
            "active_flood_incidents": active_incidents,
            "critical_flood_locations": critical_locations,
            "total_reports": total_reports,
            "simulation_running": simulator.running,
            "online_window_seconds": int(online_win),
            "timestamp": utc_now_iso(),
        }


@app.post("/api/devices", status_code=status.HTTP_201_CREATED)
async def register_device(payload: DeviceCreate) -> Dict[str, Any]:
    raw_token = generate_device_token()
    token_hash = hash_token(raw_token)
    now_iso = utc_now_iso()

    with db_session() as conn:
        existing = conn.execute(
            "SELECT device_id FROM devices WHERE device_id = ?", (payload.device_id,)
        ).fetchone()
        if existing:
            logger.warning("Duplicate device registration rejected for device_id=%s", payload.device_id)
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Device ID '{payload.device_id}' is already registered.",
            )

        conn.execute(
            """
            INSERT INTO devices (
                device_id, vehicle_id, vehicle_type, sensor_type,
                mounting_height, safe_threshold, warning_threshold, danger_threshold,
                location_mode, configured_latitude, configured_longitude,
                road_name, locality, route_number, device_token_hash, data_source,
                created_at, last_seen, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'REAL', ?, NULL, 'OFFLINE')
            """,
            (
                payload.device_id,
                payload.vehicle_id,
                payload.vehicle_type,
                payload.sensor_type,
                payload.mounting_height,
                payload.safe_threshold,
                payload.warning_threshold,
                payload.danger_threshold,
                payload.location_mode,
                payload.configured_latitude,
                payload.configured_longitude,
                payload.road_name,
                payload.locality,
                payload.route_number,
                token_hash,
                now_iso,
            ),
        )
        settings = get_settings_dict(conn)
        row = conn.execute("SELECT * FROM devices WHERE device_id = ?", (payload.device_id,)).fetchone()
        enriched = _enrich_device_row(conn, row, settings)

    logger.info("Registered new REAL device_id=%s vehicle_id=%s sensor=%s", payload.device_id, payload.vehicle_id, payload.sensor_type)
    await ws_manager.broadcast({"type": "device_registered", "device_id": payload.device_id})
    return {
        "device": enriched,
        "device_token": raw_token,
        "token_notice": "Save this device token now. For security, only its SHA-256 hash is stored on the server.",
    }


@app.post("/api/devices/authenticate")
def authenticate_device(
    payload: DeviceAuthRequest,
    x_device_token: Optional[str] = Header(None, alias="X-Device-Token"),
) -> Dict[str, Any]:
    """Verify device_id and device token without storing a telemetry reading."""
    token = x_device_token or payload.device_token
    if not token:
        logger.warning("Auth check failed: missing token for device_id=%s", payload.device_id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing device token. Provide X-Device-Token header or device_token field.",
        )
    with db_session() as conn:
        device = conn.execute(
            "SELECT * FROM devices WHERE device_id = ?", (payload.device_id,)
        ).fetchone()
        if not device:
            logger.warning("Auth check failed: unknown device_id=%s", payload.device_id)
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Device '{payload.device_id}' is not registered.",
            )
        if hash_token(token) != device["device_token_hash"]:
            logger.warning("Auth check failed: invalid token for device_id=%s", payload.device_id)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid device token.",
            )
        settings = get_settings_dict(conn)
        st, conn_state, freshness, age_sec = compute_device_connection_state(
            device["last_seen"],
            settings.get("online_window_seconds", 90.0),
            settings.get("stale_window_seconds", 180.0),
        )
    logger.info("Auth check succeeded for device_id=%s", payload.device_id)
    return {
        "authenticated": True,
        "device_id": device["device_id"],
        "status": st,
        "connection_state": conn_state,
        "freshness": freshness,
        "last_seen": device["last_seen"],
        "last_seen_age_seconds": age_sec,
    }


@app.post("/api/devices/{device_id}/rotate-token")
async def rotate_device_token(device_id: str) -> Dict[str, Any]:
    """Generate and store a new SHA-256 hashed token for a registered device."""
    did = device_id.strip().upper()
    new_token = generate_device_token()
    new_hash = hash_token(new_token)
    rotated_at = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT device_id FROM devices WHERE device_id = ?", (did,)).fetchone()
        if not row:
            logger.warning("Token rotation failed: unknown device_id=%s", did)
            raise HTTPException(status_code=404, detail=f"Device '{did}' not found.")
        conn.execute(
            "UPDATE devices SET device_token_hash = ?, token_rotated_at = ? WHERE device_id = ?",
            (new_hash, rotated_at, did),
        )
    logger.info("Rotated device token for device_id=%s", did)
    await ws_manager.broadcast({"type": "device_updated", "device_id": did})
    return {
        "device_id": did,
        "device_token": new_token,
        "token_rotated_at": rotated_at,
        "token_notice": "Save this new device token now. Previous tokens for this device are immediately invalidated.",
    }


@app.get("/api/devices/{device_id}/status")
def get_device_status(device_id: str) -> Dict[str, Any]:
    """Return real-time server-calculated online/stale/offline/never-connected status."""
    did = device_id.strip().upper()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM devices WHERE device_id = ?", (did,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Device '{did}' not found.")
        settings = get_settings_dict(conn)
        online_win = settings.get("online_window_seconds", 90.0)
        stale_win = settings.get("stale_window_seconds", 180.0)
        st, conn_state, freshness, age_sec = compute_device_connection_state(
            row["last_seen"], online_win, stale_win
        )
    if conn_state in ("OFFLINE", "STALE"):
        logger.info("Device status check: device_id=%s state=%s age_seconds=%s", did, conn_state, age_sec)
    return {
        "device_id": row["device_id"],
        "status": st,
        "connection_state": conn_state,
        "freshness": freshness,
        "last_seen": row["last_seen"],
        "last_seen_age_seconds": age_sec,
        "online_window_seconds": online_win,
        "stale_window_seconds": stale_win,
        "server_time": utc_now_iso(),
    }


@app.get("/api/devices")
def list_devices(
    status_filter: Optional[str] = Query(None, alias="status"),
    source_filter: Optional[str] = Query(None, alias="data_source"),
) -> List[Dict[str, Any]]:
    with db_session() as conn:
        settings = get_settings_dict(conn)
        rows = conn.execute("SELECT * FROM devices ORDER BY data_source ASC, vehicle_id ASC").fetchall()
        result = [_enrich_device_row(conn, r, settings) for r in rows]

    if status_filter and status_filter.upper() in ("ONLINE", "OFFLINE"):
        result = [d for d in result if d["status"] == status_filter.upper()]
    if source_filter and source_filter.upper() in ("REAL", "SIMULATED"):
        result = [d for d in result if d["data_source"] == source_filter.upper()]
    return result


@app.get("/api/devices/{device_id}")
def get_device_detail(device_id: str) -> Dict[str, Any]:
    did = device_id.strip().upper()
    with db_session() as conn:
        settings = get_settings_dict(conn)
        row = conn.execute("SELECT * FROM devices WHERE device_id = ?", (did,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Device '{did}' not found.")

        enriched = _enrich_device_row(conn, row, settings)
        reading_rows = conn.execute(
            """
            SELECT * FROM readings
            WHERE device_id = ?
            ORDER BY timestamp DESC
            LIMIT 30
            """,
            (did,),
        ).fetchall()
        readings = [dict(r) for r in reading_rows]
        enriched["trend"] = compute_trend(readings)
        enriched["recent_readings"] = readings
        return enriched


@app.patch("/api/devices/{device_id}")
async def update_device_calibration(device_id: str, payload: DeviceCalibrationUpdate) -> Dict[str, Any]:
    did = device_id.strip().upper()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM devices WHERE device_id = ?", (did,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Device '{did}' not found.")

        updates = payload.model_dump(exclude_none=True)
        if not updates:
            settings = get_settings_dict(conn)
            return _enrich_device_row(conn, row, settings)

        safe = updates.get("safe_threshold", row["safe_threshold"])
        warn = updates.get("warning_threshold", row["warning_threshold"])
        danger = updates.get("danger_threshold", row["danger_threshold"])
        if warn <= safe or danger <= warn:
            raise HTTPException(
                status_code=422,
                detail="Thresholds must satisfy: safe_threshold < warning_threshold < danger_threshold",
            )

        set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
        values = list(updates.values()) + [did]
        conn.execute(f"UPDATE devices SET {set_clause} WHERE device_id = ?", values)

        settings = get_settings_dict(conn)
        updated_row = conn.execute("SELECT * FROM devices WHERE device_id = ?", (did,)).fetchone()
        enriched = _enrich_device_row(conn, updated_row, settings)

    await ws_manager.broadcast({"type": "device_updated", "device_id": did})
    return enriched


@app.get("/api/devices/{device_id}/readings")
def get_device_readings(device_id: str, limit: int = Query(50, ge=1, le=200)) -> List[Dict[str, Any]]:
    did = device_id.strip().upper()
    with db_session() as conn:
        row = conn.execute("SELECT device_id FROM devices WHERE device_id = ?", (did,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Device '{did}' not found.")
        rows = conn.execute(
            "SELECT * FROM readings WHERE device_id = ? ORDER BY timestamp DESC LIMIT ?",
            (did, limit),
        ).fetchall()
        return [dict(r) for r in rows]


def _ingest_reading_sync(
    payload: ReadingIngest,
    token: str,
    rx_perf: float,
    received_at: str,
) -> Dict[str, Any]:
    """Synchronous DB transaction for reading ingestion (executed in worker thread)."""
    esp32_tx_ms = payload.esp32_tx_latency_ms
    if esp32_tx_ms is None and payload.last_tx_latency_ms is not None and payload.last_tx_latency_ms >= 0:
        esp32_tx_ms = round(float(payload.last_tx_latency_ms), 2)

    with db_session() as conn:
        device = conn.execute(
            "SELECT * FROM devices WHERE device_id = ?", (payload.device_id,)
        ).fetchone()
        if not device:
            return {"_http_error": (status.HTTP_404_NOT_FOUND, f"Device '{payload.device_id}' is not registered.")}

        if hash_token(token) != device["device_token_hash"]:
            conn.execute(
                """
                INSERT INTO readings (
                    device_id, raw_distance, water_depth, latitude, longitude,
                    location_source, timestamp, device_timestamp, risk_level, data_source,
                    transmission_status, error_message, received_at
                ) VALUES (?, ?, NULL, ?, ?, 'UNAVAILABLE', ?, ?, 'UNKNOWN', ?, 'FAILED', 'Invalid device token', ?)
                """,
                (
                    device["device_id"],
                    payload.raw_distance,
                    None if device["location_mode"] == "GPS" else device["configured_latitude"],
                    None if device["location_mode"] == "GPS" else device["configured_longitude"],
                    received_at,
                    payload.timestamp,
                    device["data_source"],
                    received_at,
                ),
            )
            return {"_http_error": (status.HTTP_401_UNAUTHORIZED, "Invalid device token.")}

        settings = get_settings_dict(conn)
        result = process_and_store_reading(
            conn,
            device=device,
            raw_distance=payload.raw_distance,
            direct_water_depth=payload.water_depth,
            latitude=payload.latitude,
            longitude=payload.longitude,
            road_name=payload.road_name,
            locality=payload.locality,
            timestamp_str=payload.timestamp,
            data_source=device["data_source"],
            settings=settings,
            use_server_timestamp=True,
            latency_meta={
                "received_at": received_at,
                "sensor_uptime_ms": payload.sensor_uptime_ms,
                "tx_started_ms": payload.tx_started_ms,
                "esp32_tx_latency_ms": esp32_tx_ms,
            },
        )
        if not result.get("accepted"):
            return result

        db_saved_at = utc_now_iso()
        backend_ms = round((time.perf_counter() - rx_perf) * 1000.0, 2)
        conn.execute(
            "UPDATE readings SET db_saved_at = ?, backend_processing_ms = ? WHERE id = ?",
            (db_saved_at, backend_ms, result["reading_id"]),
        )

    result["latency"] = {
        "received_at": received_at,
        "db_saved_at": db_saved_at,
        "backend_processing_ms": backend_ms,
        "esp32_tx_latency_ms": esp32_tx_ms,
        "sensor_uptime_ms": payload.sensor_uptime_ms,
        "tx_started_ms": payload.tx_started_ms,
    }
    result["ws_payload"] = {
        "type": "reading_ingested",
        "device_id": result["device_id"],
        "vehicle_id": result["vehicle_id"],
        "route_number": result["route_number"],
        "road_name": result["road_name"],
        "locality": result["locality"],
        "sensor_type": device["sensor_type"],
        "mounting_height": device["mounting_height"],
        "raw_distance": result["raw_distance"],
        "water_depth": result["water_depth"],
        "risk_level": result["risk_level"],
        "location_source": result["location_source"],
        "latitude": result["latitude"],
        "longitude": result["longitude"],
        "data_source": result["data_source"],
        "reading_id": result["reading_id"],
        "timestamp": result["timestamp"],
        "latency": result["latency"],
    }
    return result


@app.post("/api/readings")
async def ingest_reading(
    payload: ReadingIngest,
    x_device_token: Optional[str] = Header(None, alias="X-Device-Token"),
) -> Dict[str, Any]:
    rx_perf = time.perf_counter()
    received_at = utc_now_iso()

    token = x_device_token or payload.device_token
    if not token:
        logger.warning("Telemetry rejected (missing token) for device_id=%s", payload.device_id)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing device token. Provide X-Device-Token header or device_token field.",
        )

    try:
        result = await asyncio.to_thread(_ingest_reading_sync, payload, token, rx_perf, received_at)
    except sqlite3.Error as exc:
        logger.error("Database failure during telemetry ingest for device_id=%s: %s", payload.device_id, exc)
        raise HTTPException(status_code=500, detail="Database error while storing telemetry.")

    if "_http_error" in result:
        code, detail = result["_http_error"]
        if code == status.HTTP_404_NOT_FOUND:
            logger.warning("Telemetry rejected (unknown device) device_id=%s", payload.device_id)
        else:
            logger.warning("Telemetry rejected (invalid token) device_id=%s", payload.device_id)
        raise HTTPException(status_code=code, detail=detail)

    if not result["accepted"]:
        logger.warning("Invalid sensor reading from device_id=%s: %s", payload.device_id, result["error"])
        await ws_manager.broadcast({"type": "reading_failed", "device_id": payload.device_id})
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=result["error"])

    ws_payload = result.pop("ws_payload")
    ws_payload["latency"]["ws_broadcast_at"] = utc_now_iso()
    logger.info(
        "ESP32 reading stored in %.2fms: device_id=%s reading_id=%s raw=%.2f depth=%.2f risk=%s",
        result["latency"]["backend_processing_ms"],
        payload.device_id,
        result["reading_id"],
        result["raw_distance"] if result["raw_distance"] is not None else -1.0,
        result["water_depth"],
        result["risk_level"],
    )
    await ws_manager.broadcast(ws_payload)
    return result


@app.get("/api/readings/latest")
def get_latest_readings(limit: int = Query(20, ge=1, le=100)) -> List[Dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT r.*, d.vehicle_id, d.vehicle_type, d.road_name, d.locality, d.route_number
            FROM readings r
            JOIN devices d ON d.device_id = r.device_id
            ORDER BY r.timestamp DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]


@app.get("/api/reports")
def list_flood_reports(
    status_filter: Optional[str] = Query(None, alias="status"),
    source_filter: Optional[str] = Query(None, alias="data_source"),
    limit: int = Query(50, ge=1, le=200),
) -> List[Dict[str, Any]]:
    with db_session() as conn:
        query = "SELECT * FROM flood_reports WHERE 1=1"
        params: List[Any] = []
        if status_filter and status_filter in ("Active", "Monitoring", "Resolved"):
            query += " AND status = ?"
            params.append(status_filter)
        if source_filter and source_filter.upper() in ("REAL", "SIMULATED"):
            query += " AND data_source = ?"
            params.append(source_filter.upper())
        query += " ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'Monitoring' THEN 1 ELSE 2 END, last_updated_at DESC LIMIT ?"
        params.append(limit)
        rows = conn.execute(query, params).fetchall()
        results: List[Dict[str, Any]] = []
        for r in rows:
            item = dict(r)
            try:
                item["reporting_vehicles"] = json.loads(item["reporting_vehicles"] or "[]")
            except json.JSONDecodeError:
                item["reporting_vehicles"] = []
            results.append(item)
        return results


@app.get("/api/reports/{report_id}")
def get_flood_report_detail(report_id: int) -> Dict[str, Any]:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM flood_reports WHERE id = ?", (report_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Flood report #{report_id} not found.")
        item = dict(row)
        try:
            item["reporting_vehicles"] = json.loads(item["reporting_vehicles"] or "[]")
        except json.JSONDecodeError:
            item["reporting_vehicles"] = []

        readings = conn.execute(
            """
            SELECT r.*, d.vehicle_id, d.route_number, d.sensor_type
            FROM readings r
            JOIN devices d ON d.device_id = r.device_id
            WHERE r.report_id = ?
            ORDER BY r.timestamp DESC
            LIMIT 100
            """,
            (report_id,),
        ).fetchall()
        item["readings"] = [dict(r) for r in readings]
        return item


@app.get("/api/locations")
def get_locations(
    locality: Optional[str] = Query(None),
    q: Optional[str] = Query(None),
) -> List[Dict[str, Any]]:
    with db_session() as conn:
        settings = get_settings_dict(conn)
        online_win = settings.get("online_window_seconds", 90.0)
        stale_win = settings.get("stale_window_seconds", 180.0)

        rows = conn.execute("SELECT * FROM locations ORDER BY latest_report_time DESC").fetchall()
        result: List[Dict[str, Any]] = []
        for row in rows:
            item = dict(row)
            _, freshness, age_sec = compute_device_status_and_freshness(
                item["latest_report_time"], online_win, stale_win
            )
            item["freshness"] = freshness
            item["age_seconds"] = age_sec
            if freshness == "UNAVAILABLE":
                item["effective_risk_level"] = "UNKNOWN"
            else:
                item["effective_risk_level"] = item["latest_risk_level"]
            result.append(item)

    if locality and locality.lower() != "all":
        result = [loc for loc in result if locality.lower() in loc["locality"].lower()]
    if q:
        needle = q.lower()
        result = [
            loc
            for loc in result
            if needle in loc["road_name"].lower() or needle in loc["locality"].lower()
        ]
    return result


@app.get("/api/settings")
def get_settings() -> Dict[str, Any]:
    with db_session() as conn:
        return get_settings_dict(conn)


@app.patch("/api/settings")
async def update_settings(payload: SettingsUpdate) -> Dict[str, Any]:
    updates = payload.model_dump(exclude_none=True)
    with db_session() as conn:
        for k, v in updates.items():
            conn.execute(
                "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                (k, str(v)),
            )
        updated = get_settings_dict(conn)
    await ws_manager.broadcast({"type": "settings_updated"})
    return updated


@app.get("/api/simulation/status")
def get_simulation_status() -> Dict[str, Any]:
    return {"running": simulator.running}


@app.post("/api/simulation/start")
async def start_simulation() -> Dict[str, Any]:
    simulator.running = True
    await ws_manager.broadcast({"type": "simulation_status", "running": True})
    return {"running": True, "message": "Simulation started."}


@app.post("/api/simulation/pause")
async def pause_simulation() -> Dict[str, Any]:
    simulator.running = False
    await ws_manager.broadcast({"type": "simulation_status", "running": False})
    return {"running": False, "message": "Simulation paused."}


@app.post("/api/simulation/step")
async def step_simulation() -> Dict[str, Any]:
    results = simulator.step_simulation()
    await ws_manager.broadcast(
        {
            "type": "reading_batch",
            "source": "SIMULATED",
            "count": len(results),
            "timestamp": utc_now_iso(),
        }
    )
    return {"generated": len(results), "results": results}


@app.post("/api/simulation/reset")
async def reset_simulation() -> Dict[str, Any]:
    simulator.reset_demo_data()
    await ws_manager.broadcast({"type": "simulation_reset", "timestamp": utc_now_iso()})
    return {"status": "reset", "message": "Simulated demo data reset (REAL devices preserved)."}


@app.websocket("/ws/updates")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json({"type": "connected", "timestamp": utc_now_iso()})
        while True:
            # Keep connection open; ignore client pings/messages
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)

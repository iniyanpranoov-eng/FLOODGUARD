"""SQLite database initialization and connection helpers for Urban FloodSense."""

import os
import sqlite3
from contextlib import contextmanager
from typing import Iterator

DB_PATH = os.environ.get(
    "FLOODGUARD_DB_PATH",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "floodsense.db"),
)

DEFAULT_SETTINGS = {
    "online_window_seconds": "90",
    "stale_window_seconds": "180",
    "location_match_radius_meters": "120",
    "simulation_interval_seconds": "6",
    "max_valid_distance_cm": "500",
    "min_valid_distance_cm": "2",
    "flood_confirm_readings": "2",
    "flood_resolve_readings": "3",
}


def get_connection() -> sqlite3.Connection:
    """Create a fast SQLite connection with row factory, WAL-safe sync, and foreign keys."""
    conn = sqlite3.connect(DB_PATH, timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    conn.execute("PRAGMA busy_timeout = 10000;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    """Context manager yielding a SQLite connection that commits or rolls back."""
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Create database tables, indexes, and default settings if they do not exist."""
    with db_session() as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS devices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL UNIQUE,
                vehicle_id TEXT NOT NULL,
                vehicle_type TEXT NOT NULL,
                sensor_type TEXT NOT NULL DEFAULT 'HC-SR04',
                mounting_height REAL NOT NULL DEFAULT 65.0,
                safe_threshold REAL NOT NULL DEFAULT 5.0,
                warning_threshold REAL NOT NULL DEFAULT 15.0,
                danger_threshold REAL NOT NULL DEFAULT 30.0,
                location_mode TEXT NOT NULL DEFAULT 'FIXED',
                configured_latitude REAL NOT NULL DEFAULT 12.9784,
                configured_longitude REAL NOT NULL DEFAULT 80.2186,
                road_name TEXT NOT NULL DEFAULT 'Ram Nagar Main Road',
                locality TEXT NOT NULL DEFAULT 'Ram Nagar, Velachery',
                route_number TEXT NOT NULL DEFAULT 'Unassigned',
                device_token_hash TEXT NOT NULL,
                data_source TEXT NOT NULL DEFAULT 'REAL',
                created_at TEXT NOT NULL,
                last_seen TEXT,
                status TEXT NOT NULL DEFAULT 'OFFLINE'
            );

            CREATE TABLE IF NOT EXISTS flood_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                road_name TEXT NOT NULL,
                locality TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                data_source TEXT NOT NULL DEFAULT 'SIMULATED',
                status TEXT NOT NULL DEFAULT 'Monitoring',
                risk_level TEXT NOT NULL DEFAULT 'WARNING',
                peak_water_depth REAL NOT NULL DEFAULT 0.0,
                latest_water_depth REAL NOT NULL DEFAULT 0.0,
                primary_device_id TEXT,
                primary_vehicle_id TEXT,
                primary_route_number TEXT,
                reporting_vehicles TEXT NOT NULL DEFAULT '[]',
                reading_count INTEGER NOT NULL DEFAULT 1,
                consecutive_elevated_count INTEGER NOT NULL DEFAULT 1,
                consecutive_normal_count INTEGER NOT NULL DEFAULT 0,
                detected_at TEXT NOT NULL,
                last_updated_at TEXT NOT NULL,
                resolved_at TEXT,
                FOREIGN KEY (primary_device_id) REFERENCES devices(device_id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS readings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                report_id INTEGER,
                raw_distance REAL,
                water_depth REAL,
                latitude REAL,
                longitude REAL,
                location_source TEXT NOT NULL DEFAULT 'FIXED_DEMO',
                timestamp TEXT NOT NULL,
                risk_level TEXT NOT NULL DEFAULT 'UNKNOWN',
                data_source TEXT NOT NULL DEFAULT 'REAL',
                transmission_status TEXT NOT NULL DEFAULT 'SUCCESS',
                error_message TEXT,
                FOREIGN KEY (device_id) REFERENCES devices(device_id) ON DELETE CASCADE,
                FOREIGN KEY (report_id) REFERENCES flood_reports(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                road_name TEXT NOT NULL,
                locality TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                latest_water_depth REAL,
                latest_risk_level TEXT NOT NULL DEFAULT 'UNKNOWN',
                latest_report_time TEXT,
                reporting_device_id TEXT,
                reporting_vehicle_id TEXT,
                data_source TEXT NOT NULL DEFAULT 'SIMULATED',
                location_source TEXT NOT NULL DEFAULT 'FIXED_DEMO',
                report_count INTEGER NOT NULL DEFAULT 0,
                agreement_note TEXT,
                FOREIGN KEY (reporting_device_id) REFERENCES devices(device_id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS public_reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                road_name TEXT NOT NULL,
                locality TEXT NOT NULL DEFAULT 'Velachery, Chennai',
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                description TEXT NOT NULL,
                reported_water_depth REAL,
                photo_path TEXT,
                verification_status TEXT NOT NULL DEFAULT 'Public Report - Unverified',
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_devices_device_id ON devices(device_id);
            CREATE INDEX IF NOT EXISTS idx_devices_data_source ON devices(data_source);
            CREATE INDEX IF NOT EXISTS idx_readings_device_time ON readings(device_id, timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_readings_timestamp ON readings(timestamp DESC);
            CREATE INDEX IF NOT EXISTS idx_locations_locality ON locations(locality);
            CREATE INDEX IF NOT EXISTS idx_reports_status ON flood_reports(status, last_updated_at DESC);
            CREATE INDEX IF NOT EXISTS idx_public_reports_created ON public_reports(created_at DESC);
            """
        )

        # Safe incremental migrations for existing floodsense.db files
        dev_cols = {r["name"] for r in conn.execute("PRAGMA table_info(devices)").fetchall()}
        if "route_number" not in dev_cols:
            conn.execute("ALTER TABLE devices ADD COLUMN route_number TEXT NOT NULL DEFAULT 'Unassigned'")
        if "token_rotated_at" not in dev_cols:
            conn.execute("ALTER TABLE devices ADD COLUMN token_rotated_at TEXT")

        read_cols = {r["name"] for r in conn.execute("PRAGMA table_info(readings)").fetchall()}
        if "report_id" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN report_id INTEGER")
        if "device_timestamp" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN device_timestamp TEXT")
        if "sensor_uptime_ms" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN sensor_uptime_ms INTEGER")
        if "tx_started_ms" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN tx_started_ms INTEGER")
        if "esp32_tx_latency_ms" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN esp32_tx_latency_ms REAL")
        if "backend_processing_ms" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN backend_processing_ms REAL")
        if "received_at" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN received_at TEXT")
        if "db_saved_at" not in read_cols:
            conn.execute("ALTER TABLE readings ADD COLUMN db_saved_at TEXT")

        conn.execute("CREATE INDEX IF NOT EXISTS idx_readings_report_id ON readings(report_id)")
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_readings_device_status_time "
            "ON readings(device_id, transmission_status, timestamp DESC)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_locations_road_locality "
            "ON locations(road_name, locality)"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_reports_source_status "
            "ON flood_reports(data_source, status)"
        )

        for key, value in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (key, value),
            )

"""Simulated data seeder and background generator for Urban FloodSense demo mode."""

import random
from datetime import timedelta
from typing import Any, Dict, List

from database import db_session
from services import (
    get_settings_dict,
    hash_token,
    process_and_store_reading,
    utc_now,
    utc_now_iso,
)

# Clearly marked demo coordinates in Velachery, Chennai (Ram Nagar, AGS Colony, Vijaya Nagar)
DEMO_DEVICES: List[Dict[str, Any]] = [
    {
        "device_id": "ESP32-BUS-001",
        "vehicle_id": "BUS-001",
        "vehicle_type": "MTC City Bus",
        "sensor_type": "JSN-SR04T",
        "mounting_height": 70.0,
        "safe_threshold": 5.0,
        "warning_threshold": 15.0,
        "danger_threshold": 28.0,
        "location_mode": "FIXED",
        "configured_latitude": 12.9788,
        "configured_longitude": 80.2178,
        "road_name": "Ram Nagar Main Road",
        "locality": "Ram Nagar, Velachery",
        "route_number": "Route 5B",
        "initial_online": True,
        "base_depth": 22.0,
        "trend_dir": 1.0,
    },
    {
        "device_id": "ESP32-BUS-002",
        "vehicle_id": "BUS-002",
        "vehicle_type": "MTC City Bus",
        "sensor_type": "HC-SR04",
        "mounting_height": 68.0,
        "safe_threshold": 5.0,
        "warning_threshold": 15.0,
        "danger_threshold": 28.0,
        "location_mode": "FIXED",
        "configured_latitude": 12.9756,
        "configured_longitude": 80.2202,
        "road_name": "AGS Colony 3rd Cross St",
        "locality": "AGS Colony, Velachery",
        "route_number": "Route 21G",
        "initial_online": True,
        "base_depth": 31.0,
        "trend_dir": 1.0,
    },
    {
        "device_id": "ESP32-BUS-003",
        "vehicle_id": "BUS-003",
        "vehicle_type": "MTC Feeder Bus",
        "sensor_type": "JSN-SR04T",
        "mounting_height": 65.0,
        "safe_threshold": 5.0,
        "warning_threshold": 15.0,
        "danger_threshold": 28.0,
        "location_mode": "FIXED",
        "configured_latitude": 12.9772,
        "configured_longitude": 80.2159,
        "road_name": "Ram Nagar North 2nd St",
        "locality": "Ram Nagar, Velachery",
        "route_number": "Route 47A",
        "initial_online": False,
        "offline_minutes": 18,
        "base_depth": 17.0,
        "trend_dir": -1.0,
    },
    {
        "device_id": "ESP32-VAN-001",
        "vehicle_id": "VAN-001",
        "vehicle_type": "Municipal Inspection Van",
        "sensor_type": "JSN-SR04T",
        "mounting_height": 58.0,
        "safe_threshold": 5.0,
        "warning_threshold": 14.0,
        "danger_threshold": 25.0,
        "location_mode": "FIXED",
        "configured_latitude": 12.9809,
        "configured_longitude": 80.2226,
        "road_name": "Vijaya Nagar Bus Terminus Rd",
        "locality": "Vijaya Nagar, Velachery",
        "route_number": "Patrol N-1",
        "initial_online": True,
        "base_depth": 4.0,
        "trend_dir": 0.0,
    },
    {
        "device_id": "ESP32-VAN-002",
        "vehicle_id": "VAN-002",
        "vehicle_type": "Stormwater Response Van",
        "sensor_type": "HC-SR04",
        "mounting_height": 60.0,
        "safe_threshold": 5.0,
        "warning_threshold": 14.0,
        "danger_threshold": 25.0,
        "location_mode": "FIXED",
        "configured_latitude": 12.9742,
        "configured_longitude": 80.2185,
        "road_name": "AGS Colony Main Road",
        "locality": "AGS Colony, Velachery",
        "route_number": "Patrol S-2",
        "initial_online": False,
        "offline_minutes": 42,
        "base_depth": 12.0,
        "trend_dir": -1.0,
    },
]


class SimulationManager:
    """Controls the simulated fleet state without touching REAL hardware devices."""

    def __init__(self) -> None:
        self.running: bool = False
        self._depths: Dict[str, float] = {d["device_id"]: d["base_depth"] for d in DEMO_DEVICES}
        self._dirs: Dict[str, float] = {d["device_id"]: d["trend_dir"] for d in DEMO_DEVICES}

    def seed_if_empty(self) -> None:
        with db_session() as conn:
            count = conn.execute("SELECT COUNT(*) FROM devices").fetchone()[0]
            if count == 0:
                self._seed_demo_devices(conn)

    def reset_demo_data(self) -> None:
        """Delete only SIMULATED devices/readings/locations and re-seed clean demo data.
        Preserves any REAL registered ESP32 devices and their readings.
        """
        with db_session() as conn:
            conn.execute("DELETE FROM readings WHERE data_source = 'SIMULATED'")
            conn.execute("DELETE FROM flood_reports WHERE data_source = 'SIMULATED'")
            conn.execute("DELETE FROM locations WHERE data_source = 'SIMULATED'")
            conn.execute("DELETE FROM devices WHERE data_source = 'SIMULATED'")
            self._depths = {d["device_id"]: d["base_depth"] for d in DEMO_DEVICES}
            self._dirs = {d["device_id"]: d["trend_dir"] for d in DEMO_DEVICES}
            self._seed_demo_devices(conn)

    def _seed_demo_devices(self, conn) -> None:
        now = utc_now()
        settings = get_settings_dict(conn)
        created_iso = (now - timedelta(hours=3)).isoformat()

        for d in DEMO_DEVICES:
            conn.execute(
                """
                INSERT OR IGNORE INTO devices (
                    device_id, vehicle_id, vehicle_type, sensor_type,
                    mounting_height, safe_threshold, warning_threshold, danger_threshold,
                    location_mode, configured_latitude, configured_longitude,
                    road_name, locality, route_number, device_token_hash, data_source,
                    created_at, last_seen, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SIMULATED', ?, NULL, 'OFFLINE')
                """,
                (
                    d["device_id"],
                    d["vehicle_id"],
                    d["vehicle_type"],
                    d["sensor_type"],
                    d["mounting_height"],
                    d["safe_threshold"],
                    d["warning_threshold"],
                    d["danger_threshold"],
                    d["location_mode"],
                    d["configured_latitude"],
                    d["configured_longitude"],
                    d["road_name"],
                    d["locality"],
                    d.get("route_number", "Unassigned"),
                    hash_token(f"sim-only-{d['device_id']}"),
                    created_iso,
                ),
            )

            device_row = conn.execute(
                "SELECT * FROM devices WHERE device_id = ?", (d["device_id"],)
            ).fetchone()

            # Generate 8 historical readings per device
            offset_mins = 0 if d["initial_online"] else d.get("offline_minutes", 25)
            for idx in range(8, 0, -1):
                ts = (now - timedelta(minutes=offset_mins + (idx - 1) * 2)).isoformat()
                jitter = random.uniform(-1.5, 1.5)
                depth = max(0.0, round(d["base_depth"] + (8 - idx) * d["trend_dir"] * 0.8 + jitter, 1))
                raw_distance = round(d["mounting_height"] - depth, 1)

                # Occasionally include a simulated failed transmission in history for realism
                if idx == 5 and d["device_id"] in ("ESP32-BUS-003", "ESP32-BUS-001"):
                    process_and_store_reading(
                        conn,
                        device_row,
                        raw_distance=620.0,  # out of range -> logs FAILED transmission
                        direct_water_depth=None,
                        latitude=None,
                        longitude=None,
                        road_name=None,
                        locality=None,
                        timestamp_str=ts,
                        data_source="SIMULATED",
                        settings=settings,
                        use_server_timestamp=False,
                    )
                else:
                    process_and_store_reading(
                        conn,
                        device_row,
                        raw_distance=raw_distance,
                        direct_water_depth=None,
                        latitude=None,
                        longitude=None,
                        road_name=None,
                        locality=None,
                        timestamp_str=ts,
                        data_source="SIMULATED",
                        settings=settings,
                        use_server_timestamp=False,
                    )

            if not d["initial_online"]:
                last_ts = (now - timedelta(minutes=offset_mins)).isoformat()
                conn.execute(
                    "UPDATE devices SET last_seen = ?, status = 'OFFLINE' WHERE device_id = ?",
                    (last_ts, d["device_id"]),
                )

    def step_simulation(self) -> List[Dict[str, Any]]:
        """Generate one new simulated reading for each active simulated vehicle."""
        results: List[Dict[str, Any]] = []
        with db_session() as conn:
            settings = get_settings_dict(conn)
            sim_devices = conn.execute(
                "SELECT * FROM devices WHERE data_source = 'SIMULATED'"
            ).fetchall()

            active_ids = {"ESP32-BUS-001", "ESP32-BUS-002", "ESP32-VAN-001"}
            for dev in sim_devices:
                did = dev["device_id"]
                if did not in active_ids:
                    continue

                prev_depth = self._depths.get(did, 10.0)
                direction = self._dirs.get(did, 1.0)
                if direction == 0.0:
                    direction = random.choice([-1.0, 1.0])

                delta = direction * random.uniform(1.0, 3.2) + random.uniform(-0.8, 0.8)
                new_depth = round(max(0.0, min(float(dev["mounting_height"]) - 8.0, prev_depth + delta)), 1)

                # Reverse direction at realistic bounds so demo stays dynamic
                if new_depth >= float(dev["danger_threshold"]) + 8.0:
                    self._dirs[did] = -1.0
                elif new_depth <= 2.0:
                    self._dirs[did] = 1.0

                self._depths[did] = new_depth
                raw_distance = round(float(dev["mounting_height"]) - new_depth, 1)

                res = process_and_store_reading(
                    conn,
                    dev,
                    raw_distance=raw_distance,
                    direct_water_depth=None,
                    latitude=None,
                    longitude=None,
                    road_name=None,
                    locality=None,
                    timestamp_str=utc_now_iso(),
                    data_source="SIMULATED",
                    settings=settings,
                )
                results.append(res)
        return results


simulator = SimulationManager()

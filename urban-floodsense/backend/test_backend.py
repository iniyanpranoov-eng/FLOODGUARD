"""Comprehensive end-to-end integration tests for Urban FloodSense IoT backend."""

import json
import os
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

from websockets.sync.client import connect as ws_connect


def _http(base_url: str, method: str, path: str, body=None, headers=None):
    url = f"{base_url}{path}"
    req_headers = {"Content-Type": "application/json", **(headers or {})}
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = raw
        return err.code, parsed


def _wait_for_health(base_url: str, timeout_s: float = 10.0) -> dict:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            code, data = _http(base_url, "GET", "/api/health")
            if code == 200:
                return data
        except Exception:
            time.sleep(0.2)
    raise RuntimeError("Backend server did not become healthy in time")


def _start_server(backend_dir: str, db_path: str, port: int) -> subprocess.Popen:
    env = os.environ.copy()
    env["FLOODGUARD_DB_PATH"] = db_path
    env["FLOODGUARD_DEMO_MODE"] = "false"
    return subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(port)],
        cwd=backend_dir,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )


def run_all_tests() -> None:
    backend_dir = os.path.dirname(os.path.abspath(__file__))
    port = 8199
    base_url = f"http://127.0.0.1:{port}"
    ws_url = f"ws://127.0.0.1:{port}/ws/updates"

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = os.path.join(tmpdir, "test_floodsense.db")
        proc = _start_server(backend_dir, db_path, port)
        try:
            health = _wait_for_health(base_url)
            assert health["status"] == "ok"
            assert health["mode"] == "production"
            assert health["simulation_running"] is False

            # 1. Production mode has no auto-seeded dummy devices
            code, devs = _http(base_url, "GET", "/api/devices")
            assert code == 200 and devs == [], f"Expected empty DB, got {devs}"

            # 2. Register BUD-008
            reg_payload = {
                "device_id": "BUD-008",
                "vehicle_id": "BUD-008",
                "vehicle_type": "Municipal Bus",
                "sensor_type": "HC-SR04",
                "mounting_height": 30.0,
                "safe_threshold": 5.0,
                "warning_threshold": 15.0,
                "danger_threshold": 25.0,
                "location_mode": "GPS",
                "road_name": "Main Road",
                "locality": "Coimbatore",
                "route_number": "Route 8",
            }
            code, reg_data = _http(base_url, "POST", "/api/devices", reg_payload)
            assert code == 201, reg_data
            token = reg_data["device_token"]
            assert token.startswith("ufs_")
            assert reg_data["device"]["device_id"] == "BUD-008"
            assert reg_data["device"]["connection_state"] == "NEVER_CONNECTED"
            assert reg_data["device"]["status"] == "OFFLINE"

            # 3. Duplicate device registration -> 409
            code, _ = _http(base_url, "POST", "/api/devices", reg_payload)
            assert code == 409

            # 4. Device authentication endpoint
            code, auth_ok = _http(
                base_url, "POST", "/api/devices/authenticate",
                {"device_id": "BUD-008", "device_token": token},
            )
            assert code == 200 and auth_ok["authenticated"] is True

            code, _ = _http(
                base_url, "POST", "/api/devices/authenticate",
                {"device_id": "BUD-008", "device_token": "ufs_wrong_token"},
            )
            assert code == 401

            code, _ = _http(
                base_url, "POST", "/api/devices/authenticate",
                {"device_id": "UNKNOWN-999", "device_token": token},
            )
            assert code == 404

            # 5. Valid ESP32 transmission with GPS=(0.0, 0.0) -> GPS_UNAVAILABLE
            esp_payload = {
                "device_id": "BUD-008",
                "device_token": token,
                "raw_distance": 25.5,
                "water_depth": 4.5,
                "latitude": 0.0,
                "longitude": 0.0,
                "road_name": "Main Road",
                "locality": "Coimbatore",
            }
            code, res = _http(base_url, "POST", "/api/readings", esp_payload)
            assert code == 200, res
            assert res["accepted"] is True
            assert res["water_depth"] == 4.5
            assert res["risk_level"] == "SAFE"
            assert res["location_source"] == "GPS_UNAVAILABLE"

            code, st = _http(base_url, "GET", "/api/devices/BUD-008/status")
            assert code == 200
            assert st["status"] == "ONLINE"
            assert st["connection_state"] == "ONLINE"
            assert st["freshness"] == "FRESH"
            assert st["last_seen"] is not None

            # 6. Invalid token & unknown device on /api/readings
            code, _ = _http(base_url, "POST", "/api/readings", {**esp_payload, "device_token": "ufs_bad"})
            assert code == 401

            code, _ = _http(base_url, "POST", "/api/readings", {**esp_payload, "device_id": "NO-SUCH-DEV"})
            assert code == 404

            # 7. Invalid sensor reading -> 422
            code, _ = _http(base_url, "POST", "/api/readings", {**esp_payload, "raw_distance": 999.0})
            assert code == 422

            # 8. Repeated transmissions + WebSocket broadcast + real GPS coords
            with ws_connect(ws_url) as ws:
                conn_msg = json.loads(ws.recv(timeout=5))
                assert conn_msg["type"] == "connected"

                for dist in (14.0, 10.0, 4.0):
                    code, r_rep = _http(
                        base_url,
                        "POST",
                        "/api/readings",
                        {
                            "device_id": "BUD-008",
                            "raw_distance": dist,
                            "latitude": 11.0168,
                            "longitude": 76.9558,
                            "road_name": "Main Road",
                            "locality": "Coimbatore",
                        },
                        headers={"X-Device-Token": token},
                    )
                    assert code == 200, r_rep
                    assert r_rep["location_source"] == "GPS"
                    ws_msg = json.loads(ws.recv(timeout=5))
                    assert ws_msg["type"] == "reading_ingested"
                    assert ws_msg["device_id"] == "BUD-008"

            # Verify historical readings
            code, hist = _http(base_url, "GET", "/api/devices/BUD-008/readings?limit=20")
            assert code == 200 and len(hist) == 6

            code, latest_all = _http(base_url, "GET", "/api/readings/latest?limit=5")
            assert code == 200
            assert latest_all[0]["device_id"] == "BUD-008"
            assert latest_all[0]["water_depth"] == 26.0

            # 9. Token rotation
            code, rot = _http(base_url, "POST", "/api/devices/BUD-008/rotate-token")
            assert code == 200, rot
            new_token = rot["device_token"]
            assert new_token != token

            code, _ = _http(
                base_url, "POST", "/api/readings",
                {"device_id": "BUD-008", "raw_distance": 20.0},
                headers={"X-Device-Token": token},
            )
            assert code == 401

            code, _ = _http(
                base_url, "POST", "/api/readings",
                {"device_id": "BUD-008", "raw_distance": 20.0},
                headers={"X-Device-Token": new_token},
            )
            assert code == 200

            # 10. Stale and Offline detection using server-side timestamps
            conn = sqlite3.connect(db_path)
            stale_ts = (datetime.now(timezone.utc) - timedelta(seconds=120)).isoformat()
            conn.execute("UPDATE devices SET last_seen = ? WHERE device_id = 'BUD-008'", (stale_ts,))
            conn.commit()
            conn.close()

            code, st_stale = _http(base_url, "GET", "/api/devices/BUD-008/status")
            assert code == 200
            assert st_stale["connection_state"] == "STALE"
            assert st_stale["freshness"] == "STALE"
            assert st_stale["status"] == "OFFLINE"

            conn = sqlite3.connect(db_path)
            off_ts = (datetime.now(timezone.utc) - timedelta(seconds=300)).isoformat()
            conn.execute("UPDATE devices SET last_seen = ? WHERE device_id = 'BUD-008'", (off_ts,))
            conn.commit()
            conn.close()

            code, st_off = _http(base_url, "GET", "/api/devices/BUD-008/status")
            assert code == 200
            assert st_off["connection_state"] == "OFFLINE"
            assert st_off["freshness"] == "UNAVAILABLE"
            assert st_off["status"] == "OFFLINE"
        finally:
            proc.terminate()
            proc.wait(timeout=5)

        # 11. Database persistence after server restart
        proc2 = _start_server(backend_dir, db_path, port)
        try:
            _wait_for_health(base_url)
            code, dev_detail = _http(base_url, "GET", "/api/devices/BUD-008")
            assert code == 200
            assert dev_detail["device_id"] == "BUD-008"
            assert dev_detail["total_readings"] == 8
            assert dev_detail["latest_water_depth"] == 10.0
        finally:
            proc2.terminate()
            proc2.wait(timeout=5)

    print("ALL BACKEND END-TO-END TESTS PASSED!")


if __name__ == "__main__":
    run_all_tests()

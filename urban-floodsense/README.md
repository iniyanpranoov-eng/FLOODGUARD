# Urban FloodSense – IoT Monitoring Portal

An IoT-based road waterlogging detection and monitoring portal built with **React + Vite + Tailwind CSS** on the frontend and **Python + FastAPI + SQLite** on the backend. Designed for public buses and municipal vehicles equipped with ESP32 ultrasonic water-level nodes.

---

## 1. Project Overview

Urban FloodSense collects road water-depth telemetry from vehicle-mounted ESP32 sensor nodes, classifies flood risk (`SAFE`, `WARNING`, `DANGER`, `UNKNOWN`), tracks device connectivity (`ONLINE` / `OFFLINE` and `FRESH` / `STALE` / `UNAVAILABLE`), and maps flagged roads in **Velachery, Chennai** (Ram Nagar, AGS Colony, Vijaya Nagar).

It ships with a built-in **Demo Mode** (simulated vehicle fleet) while providing a secure, hardware-ready REST API (`POST /api/readings`) so real ESP32 hardware can connect concurrently without any redesign.

---

## 2. Architecture

- **Frontend (`frontend/`)**: React 18, Vite, Tailwind CSS, React Router, Recharts (trend graphs), Leaflet + OpenStreetMap (compact Velachery map), Lucide icons.
- **Backend (`backend/`)**: FastAPI, SQLite (`floodsense.db`), WebSocket (`/ws/updates`) for live dashboard updates, and a background simulation manager.
- **Database**: SQLite with `devices`, `readings`, `locations`, and `settings` tables.
- **Hardware (`esp32/`)**: Arduino IDE `.ino` sketch for ESP32 DevKit + HC-SR04 / JSN-SR04T ultrasonic sensors.

---

## 3. Folder Structure

```text
urban-floodsense/
  backend/
    database.py       # SQLite schema, indexes, default settings
    main.py           # FastAPI REST endpoints & WebSocket /ws/updates
    models.py         # Pydantic request/response validation
    services.py       # Water depth calculation, risk classification, location matching
    simulator.py      # Simulated Velachery fleet & demo controls
    requirements.txt
  frontend/
    src/
      api/client.js   # API & WebSocket client
      components/     # Layout, sidebar, status/risk badges
      pages/          # Dashboard, DeviceDetail, Locations, Hardware, Settings
    package.json
    vite.config.js
  esp32/
    urban_floodsense_esp32.ino
  README.md
```

---

## 4. Software Requirements (Windows)

- **Python 3.10+** (with `pip`)
- **Node.js 18+** (with `npm`)
- **Arduino IDE 2.x** (optional, only needed when flashing a physical ESP32)

---

## 5. Install Backend Dependencies

Open PowerShell or Command Prompt:

```powershell
cd urban-floodsense\backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
```

---

## 6. Install Frontend Dependencies

```powershell
cd urban-floodsense\frontend
npm install
```

---

## 7. Start the Backend

```powershell
cd urban-floodsense\backend
.\venv\Scripts\activate
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

Verify backend health at: `http://127.0.0.1:8000/api/health`

---

## 8. Start the Frontend

In a second terminal:

```powershell
cd urban-floodsense\frontend
npm run dev
```

Open the portal in your browser at: `http://localhost:5173`

---

## 9. Using Simulated Data (Demo Mode)

On startup, the backend seeds 5 simulated vehicles (`BUS-001`, `BUS-002`, `BUS-003`, `VAN-001`, `VAN-002`) with clearly marked `SIMULATED` labels and `FIXED DEMO` Velachery coordinates.
- Use **Pause Simulation / Start Simulation / Generate New Reading / Reset Demo Data** on the Device Dashboard.
- Resetting demo data only resets `SIMULATED` records and preserves any `REAL` registered ESP32 devices.

---

## 10. Registering an ESP32 Device

1. Open **Hardware Integration** in the sidebar.
2. Fill in **A. Register New ESP32 Device** (e.g., `ESP32-BUS-004`, `BUS-004`, mounting height, thresholds, and location mode).
3. Submit to generate a unique **Device Token**. Copy and store this token securely—the server only stores its SHA-256 hash.

---

## 11. Connecting Actual Hardware

1. Open `esp32/urban_floodsense_esp32.ino` in Arduino IDE.
2. Update `WIFI_SSID`, `WIFI_PASSWORD`, `SERVER_URL` (use your laptop's LAN IPv4 from `ipconfig`, e.g., `http://192.168.1.100:8000/api/readings`), `DEVICE_ID`, and `DEVICE_TOKEN`.
3. Ensure Windows Firewall allows inbound TCP on port `8000` for your local network.
4. Upload to the ESP32 and open Serial Monitor (`115200` baud).

---

## 12. API Request Example (`POST /api/readings`)

```bash
curl -X POST http://127.0.0.1:8000/api/readings \
  -H "Content-Type: application/json" \
  -H "X-Device-Token: ufs_YOUR_DEVICE_TOKEN" \
  -d '{
    "device_id": "ESP32-BUS-004",
    "raw_distance": 52.4,
    "latitude": 12.9784,
    "longitude": 80.2186
  }'
```

---

## 13. ESP32 Wiring Instructions & Voltage Safety

> **CRITICAL:** ESP32 GPIO pins use **3.3V logic**. Standard HC-SR04 Echo pins output **5V**, which can damage an ESP32 GPIO pin.

- **VCC** → ESP32 `VIN` (5V)
- **GND** → ESP32 `GND`
- **TRIG** → ESP32 `GPIO 5`
- **ECHO** → **Voltage Divider** (`1kΩ` from Echo to GPIO 18, `2kΩ` from GPIO 18 to GND) → ESP32 `GPIO 18`

Always verify the voltage specifications of your specific HC-SR04 or JSN-SR04T module before connecting.

---

## 14. Sensor Calibration

For ultrasonic sensors, road water depth is calculated as:

```text
water_depth = mounting_height - measured_distance
```

- Measure `mounting_height` (cm) from the sensor face down to a dry road surface.
- Adjust `mounting_height`, `safe_threshold`, `warning_threshold`, and `danger_threshold` per device in **Individual Device Monitoring → Calibrate Sensor** or during registration.

---

## 15. Troubleshooting

- **Frontend shows "Backend Offline"**: Ensure `uvicorn main:app --host 0.0.0.0 --port 8000` is running.
- **ESP32 gets HTTP `-1` (connection refused)**: Check that your laptop and ESP32 are on the same Wi-Fi network, use your laptop's LAN IP (not `127.0.0.1`), and allow port `8000` in Windows Defender Firewall.
- **401 Unauthorized on `POST /api/readings`**: Verify the `X-Device-Token` matches the token generated when registering that `device_id`.
- **422 Unprocessable Entity**: `raw_distance` is outside configured `min_valid_distance_cm`–`max_valid_distance_cm` limits or exceeds `mounting_height` beyond tolerance.

# FLOODGUARD 2.0 — Flood Monitoring & Safer Route Guidance

FLOODGUARD 2.0 is a responsive React + Vite + Tailwind CSS + Supabase web application that detects the user's location, displays nearby road flood severity (`GREEN`, `YELLOW`, `RED`, `UNKNOWN`), opens predefined alternative routes in Google Maps, and enables 5-user community flood-clearance reporting with administrator verification.

---

## 1. Local Installation & Running

```bash
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5174` (or the Vite URL printed in the terminal).

> **Note on Demo Mode:** If `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are not configured in `.env`, the app automatically starts in **DEMO MODE** with sample data for Road A (`RED`), Road B (`UNKNOWN` unverified alternative), Road C (`YELLOW`), and Road D (`GREEN`).

---

## 2. Supabase Database Setup

1. Create a new project in [Supabase](https://supabase.com/).
2. Open the **SQL Editor** and run `supabase/schema.sql` to create:
   - `users`
   - `roads`
   - `flood_reports`
   - `clearance_reports` (with unique constraint per `(flood_report_id, user_id)` and a trigger that sets `status = 'COMMUNITY_CLEARANCE_PENDING'` at 5 distinct confirmations)
   - Row Level Security (RLS) policies
3. Run `supabase/seed.sql` to insert sample roads (Road A–D) and initial flood reports.
4. Copy your **Project URL** and **anon public key** into `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

> **Security:** Never put `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables. It is only used server-side in `api/esp32-ingest.js` and `api/admin-verify.js`.

---

## 3. ESP32 Hardware Integration (Road A)

The hardware prototype (`esp32/floodguard_esp32.ino`) uses:
- ESP32 with Wi-Fi
- Two HC-SR04 ultrasonic sensors
- One IR obstacle sensor
- Red LED, Green LED, Buzzer

Update `WIFI_SSID`, `WIFI_PASS`, `API_ENDPOINT` (e.g. `https://your-app.vercel.app/api/esp32-ingest`), and `DEVICE_API_KEY` in `esp32/floodguard_esp32.ino` and flash to the ESP32.

---

## 4. Testing All Features (Demo Mode & Live Mode)

1. **Location Detection:** On load, allow browser location permission (or deny/skip to test the manual area selector).
2. **All 4 Severity States:** Use the **Demo Mode** quick-test buttons on the Dashboard to switch the nearest road between `RED`, `YELLOW`, `GREEN`, and `UNKNOWN`:
   - `RED`: Shows `"CRITICAL FLOOD ALERT — AVOID THIS ROAD."` and `"Navigate with Google Maps"` button.
   - `YELLOW`: Shows caution banner and `"Would you like to find an alternative route?"` popup with **YES** / **NO** buttons.
   - `GREEN`: Shows `"No active flood alert found."` and optional rerouting with `"Not required"`.
   - `UNKNOWN`: Shows `"Road status currently unavailable."`
3. **5-User Community Clearance:** In `COMMUNITY FLOOD STATUS UPDATE`, click **YES, FLOOD HAS CLEARED** (and use `+ Simulate Commuter Confirmation` in Demo Mode to reach 5 distinct confirmations). At 5/5, status becomes `COMMUNITY CLEARANCE REPORTED — VERIFICATION PENDING`.
4. **Admin Verification:** Open **Administrator Verification**, enter passcode `floodguard-admin` (or your `VITE_ADMIN_PASSCODE`), and click **Approve & Mark Road GREEN**. The road updates to `GREEN` and the old flood report is preserved as `HISTORICAL`.

---

## 5. Deploying to Vercel (HTTPS)

Browser Geolocation API requires **HTTPS** in production. Vercel provides HTTPS automatically:

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the project in **Vercel** (Framework Preset: `Vite`).
3. Add Environment Variables in Vercel Project Settings:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `VITE_ADMIN_PASSCODE`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ESP32_DEVICE_API_KEY`
4. Deploy. `vercel.json` handles SPA routing and `/api/*` serverless functions.

-- FLOODGUARD 2.0 — Sample Seed Data (Demo & Prototype Testing)
-- Run after schema.sql in Supabase SQL Editor.

-- Insert sample users
INSERT INTO public.users (id, display_name, role) VALUES
  ('esp32-road-a', 'ESP32 Sensor Node (Road A)', 'sensor_node'),
  ('admin-01', 'Municipal Flood Control Admin', 'admin')
ON CONFLICT (id) DO NOTHING;

-- Insert Road B first (predefined alternative route for Road A, not monitored by hardware)
INSERT INTO public.roads (id, road_name, latitude, longitude, alternative_road_id)
VALUES
  ('22222222-2222-2222-2222-222222222222', 'Road B — Bypass Avenue (Unverified Alternative)', 12.9815, 80.2232, NULL)
ON CONFLICT (road_name) DO NOTHING;

-- Insert Road A (monitored by ESP32, points to Road B as predefined alternative)
-- Insert Road C (Caution) and Road D (No active flood alert)
INSERT INTO public.roads (id, road_name, latitude, longitude, alternative_road_id)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Road A — Ram Nagar Main Road', 12.9788, 80.2178, '22222222-2222-2222-2222-222222222222'),
  ('33333333-3333-3333-3333-333333333333', 'Road C — AGS Colony 3rd Cross Street', 12.9756, 80.2202, '22222222-2222-2222-2222-222222222222'),
  ('44444444-4444-4444-4444-444444444444', 'Road D — Vijaya Nagar Terminus Road', 12.9809, 80.2226, NULL)
ON CONFLICT (road_name) DO NOTHING;

-- Sample Flood Reports covering all 4 severities:
-- Road A: RED (Critical flooding)
-- Road B: UNKNOWN (Unverified alternative, not monitored by current hardware)
-- Road C: YELLOW (Caution)
-- Road D: GREEN (No active flood alert)
INSERT INTO public.flood_reports (road_id, water_depth, severity, report_source, status)
VALUES
  ('11111111-1111-1111-1111-111111111111', 34.5, 'RED', 'DEMO', 'ACTIVE'),
  ('22222222-2222-2222-2222-222222222222', NULL, 'UNKNOWN', 'DEMO', 'ACTIVE'),
  ('33333333-3333-3333-3333-333333333333', 16.0, 'YELLOW', 'DEMO', 'ACTIVE'),
  ('44444444-4444-4444-4444-444444444444', 2.0, 'GREEN', 'DEMO', 'ACTIVE');

-- FLOODGUARD 2.0 — Supabase PostgreSQL Schema
-- Run this script in the Supabase SQL Editor.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users table (commuters, administrators, and sensor nodes)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'commuter' CHECK (role IN ('commuter', 'admin', 'sensor_node')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Roads table (monitored roads & predefined alternative routes)
CREATE TABLE IF NOT EXISTS public.roads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  road_name TEXT NOT NULL UNIQUE,
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  alternative_road_id UUID REFERENCES public.roads(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Flood Reports table
CREATE TABLE IF NOT EXISTS public.flood_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  road_id UUID NOT NULL REFERENCES public.roads(id) ON DELETE CASCADE,
  water_depth DOUBLE PRECISION CHECK (water_depth IS NULL OR water_depth >= 0),
  severity TEXT NOT NULL DEFAULT 'UNKNOWN' CHECK (severity IN ('GREEN', 'YELLOW', 'RED', 'UNKNOWN')),
  report_source TEXT NOT NULL DEFAULT 'ESP32_SENSOR' CHECK (report_source IN ('ESP32_SENSOR', 'ADMIN', 'DEMO')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    status IN ('ACTIVE', 'COMMUNITY_CLEARANCE_PENDING', 'CLEARED', 'HISTORICAL')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_flood_reports_road_updated
  ON public.flood_reports (road_id, updated_at DESC);

-- 4. Community Clearance Reports table
CREATE TABLE IF NOT EXISTS public.clearance_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  flood_report_id UUID NOT NULL REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  road_id UUID NOT NULL REFERENCES public.roads(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  cleared BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Prevent duplicate clearance responses from the same user for the same flood report
  CONSTRAINT uq_clearance_user_report UNIQUE (flood_report_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_clearance_report_id
  ON public.clearance_reports (flood_report_id, cleared);

-- Automatic updated_at trigger for flood_reports
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_flood_reports_updated_at ON public.flood_reports;
CREATE TRIGGER trg_flood_reports_updated_at
  BEFORE UPDATE ON public.flood_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Trigger: when 5 distinct users confirm cleared = TRUE, mark status as COMMUNITY_CLEARANCE_PENDING
-- Never automatically marks severity = GREEN or deletes the flood report.
CREATE OR REPLACE FUNCTION public.handle_clearance_confirmation()
RETURNS TRIGGER AS $$
DECLARE
  confirm_count INTEGER;
BEGIN
  IF NEW.cleared IS TRUE THEN
    SELECT COUNT(DISTINCT user_id)
    INTO confirm_count
    FROM public.clearance_reports
    WHERE flood_report_id = NEW.flood_report_id
      AND cleared IS TRUE;

    IF confirm_count >= 5 THEN
      UPDATE public.flood_reports
      SET status = 'COMMUNITY_CLEARANCE_PENDING',
          updated_at = NOW()
      WHERE id = NEW.flood_report_id
        AND status = 'ACTIVE';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_clearance_confirmation ON public.clearance_reports;
CREATE TRIGGER trg_clearance_confirmation
  AFTER INSERT OR UPDATE ON public.clearance_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_clearance_confirmation();

-- ============================================================================
-- Row Level Security (RLS) Policies
-- Never expose the Supabase service_role key in frontend code.
-- ============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flood_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clearance_reports ENABLE ROW LEVEL SECURITY;

-- Public read access for road safety information
CREATE POLICY "Public read roads"
  ON public.roads FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public read flood_reports"
  ON public.flood_reports FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public read clearance_reports"
  ON public.clearance_reports FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Public read users"
  ON public.users FOR SELECT
  TO anon, authenticated
  USING (true);

-- Allow commuters to register their anonymous session user record
CREATE POLICY "Commuters can register session user"
  ON public.users FOR INSERT
  TO anon, authenticated
  WITH CHECK (role = 'commuter');

-- Allow commuters to submit clearance reports (enforced unique per flood_report_id + user_id)
CREATE POLICY "Commuters can insert clearance reports"
  ON public.clearance_reports FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Note: INSERT/UPDATE on flood_reports and roads are restricted to service_role
-- (via /api/esp32-ingest and /api/admin-verify serverless endpoints).

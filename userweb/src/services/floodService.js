import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import { haversineKm } from '../utils/maps';

const DEMO_STORAGE_KEY = 'floodguard_2_demo_state_v1';
const SESSION_USER_KEY = 'floodguard_2_session_user_id';

export function getSessionUserId() {
  let id = localStorage.getItem(SESSION_USER_KEY);
  if (!id) {
    id = `commuter-${crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Date.now()}`;
    localStorage.setItem(SESSION_USER_KEY, id);
  }
  return id;
}

function createInitialDemoState() {
  const now = new Date().toISOString();
  return {
    roads: [
      {
        id: '11111111-1111-1111-1111-111111111111',
        road_name: 'Road A — Ram Nagar Main Road',
        latitude: 12.9788,
        longitude: 80.2178,
        alternative_road_id: '22222222-2222-2222-2222-222222222222',
        monitored_by_hardware: true,
        created_at: now,
      },
      {
        id: '22222222-2222-2222-2222-222222222222',
        road_name: 'Road B — Bypass Avenue (Unverified Alternative)',
        latitude: 12.9815,
        longitude: 80.2232,
        alternative_road_id: null,
        monitored_by_hardware: false,
        created_at: now,
      },
      {
        id: '33333333-3333-3333-3333-333333333333',
        road_name: 'Road C — AGS Colony 3rd Cross Street',
        latitude: 12.9756,
        longitude: 80.2202,
        alternative_road_id: '22222222-2222-2222-2222-222222222222',
        monitored_by_hardware: false,
        created_at: now,
      },
      {
        id: '44444444-4444-4444-4444-444444444444',
        road_name: 'Road D — Vijaya Nagar Terminus Road',
        latitude: 12.9809,
        longitude: 80.2226,
        alternative_road_id: null,
        monitored_by_hardware: false,
        created_at: now,
      },
    ],
    flood_reports: [
      {
        id: 'rep-road-a-1',
        road_id: '11111111-1111-1111-1111-111111111111',
        water_depth: 34.5,
        severity: 'RED',
        report_source: 'DEMO',
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'rep-road-b-1',
        road_id: '22222222-2222-2222-2222-222222222222',
        water_depth: null,
        severity: 'UNKNOWN',
        report_source: 'DEMO',
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'rep-road-c-1',
        road_id: '33333333-3333-3333-3333-333333333333',
        water_depth: 16.0,
        severity: 'YELLOW',
        report_source: 'DEMO',
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
      },
      {
        id: 'rep-road-d-1',
        road_id: '44444444-4444-4444-4444-444444444444',
        water_depth: 2.0,
        severity: 'GREEN',
        report_source: 'DEMO',
        status: 'ACTIVE',
        created_at: now,
        updated_at: now,
      },
    ],
    clearance_reports: [],
  };
}

function loadDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore corrupted storage
  }
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}

function saveDemoState(state) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

export function resetDemoState() {
  const fresh = createInitialDemoState();
  saveDemoState(fresh);
  return fresh;
}

export function setDemoRoadSeverity(roadId, severity) {
  const state = loadDemoState();
  const now = new Date().toISOString();
  const depthMap = { RED: 35.0, YELLOW: 16.5, GREEN: 1.5, UNKNOWN: null };

  // Archive old active report for this road
  state.flood_reports = state.flood_reports.map((r) =>
    r.road_id === roadId && (r.status === 'ACTIVE' || r.status === 'COMMUNITY_CLEARANCE_PENDING')
      ? { ...r, status: 'HISTORICAL', updated_at: now }
      : r
  );

  state.flood_reports.unshift({
    id: `rep-${Date.now()}`,
    road_id: roadId,
    water_depth: depthMap[severity] ?? null,
    severity,
    report_source: 'DEMO',
    status: 'ACTIVE',
    created_at: now,
    updated_at: now,
  });

  saveDemoState(state);
}

function combineRoadsAndReports(roads, floodReports, clearanceReports, userLocation) {
  const roadById = new Map(roads.map((r) => [r.id, r]));

  const enriched = roads.map((road) => {
    const roadReports = floodReports
      .filter((rep) => rep.road_id === road.id)
      .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

    const activeReport =
      roadReports.find(
        (r) => r.status === 'ACTIVE' || r.status === 'COMMUNITY_CLEARANCE_PENDING'
      ) ||
      roadReports[0] ||
      null;

    const clearancesForActive = activeReport
      ? clearanceReports.filter((c) => c.flood_report_id === activeReport.id)
      : [];

    const clearedConfirmations = new Set(
      clearancesForActive.filter((c) => c.cleared).map((c) => c.user_id)
    ).size;

    const stillFloodedCount = new Set(
      clearancesForActive.filter((c) => !c.cleared).map((c) => c.user_id)
    ).size;

    const sessionUserId = getSessionUserId();
    const userHasResponded = clearancesForActive.some((c) => c.user_id === sessionUserId);

    const alternativeRoad = road.alternative_road_id
      ? roadById.get(road.alternative_road_id) || null
      : null;

    const distanceKm = userLocation
      ? haversineKm(userLocation.lat, userLocation.lng, road.latitude, road.longitude)
      : null;

    return {
      ...road,
      activeReport,
      severity: activeReport?.severity || 'UNKNOWN',
      waterDepth: activeReport?.water_depth ?? null,
      reportStatus: activeReport?.status || 'ACTIVE',
      reportSource: activeReport?.report_source || 'DEMO',
      updatedAt: activeReport?.updated_at || road.created_at,
      alternativeRoad,
      clearedConfirmations,
      stillFloodedCount,
      userHasResponded,
      distanceKm,
      historicalReports: roadReports.filter((r) => r.status === 'HISTORICAL'),
    };
  });

  if (userLocation) {
    enriched.sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  }

  return enriched;
}

export async function fetchFloodData({ demoMode, userLocation }) {
  if (demoMode || !isSupabaseConfigured) {
    const state = loadDemoState();
    return {
      mode: 'DEMO',
      roads: combineRoadsAndReports(
        state.roads,
        state.flood_reports,
        state.clearance_reports,
        userLocation
      ),
      allReports: state.flood_reports,
    };
  }

  const [{ data: roads, error: rErr }, { data: reports, error: fErr }, { data: clearances, error: cErr }] =
    await Promise.all([
      supabase.from('roads').select('*').order('road_name', { ascending: true }),
      supabase.from('flood_reports').select('*').order('updated_at', { ascending: false }),
      supabase.from('clearance_reports').select('*'),
    ]);

  if (rErr) throw rErr;
  if (fErr) throw fErr;
  if (cErr) throw cErr;

  return {
    mode: 'SUPABASE',
    roads: combineRoadsAndReports(roads || [], reports || [], clearances || [], userLocation),
    allReports: reports || [],
  };
}

export async function submitClearanceVote({
  demoMode,
  floodReportId,
  roadId,
  cleared,
  customUserId,
}) {
  const userId = customUserId || getSessionUserId();

  if (demoMode || !isSupabaseConfigured) {
    const state = loadDemoState();
    const duplicate = state.clearance_reports.some(
      (c) => c.flood_report_id === floodReportId && c.user_id === userId
    );
    if (duplicate) {
      throw new Error('You have already submitted a clearance update for this flood report.');
    }

    const now = new Date().toISOString();
    state.clearance_reports.push({
      id: `clr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      flood_report_id: floodReportId,
      road_id: roadId,
      user_id: userId,
      cleared: Boolean(cleared),
      created_at: now,
    });

    if (cleared) {
      const distinctCleared = new Set(
        state.clearance_reports
          .filter((c) => c.flood_report_id === floodReportId && c.cleared)
          .map((c) => c.user_id)
      ).size;

      if (distinctCleared >= 5) {
        state.flood_reports = state.flood_reports.map((rep) =>
          rep.id === floodReportId && rep.status === 'ACTIVE'
            ? { ...rep, status: 'COMMUNITY_CLEARANCE_PENDING', updated_at: now }
            : rep
        );
      }
    }

    saveDemoState(state);
    return { ok: true };
  }

  // Ensure session user exists in public.users
  await supabase.from('users').upsert(
    {
      id: userId,
      display_name: `Commuter ${userId.slice(-4)}`,
      role: 'commuter',
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );

  const { error } = await supabase.from('clearance_reports').insert({
    flood_report_id: floodReportId,
    road_id: roadId,
    user_id: userId,
    cleared: Boolean(cleared),
  });

  if (error) {
    if (error.code === '23505') {
      throw new Error('You have already submitted a clearance update for this flood report.');
    }
    throw error;
  }

  return { ok: true };
}

export async function approveRoadClearanceAsAdmin({
  demoMode,
  floodReportId,
  roadId,
  adminPasscode,
}) {
  if (demoMode || !isSupabaseConfigured) {
    const expected = import.meta.env.VITE_ADMIN_PASSCODE || 'floodguard-admin';
    if (adminPasscode !== expected) {
      throw new Error('Invalid administrator passcode.');
    }

    const state = loadDemoState();
    const now = new Date().toISOString();

    // Preserve previous flood report as HISTORICAL
    state.flood_reports = state.flood_reports.map((rep) =>
      rep.id === floodReportId ? { ...rep, status: 'HISTORICAL', updated_at: now } : rep
    );

    // Insert verified GREEN record
    state.flood_reports.unshift({
      id: `rep-admin-${Date.now()}`,
      road_id: roadId,
      water_depth: 0,
      severity: 'GREEN',
      report_source: 'ADMIN',
      status: 'ACTIVE',
      created_at: now,
      updated_at: now,
    });

    saveDemoState(state);
    return { ok: true };
  }

  const res = await fetch('/api/admin-verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      flood_report_id: floodReportId,
      road_id: roadId,
      admin_passcode: adminPasscode,
      action: 'APPROVE_CLEARANCE',
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Administrator verification failed.');
  }
  return data;
}

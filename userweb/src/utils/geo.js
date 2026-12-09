// Velachery & Chennai quick-select landmarks for reliable offline/instant autocomplete
export const VELACHERY_LANDMARKS = [
  {
    name: 'Ram Nagar Main Road, Velachery',
    locality: 'Ram Nagar, Velachery, Chennai',
    lat: 12.9788,
    lng: 80.2178,
  },
  {
    name: 'AGS Colony 3rd Cross St, Velachery',
    locality: 'AGS Colony, Velachery, Chennai',
    lat: 12.9756,
    lng: 80.2202,
  },
  {
    name: 'Vijaya Nagar Bus Terminus, Velachery',
    locality: 'Vijaya Nagar, Velachery, Chennai',
    lat: 12.9809,
    lng: 80.2226,
  },
  {
    name: 'Velachery MRTS Railway Station',
    locality: 'Velachery, Chennai',
    lat: 12.9718,
    lng: 80.2194,
  },
  {
    name: 'Phoenix Marketcity, Velachery Main Rd',
    locality: 'Velachery, Chennai',
    lat: 12.9914,
    lng: 80.2169,
  },
  {
    name: 'Taramani Link Road Junction',
    locality: 'Velachery, Chennai',
    lat: 12.9818,
    lng: 80.2265,
  },
  {
    name: 'Baby Nagar, Velachery',
    locality: 'Baby Nagar, Velachery, Chennai',
    lat: 12.9845,
    lng: 80.2248,
  },
  {
    name: 'Guindy Railway Station',
    locality: 'Guindy, Chennai',
    lat: 13.0087,
    lng: 80.2127,
  },
  {
    name: 'Madhya Kailash Junction, Adyar',
    locality: 'Adyar, Chennai',
    lat: 13.0063,
    lng: 80.2491,
  },
  {
    name: 'Tambaram Sanatorium',
    locality: 'Tambaram, Chennai',
    lat: 12.9378,
    lng: 80.1303,
  },
];

export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function searchLocations(query, monitoredRoads = []) {
  const q = (query || '').trim().toLowerCase();
  const localMatches = [];
  const seen = new Set();

  for (const road of monitoredRoads) {
    const label = `${road.road_name}, ${road.locality}`;
    if (!q || label.toLowerCase().includes(q)) {
      const key = `${road.latitude.toFixed(4)},${road.longitude.toFixed(4)}`;
      if (!seen.has(key)) {
        seen.add(key);
        localMatches.push({
          name: road.road_name,
          locality: road.locality,
          lat: road.latitude,
          lng: road.longitude,
          source: 'monitored',
        });
      }
    }
  }

  for (const lm of VELACHERY_LANDMARKS) {
    const label = `${lm.name} ${lm.locality}`.toLowerCase();
    if (!q || label.includes(q)) {
      const key = `${lm.lat.toFixed(4)},${lm.lng.toFixed(4)}`;
      if (!seen.has(key)) {
        seen.add(key);
        localMatches.push({
          ...lm,
          source: 'landmark',
        });
      }
    }
  }

  if (q.length < 3) {
    return localMatches.slice(0, 6);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      `${query}, Chennai, India`
    )}&limit=5`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      for (const item of data) {
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
        if (!seen.has(key)) {
          seen.add(key);
          const parts = (item.display_name || '').split(',').map((s) => s.trim());
          localMatches.push({
            name: parts[0] || item.display_name,
            locality: parts.slice(1, 3).join(', ') || 'Chennai',
            lat,
            lng,
            source: 'osm',
          });
        }
      }
    }
  } catch {
    // Graceful fallback to local landmarks & monitored roads
  }

  return localMatches.slice(0, 8);
}

function formatDistance(meters) {
  if (meters == null || Number.isNaN(meters)) return null;
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return null;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${Math.max(1, mins)} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs} hr ${rem} min`;
}

export function analyzeRouteFloodRisk(latLngCoords, roads = []) {
  const warnings = [];
  const unknownNotices = [];
  const matchedIds = new Set();

  for (const road of roads) {
    let minDist = Infinity;
    // Sample every point in route geometry
    for (let i = 0; i < latLngCoords.length; i += 1) {
      const [lat, lng] = latLngCoords[i];
      const d = haversineMeters(lat, lng, road.latitude, road.longitude);
      if (d < minDist) minDist = d;
    }

    if (minDist <= 160 && !matchedIds.has(road.id)) {
      matchedIds.add(road.id);
      const eff = road.effective_risk_level;
      if (eff === 'DANGER' || eff === 'WARNING') {
        warnings.push({
          road_id: road.id,
          road_name: road.road_name,
          locality: road.locality,
          risk_level: eff,
          water_depth: road.latest_water_depth,
          freshness: road.freshness,
          data_source: road.data_source,
          distance_m: Math.round(minDist),
          last_reported: road.latest_report_time,
        });
      } else if (eff === 'UNKNOWN' || road.freshness !== 'FRESH') {
        unknownNotices.push({
          road_id: road.id,
          road_name: road.road_name,
          locality: road.locality,
          freshness: road.freshness,
          distance_m: Math.round(minDist),
        });
      }
    }
  }

  const hasCritical = warnings.some((w) => w.risk_level === 'DANGER');
  const hasWarning = warnings.some((w) => w.risk_level === 'WARNING');

  if (hasCritical) {
    return {
      level: 'RED',
      color: '#DC2626',
      label: 'Critical Flood Risk Along Route',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      summary: `${warnings.length} flood-affected road(s) detected near this route, including critical flooding.`,
      warnings,
      unknownNotices,
    };
  }
  if (hasWarning || unknownNotices.length > 0) {
    return {
      level: 'AMBER',
      color: '#D97706',
      label: hasWarning
        ? 'Water Accumulation Warning Along Route'
        : 'Outdated / Unknown Road Data Along Route',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      summary: hasWarning
        ? `${warnings.length} warning-level road(s) detected near this route.`
        : `${unknownNotices.length} road(s) along this route have outdated or unknown sensor data.`,
      warnings,
      unknownNotices,
    };
  }

  return {
    level: 'GREEN',
    color: '#15803D',
    label: 'No Active Flood Reports Along Route',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    summary:
      'No active flood reports were found along this route. Note: This is not a guarantee of safety — conditions can change rapidly.',
    warnings: [],
    unknownNotices: [],
  };
}

export async function fetchSaferRoutes(start, end, roads = []) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const baseUrl = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?alternatives=true&overview=full&geometries=geojson&steps=true`;
    const res = await fetch(baseUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error('Routing service returned an error.');
    }

    const data = await res.json();
    if (data.code !== 'Ok' || !data.routes?.length) {
      throw new Error('No drivable route found between the selected points.');
    }

    let rawRoutes = data.routes.map((r, idx) => {
      const coords = r.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
      return {
        id: `osrm-${idx}`,
        name: idx === 0 ? 'Primary Route' : `Alternative Route ${idx}`,
        distanceMeters: r.distance,
        durationSeconds: r.duration,
        distanceText: formatDistance(r.distance),
        durationText: formatDuration(r.duration),
        coords,
        analysis: analyzeRouteFloodRisk(coords, roads),
      };
    });

    // If primary route has critical/warning flooding and we only got 1 route,
    // attempt a detour waypoint away from the first flooded road to find an alternative.
    const primary = rawRoutes[0];
    if (primary.analysis.warnings.length > 0 && rawRoutes.length === 1) {
      const firstWarn = primary.analysis.warnings[0];
      const warnRoad = roads.find((r) => r.id === firstWarn.road_id);
      if (warnRoad) {
        // Offset ~0.0055 deg (~600m) perpendicular to start->end vector
        const dLat = end.lat - start.lat;
        const dLng = end.lng - start.lng;
        const mag = Math.hypot(dLat, dLng) || 1;
        const perpLat = (-dLng / mag) * 0.0055;
        const perpLng = (dLat / mag) * 0.0055;

        for (const sign of [1, -1]) {
          const wpLat = warnRoad.latitude + sign * perpLat;
          const wpLng = warnRoad.longitude + sign * perpLng;
          try {
            const detourRes = await fetch(
              `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${wpLng},${wpLat};${end.lng},${end.lat}?overview=full&geometries=geojson`
            );
            if (detourRes.ok) {
              const detourData = await detourRes.json();
              if (detourData.code === 'Ok' && detourData.routes?.[0]) {
                const dr = detourData.routes[0];
                const dCoords = dr.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
                const dAnalysis = analyzeRouteFloodRisk(dCoords, roads);
                rawRoutes.push({
                  id: `detour-${sign}`,
                  name: 'Suggested Detour Route',
                  distanceMeters: dr.distance,
                  durationSeconds: dr.duration,
                  distanceText: formatDistance(dr.distance),
                  durationText: formatDuration(dr.duration),
                  coords: dCoords,
                  analysis: dAnalysis,
                });
                break;
              }
            }
          } catch {
            // ignore detour failure
          }
        }
      }
    }

    // Sort so safest route (GREEN -> AMBER -> RED, then shorter distance) is recommended first
    const rank = { GREEN: 0, AMBER: 1, RED: 2 };
    rawRoutes.sort((a, b) => {
      const diff = rank[a.analysis.level] - rank[b.analysis.level];
      if (diff !== 0) return diff;
      return a.distanceMeters - b.distanceMeters;
    });

    return {
      available: true,
      routes: rawRoutes,
    };
  } catch (err) {
    clearTimeout(timer);
    return {
      available: false,
      error:
        err?.name === 'AbortError'
          ? 'Routing service timed out. Route recommendations are temporarily unavailable.'
          : 'Routing service is currently unavailable. Please check the Live Flood Map directly for affected roads.',
      routes: [],
    };
  }
}

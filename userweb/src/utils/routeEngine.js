import { haversineKm } from './maps.js';

function isValidCoord(lat, lng) {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isValidLocation(loc) {
  return Boolean(loc && isValidCoord(loc.lat, loc.lng));
}

export function isValidAlternativeRoad(altRoad, affectedRoad = null) {
  if (!altRoad) return false;
  if (affectedRoad && altRoad.id && affectedRoad.id && altRoad.id === affectedRoad.id) {
    return false;
  }
  const hasCoords = isValidCoord(altRoad.latitude, altRoad.longitude);
  const hasName = typeof altRoad.road_name === 'string' && altRoad.road_name.trim().length > 0;
  return hasCoords || hasName;
}

function formatWaypointParam(road) {
  if (isValidCoord(road.latitude, road.longitude)) {
    return `${road.latitude},${road.longitude}`;
  }
  return road.road_name.trim();
}

/**
 * Compute minimum distance (in km) from point (pLat, pLng) to line segment [a, b].
 */
function pointToSegmentKm(pLat, pLng, aLat, aLng, bLat, bLng) {
  const cosLat = Math.cos(((aLat + bLat) / 2) * (Math.PI / 180));
  const px = pLng * cosLat;
  const py = pLat;
  const ax = aLng * cosLat;
  const ay = aLat;
  const bx = bLng * cosLat;
  const by = bLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }

  const projLat = aLat + t * (bLat - aLat);
  const projLng = aLng + t * (bLng - aLng);
  return haversineKm(pLat, pLng, projLat, projLng);
}

/**
 * Minimum distance (km) from a road coordinate to any segment of a polyline.
 */
export function minDistanceToPolylineKm(roadLat, roadLng, coords) {
  if (!coords || coords.length === 0) return Infinity;
  if (coords.length === 1) {
    return haversineKm(roadLat, roadLng, coords[0][0], coords[0][1]);
  }
  let minKm = Infinity;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const [aLat, aLng] = coords[i];
    const [bLat, bLng] = coords[i + 1];
    const d = pointToSegmentKm(roadLat, roadLng, aLat, aLng, bLat, bLng);
    if (d < minKm) minKm = d;
  }
  return minKm;
}

/**
 * Fetch OSRM driving route for an array of { lat, lng } waypoints.
 * Never fabricates straight-line route geometry or travel times on failure.
 */
export async function fetchOsrmRoute(waypoints) {
  if (!waypoints || waypoints.length < 2 || !waypoints.every((w) => isValidCoord(w.lat, w.lng))) {
    return {
      ok: false,
      coords: [],
      distanceText: null,
      durationText: null,
      error: 'Invalid route coordinates.',
    };
  }

  const coordStr = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5500);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        ok: false,
        coords: [],
        distanceText: null,
        durationText: null,
        error: 'Routing service returned an error.',
      };
    }

    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) {
      return {
        ok: false,
        coords: [],
        distanceText: null,
        durationText: null,
        error: 'No drivable road geometry returned by routing service.',
      };
    }

    const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const distanceText =
      route.distance != null ? `${(route.distance / 1000).toFixed(2)} km` : null;
    const durationText =
      route.duration != null ? `${Math.max(1, Math.round(route.duration / 60))} min` : null;

    return {
      ok: true,
      coords,
      distanceText,
      durationText,
      error: null,
    };
  } catch {
    clearTimeout(timer);
    return {
      ok: false,
      coords: [],
      distanceText: null,
      durationText: null,
      error: 'Routing service is currently unavailable.',
    };
  }
}

/**
 * Build Google Maps Directions URL using URLSearchParams:
 * https://www.google.com/maps/dir/?api=1&origin=START&destination=DEST&waypoints=ALT&travelmode=driving
 */
export function buildJourneyGoogleMapsUrl(start, destination, alternativeRoads = []) {
  if (!isValidLocation(start) || !isValidLocation(destination)) {
    return null;
  }

  const params = new URLSearchParams({
    api: '1',
    origin: `${start.lat},${start.lng}`,
    destination: `${destination.lat},${destination.lng}`,
  });

  const alts = Array.isArray(alternativeRoads)
    ? alternativeRoads
    : alternativeRoads
    ? [alternativeRoads]
    : [];

  const validWaypoints = alts
    .filter((r) => isValidAlternativeRoad(r))
    .map(formatWaypointParam);

  if (validWaypoints.length > 0) {
    params.set('waypoints', validWaypoints.join('|'));
  }

  params.set('travelmode', 'driving');
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function getAlternativeVerificationLabel(altRoad) {
  if (
    altRoad &&
    altRoad.severity === 'GREEN' &&
    (altRoad.reportSource === 'ESP32_SENSOR' || altRoad.reportSource === 'ADMIN')
  ) {
    return 'Independently verified';
  }
  return 'Unverified alternative';
}

/**
 * Evaluate a From -> To journey against Supabase/Demo flood reports and compute alternative route.
 */
export async function evaluateJourney(start, destination, roads = []) {
  if (!isValidLocation(start) || !isValidLocation(destination)) {
    throw new Error('Both a valid starting location and destination are required.');
  }

  const primaryOsrm = await fetchOsrmRoute([start, destination]);
  // Only use real road geometry for display; use corridor segment solely for proximity check if OSRM failed
  const checkCoords = primaryOsrm.ok
    ? primaryOsrm.coords
    : [
        [start.lat, start.lng],
        [destination.lat, destination.lng],
      ];

  const roadsOnRoute = [];
  for (const road of roads) {
    const distToRoute = minDistanceToPolylineKm(road.latitude, road.longitude, checkCoords);
    const distToStart = haversineKm(road.latitude, road.longitude, start.lat, start.lng);
    const distToDest = haversineKm(road.latitude, road.longitude, destination.lat, destination.lng);
    if (Math.min(distToRoute, distToStart, distToDest) <= 0.22) {
      roadsOnRoute.push(road);
    }
  }

  const redRoads = roadsOnRoute.filter((r) => r.severity === 'RED');
  const yellowRoads = roadsOnRoute.filter((r) => r.severity === 'YELLOW');
  const unknownRoads = roadsOnRoute.filter((r) => r.severity === 'UNKNOWN');

  let status = 'GREEN';
  let affectedRoad = null;

  if (redRoads.length > 0) {
    status = 'RED';
    affectedRoad = redRoads[0];
  } else if (yellowRoads.length > 0) {
    status = 'YELLOW';
    affectedRoad = yellowRoads[0];
  } else if (unknownRoads.length > 0) {
    status = 'UNKNOWN';
    affectedRoad = unknownRoads[0];
  } else if (roadsOnRoute.length > 0) {
    status = 'GREEN';
    affectedRoad = roadsOnRoute[0];
  }

  // Collect valid, distinct alternative roads (never using the flooded road itself)
  const affectedList = [...redRoads, ...yellowRoads];
  const alternativeRoads = [];
  const seenAltIds = new Set();

  const candidateSources = affectedList.length > 0 ? affectedList : affectedRoad ? [affectedRoad] : [];
  for (const aff of candidateSources) {
    const alt = aff.alternativeRoad;
    if (isValidAlternativeRoad(alt, aff) && !seenAltIds.has(alt.id || alt.road_name)) {
      seenAltIds.add(alt.id || alt.road_name);
      alternativeRoads.push(alt);
    }
  }

  const primaryAlternative = alternativeRoads[0] || null;
  let alternativeRoute = null;

  if (primaryAlternative) {
    const waypoints = [
      start,
      ...alternativeRoads
        .filter((a) => isValidCoord(a.latitude, a.longitude))
        .map((a) => ({ lat: a.latitude, lng: a.longitude })),
      destination,
    ];

    const altOsrm =
      waypoints.length >= 3
        ? await fetchOsrmRoute(waypoints)
        : {
            ok: false,
            coords: [],
            distanceText: null,
            durationText: null,
            error: 'Alternative road lacks map coordinates for geometry lookup.',
          };

    const googleMapsUrl = buildJourneyGoogleMapsUrl(start, destination, alternativeRoads);

    alternativeRoute = {
      road: primaryAlternative,
      roads: alternativeRoads,
      verificationLabel: getAlternativeVerificationLabel(primaryAlternative),
      coords: altOsrm.ok ? altOsrm.coords : [],
      routingAvailable: altOsrm.ok,
      routingError: altOsrm.error,
      distanceText: altOsrm.distanceText,
      durationText: altOsrm.durationText,
      googleMapsUrl,
    };
  }

  const noAlternativeMessage =
    (status === 'RED' || status === 'YELLOW') && !alternativeRoute
      ? 'No verified alternative route is currently available. Avoid the affected road and check local travel advisories.'
      : null;

  return {
    journeyId: Date.now(),
    start,
    destination,
    status,
    roadsOnRoute,
    affectedRoad,
    primaryRoute: {
      coords: primaryOsrm.ok ? primaryOsrm.coords : [],
      routingAvailable: primaryOsrm.ok,
      routingError: primaryOsrm.error,
      distanceText: primaryOsrm.distanceText,
      durationText: primaryOsrm.durationText,
      googleMapsUrl:
        status === 'RED'
          ? null
          : buildJourneyGoogleMapsUrl(start, destination, []),
    },
    alternativeRoute,
    noAlternativeMessage,
  };
}

/**
 * Explicitly calculate the road-following alternative route (start -> alternativeRoad -> destination)
 * when the user clicks "VIEW ALTERNATIVE ON MAP".
 */
export async function calculateAlternativeRoute(
  start,
  destination,
  affectedRoad,
  alternativeRoads = []
) {
  if (!isValidLocation(start) || !isValidLocation(destination)) {
    return {
      ok: false,
      reason: 'invalid_locations',
      error: 'Please select both a starting location and destination.',
    };
  }

  const validAlts = (alternativeRoads || []).filter((r) =>
    isValidAlternativeRoad(r, affectedRoad)
  );
  if (validAlts.length === 0) {
    return {
      ok: false,
      reason: 'no_alternative',
      error: 'No alternative route is currently available',
    };
  }

  const waypoints = [
    start,
    ...validAlts
      .filter((a) => isValidCoord(a.latitude, a.longitude))
      .map((a) => ({ lat: a.latitude, lng: a.longitude })),
    destination,
  ];

  if (waypoints.length < 3) {
    return {
      ok: false,
      reason: 'routing_failed',
      error: 'Unable to calculate alternative route. Please try again',
    };
  }

  const osrm = await fetchOsrmRoute(waypoints);
  if (!osrm.ok || !osrm.coords?.length) {
    return {
      ok: false,
      reason: 'routing_failed',
      error: 'Unable to calculate alternative route. Please try again',
    };
  }

  const primaryAlternative = validAlts[0];
  return {
    ok: true,
    alternativeRoute: {
      road: primaryAlternative,
      roads: validAlts,
      verificationLabel: getAlternativeVerificationLabel(primaryAlternative),
      coords: osrm.coords,
      routingAvailable: true,
      routingError: null,
      distanceText: osrm.distanceText,
      durationText: osrm.durationText,
      googleMapsUrl: buildJourneyGoogleMapsUrl(start, destination, validAlts),
      updatedAt: Date.now(),
    },
  };
}

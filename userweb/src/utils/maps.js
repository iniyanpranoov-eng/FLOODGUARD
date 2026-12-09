export const MANUAL_AREAS = [
  {
    id: 'ram-nagar',
    label: 'Ram Nagar, Velachery (Near Road A)',
    lat: 12.9785,
    lng: 80.2175,
  },
  {
    id: 'ags-colony',
    label: 'AGS Colony, Velachery (Near Road C)',
    lat: 12.9756,
    lng: 80.2202,
  },
  {
    id: 'vijaya-nagar',
    label: 'Vijaya Nagar Terminus (Near Road D)',
    lat: 12.9809,
    lng: 80.2226,
  },
  {
    id: 'bypass-ave',
    label: 'Bypass Avenue (Near Road B)',
    lat: 12.9815,
    lng: 80.2232,
  },
];

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceKm(km) {
  if (km == null || Number.isNaN(km)) return 'Distance unavailable';
  if (km < 1) return `${Math.round(km * 1000)} m away`;
  return `${km.toFixed(2)} km away`;
}

/**
 * Build Google Maps Directions URL using URLSearchParams.
 * Returns null if origin or alternative destination is missing/invalid.
 */
export function buildGoogleMapsDirectionsUrl(userLocation, alternativeRoad) {
  if (
    !userLocation ||
    typeof userLocation.lat !== 'number' ||
    typeof userLocation.lng !== 'number' ||
    !alternativeRoad
  ) {
    return null;
  }

  const destStr =
    typeof alternativeRoad.latitude === 'number' &&
    typeof alternativeRoad.longitude === 'number' &&
    Number.isFinite(alternativeRoad.latitude) &&
    Number.isFinite(alternativeRoad.longitude)
      ? `${alternativeRoad.latitude},${alternativeRoad.longitude}`
      : typeof alternativeRoad.road_name === 'string' && alternativeRoad.road_name.trim()
      ? alternativeRoad.road_name.trim()
      : null;

  if (!destStr) return null;

  const params = new URLSearchParams({
    api: '1',
    origin: `${userLocation.lat},${userLocation.lng}`,
    destination: destStr,
    travelmode: 'driving',
  });

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Fetch real road-following route geometry from OSRM for visual display on the map.
 * Never invents travel times or distances when the routing service is unavailable.
 */
export async function fetchAlternativeRouteGeometry(userLocation, alternativeRoad) {
  if (!userLocation || !alternativeRoad) return null;

  const fallback = {
    coords: [
      [userLocation.lat, userLocation.lng],
      [alternativeRoad.latitude, alternativeRoad.longitude],
    ],
    distanceText: null,
    durationText: null,
    fromRoutingService: false,
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://router.project-osrm.org/route/v1/driving/${userLocation.lng},${userLocation.lat};${alternativeRoad.longitude},${alternativeRoad.latitude}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return fallback;
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) return fallback;

    const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const distKm = route.distance != null ? `${(route.distance / 1000).toFixed(2)} km` : null;
    const durMin =
      route.duration != null ? `${Math.max(1, Math.round(route.duration / 60))} min` : null;

    return {
      coords,
      distanceText: distKm,
      durationText: durMin,
      fromRoutingService: true,
    };
  } catch {
    return fallback;
  }
}

/**
 * Search manual locations using monitored road records, preset areas,
 * and OpenStreetMap Nominatim geocoding when available.
 */
export async function searchManualLocations(query, roads = []) {
  const q = (query || '').trim().toLowerCase();
  const results = [];
  const seen = new Set();

  for (const road of roads) {
    if (!q || road.road_name.toLowerCase().includes(q)) {
      const key = `${road.latitude.toFixed(4)},${road.longitude.toFixed(4)}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: `road-${road.id}`,
          label: road.road_name,
          sublabel: 'Monitored Road',
          lat: road.latitude,
          lng: road.longitude,
          source: 'road',
        });
      }
    }
  }

  for (const area of MANUAL_AREAS) {
    if (!q || area.label.toLowerCase().includes(q)) {
      const key = `${area.lat.toFixed(4)},${area.lng.toFixed(4)}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({
          id: area.id,
          label: area.label,
          sublabel: 'Area Preset',
          lat: area.lat,
          lng: area.lng,
          source: 'preset',
        });
      }
    }
  }

  if (q.length >= 3) {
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
            results.push({
              id: `osm-${item.place_id}`,
              label: parts[0] || item.display_name,
              sublabel: parts.slice(1, 3).join(', ') || 'OpenStreetMap',
              lat,
              lng,
              source: 'geocoder',
            });
          }
        }
      }
    } catch {
      // Fall back to road records & area presets cleanly
    }
  }

  return results.slice(0, 8);
}

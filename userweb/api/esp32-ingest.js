import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const deviceKey = req.headers['x-device-key'];
  if (!process.env.ESP32_DEVICE_API_KEY || deviceKey !== process.env.ESP32_DEVICE_API_KEY) {
    return res.status(401).json({ error: 'Unauthorized ESP32 device key.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({ error: 'Server Supabase configuration missing.' });
  }

  const { road_id, water_depth, severity } = req.body || {};
  if (!road_id || typeof water_depth !== 'number' || water_depth < 0) {
    return res.status(400).json({
      error: 'Invalid payload. Required: road_id (UUID) and non-negative numeric water_depth.',
    });
  }

  const allowedSeverities = ['GREEN', 'YELLOW', 'RED', 'UNKNOWN'];
  const computedSeverity = allowedSeverities.includes(severity)
    ? severity
    : water_depth >= 28
    ? 'RED'
    : water_depth >= 14
    ? 'YELLOW'
    : 'GREEN';

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    // Archive any previous ACTIVE/PENDING report if severity changed significantly,
    // or update the latest active report for this road.
    const { data: existing, error: fetchErr } = await supabase
      .from('flood_reports')
      .select('id, severity, status')
      .eq('road_id', road_id)
      .in('status', ['ACTIVE', 'COMMUNITY_CLEARANCE_PENDING'])
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchErr) throw fetchErr;

    if (existing) {
      const { data: updated, error: updErr } = await supabase
        .from('flood_reports')
        .update({
          water_depth,
          severity: computedSeverity,
          report_source: 'ESP32_SENSOR',
          status: 'ACTIVE',
        })
        .eq('id', existing.id)
        .select()
        .single();

      if (updErr) throw updErr;
      return res.status(200).json({ ok: true, report: updated });
    }

    const { data: inserted, error: insErr } = await supabase
      .from('flood_reports')
      .insert({
        road_id,
        water_depth,
        severity: computedSeverity,
        report_source: 'ESP32_SENSOR',
        status: 'ACTIVE',
      })
      .select()
      .single();

    if (insErr) throw insErr;
    return res.status(201).json({ ok: true, report: inserted });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Database write failed.' });
  }
}

import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const { flood_report_id, road_id, admin_passcode, action } = req.body || {};
  const expectedPasscode = process.env.ADMIN_PASSCODE || process.env.VITE_ADMIN_PASSCODE;

  if (!expectedPasscode || admin_passcode !== expectedPasscode) {
    return res.status(401).json({ error: 'Invalid administrator passcode.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    return res.status(500).json({ error: 'Server Supabase configuration missing.' });
  }

  if (!flood_report_id || !road_id) {
    return res.status(400).json({ error: 'flood_report_id and road_id are required.' });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    if (action === 'APPROVE_CLEARANCE') {
      // Preserve previous flood report as HISTORICAL
      const { error: histErr } = await supabase
        .from('flood_reports')
        .update({ status: 'HISTORICAL' })
        .eq('id', flood_report_id);

      if (histErr) throw histErr;

      // Create new verified GREEN record
      const { data: greenReport, error: insErr } = await supabase
        .from('flood_reports')
        .insert({
          road_id,
          water_depth: 0,
          severity: 'GREEN',
          report_source: 'ADMIN',
          status: 'ACTIVE',
        })
        .select()
        .single();

      if (insErr) throw insErr;
      return res.status(200).json({ ok: true, report: greenReport });
    }

    return res.status(400).json({ error: 'Unsupported action.' });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Admin verification failed.' });
  }
}

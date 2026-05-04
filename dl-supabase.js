/**
 * ============================================================
 * DIGNIFIED LIVING NC — SUPABASE CONNECTION LIBRARY
 * dl-supabase.js
 *
 * Drop this ONE file into every HTML page via:
 *   <script src="dl-supabase.js"></script>
 *
 * Then call DL.counties(), DL.submitReport(), etc.
 * ============================================================
 *
 * SETUP:
 *   1. Create your Supabase project at supabase.com
 *   2. Go to Settings → API
 *   3. Copy "Project URL" and "anon/public" key
 *   4. Replace the two values below
 */

const SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_KEY = 'YOUR_PUBLIC_ANON_KEY';  // safe to expose — it's public

// ── BASE FETCH ────────────────────────────────────────────

async function sbFetch(path, options = {}) {
  const url = `${SUPABASE_URL}/rest/v1/${path}`;
  const headers = {
    'apikey': SUPABASE_KEY,
    'Authorization': `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation',
    ...options.headers
  };
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(`Supabase error: ${err.message || err.hint || res.statusText}`);
  }
  // 204 No Content (DELETE, some INSERTs)
  if (res.status === 204) return null;
  return res.json();
}


// ── PUBLIC API ────────────────────────────────────────────

const DL = {

  /**
   * GET all counties with scores
   * Used by: DL Dashboard map + table
   */
  async counties() {
    return sbFetch('counties?select=*&order=retaliation.desc');
  },

  /**
   * GET one county by slug
   * e.g. DL.county('mecklenburg')
   */
  async county(slug) {
    const rows = await sbFetch(`counties?slug=eq.${slug}&select=*`);
    return rows[0] || null;
  },

  /**
   * GET county summary (includes report counts)
   * Uses the view created in schema
   */
  async countySummary() {
    return sbFetch('county_summary?select=*&order=retaliation.desc');
  },

  /**
   * GET active alerts for dashboard sidebar
   */
  async alerts(limit = 6) {
    return sbFetch(`alerts?is_active=eq.true&order=created_at.desc&limit=${limit}`);
  },

  /**
   * GET alerts filtered by county
   */
  async alertsByCounty(slug) {
    return sbFetch(`alerts?county=eq.${slug}&is_active=eq.true&order=created_at.desc`);
  },

  /**
   * GET public reports (verified, no contact info)
   */
  async reports({ county, type, limit = 50 } = {}) {
    let path = `public_reports?select=*&order=created_at.desc&limit=${limit}`;
    if (county) path += `&county=eq.${county}`;
    if (type)   path += `&report_type=eq.${type}`;
    return sbFetch(path);
  },

  /**
   * GET properties with accountability scores
   */
  async properties({ county, limit = 20 } = {}) {
    let path = `properties?select=*&order=accountability_score.desc&limit=${limit}`;
    if (county) path += `&county=eq.${county}`;
    return sbFetch(path);
  },

  /**
   * SEARCH properties by address or landlord name
   */
  async searchProperties(query) {
    const q = encodeURIComponent(query.toLowerCase());
    return sbFetch(
      `properties?or=(address.ilike.%25${q}%25,landlord_name.ilike.%25${q}%25,landlord_entity.ilike.%25${q}%25)&order=accountability_score.desc&limit=20`
    );
  },

  /**
   * GET violation timeline for a property
   */
  async propertyReports(propertyAddress) {
    const addr = encodeURIComponent(propertyAddress);
    return sbFetch(
      `reports?property_address=ilike.%25${addr}%25&status=in.(verified,resolved)&order=date_occurred.desc`
    );
  },

  /**
   * SUBMIT a violation/retaliation report (from landlord tool)
   * Returns the created record
   */
  async submitReport(reportData) {
    return sbFetch('reports', {
      method: 'POST',
      body: JSON.stringify({
        county:           reportData.county,
        city:             reportData.city,
        report_type:      reportData.type,
        severity:         reportData.severity,
        description:      reportData.description,
        conditions:       reportData.conditions,
        date_occurred:    reportData.date,
        property_address: reportData.address,
        landlord_name:    reportData.landlord,
        retaliation_type: reportData.retaliationType,
        wants_followup:   !!reportData.email,
        contact_email:    reportData.email || null,
        consent_to_share: reportData.consentToShare || false,
        status:           'submitted'
      })
    });
  },

  /**
   * SUBMIT a full 7-step check-in form
   */
  async submitCheckin(checkinData) {
    return sbFetch('checkins', {
      method: 'POST',
      body: JSON.stringify(checkinData)
    });
  },

  /**
   * GET dashboard stats (total reports, violations, etc.)
   * Returns computed totals for the "This Month" stats panel
   */
  async dashboardStats() {
    // Parallel requests
    const [checkins, reports, properties, resolved] = await Promise.all([
      sbFetch('checkins?select=id&created_at=gte.' + thisMonth()),
      sbFetch('reports?select=id&created_at=gte.' + thisMonth()),
      sbFetch('properties?select=id&is_flagged=eq.true'),
      sbFetch('reports?select=id&status=eq.resolved&created_at=gte.' + thisYear()),
    ]);
    return {
      checkins:   checkins.length,
      reports:    reports.length,
      flagged:    properties.length,
      resolved:   resolved.length,
    };
  },
};


// ── HELPERS ───────────────────────────────────────────────

function thisMonth() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
}

function thisYear() {
  return new Date(new Date().getFullYear(), 0, 1).toISOString();
}


// ── ERROR DISPLAY ─────────────────────────────────────────
// Graceful fallback when Supabase is unreachable

function dlShowError(container, message) {
  if (!container) return;
  container.innerHTML = `
    <div style="padding:1.5rem;background:#fff3f0;border:1.5px solid rgba(232,93,26,.3);
      border-radius:12px;font-family:'DM Sans',sans-serif;font-size:.82rem;color:#2d1a4a">
      <strong>⚠ Could not load live data.</strong><br>
      ${message || 'Check your Supabase connection or try again shortly.'}
    </div>`;
}

const API_URL = "https://iiuohxzmxtozflqdkieo.supabase.co/rest/v1";

const headers = {
  apikey: "sb_publishable_NDNauUIxIfIVN7Ill5Ni2A_PfdFfMlt",
  Authorization: "Bearer sb_publishable_NDNauUIxIfIVN7Ill5Ni2A_PfdFfMlt",
  "Content-Type": "application/json"
};

window.DL = {
  async counties() {
    const res = await fetch(`${API_URL}/counties`, { headers });
    if (!res.ok) throw new Error("Failed to fetch counties");
    return res.json();
  },

  async submitReport(data) {
    const res = await fetch(`${API_URL}/reports`, {
      method: "POST",
      headers,
      body: JSON.stringify(data)
    });

    if (!res.ok) throw new Error("Failed to submit report");
    return res.json();
  }
};

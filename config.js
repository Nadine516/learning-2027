// The only file you edit before publishing.
// Both values are on Supabase > Project Settings > API (or "API Keys").
// The key here is the PUBLIC one ("anon" / "publishable"). Never paste the secret / service_role key.
window.SURVEY_CONFIG = {
  SUPABASE_URL: "https://zannxksnxpcdvarzkmsd.supabase.co",        // looks like https://abcdefgh.supabase.co
  SUPABASE_KEY: "sb_publishable_d3DE0PxMMGG0O_Zc7edX8g_s-JZqO8k",

  // Shown on the first screen. The database enforces the same date (see supabase/setup.sql).
  CLOSES_AT: "2027-01-11T00:00:00+02:00",              // the first moment the survey is closed (Cairo time)
  CLOSES_LABEL: "10 January 2027",

  // Leave empty to use the address the site is published at. Used for the QR code.
  SURVEY_URL: ""
};

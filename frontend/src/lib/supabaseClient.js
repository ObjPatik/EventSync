/**
 * Hardening Notice (Security & External Integration Resilience):
 * Direct Supabase API keys and client-side database calls have been removed from the React frontend.
 * All external integrations (SendGrid & Supabase) are now invoked strictly from the Spring Boot backend
 * using server-side environment variables, connect/read timeouts, and graceful fallbacks.
 */
export const getSupabaseConfig = () => ({
  url: '',
  key: '',
  isConfigured: false
});

export const getSupabaseClient = () => null;

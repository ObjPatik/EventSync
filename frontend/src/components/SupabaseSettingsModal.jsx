import React, { useEffect, useState } from 'react';
import { X, Server, ShieldCheck, AlertTriangle, RefreshCw, CheckCircle2 } from 'lucide-react';

/**
 * Backend-Only External Integrations Status Modal.
 * Displays live SendGrid & Supabase health fetched from GET /api/integrations/status
 * without storing or exposing any external API keys in the browser.
 */
export default function SupabaseSettingsModal({ onClose, apiBaseUrl, token, user }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusData, setStatusData] = useState(null);

  const fetchStatus = async () => {
    if (!token || !user || user.role !== 'organizer') {
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${apiBaseUrl}/integrations/status`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || 'Unable to check backend integration status.');
      } else {
        setStatusData(data);
      }
    } catch {
      setError('Backend API is unreachable. External integrations are protected behind the server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  return (
    <div className="modal-overlay">
      <div className="modal-content bg-slate-900 border border-slate-750 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          aria-label="Close integrations modal"
          className="absolute top-4 right-4 p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
            <Server className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Backend External Integrations</h2>
            <p className="text-xs text-slate-400">API keys are kept strictly in backend environment variables.</p>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/30 text-xs text-emerald-200 flex items-start gap-2.5 mb-4">
          <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
          <span>
            For security, browser-side API keys have been disabled. SendGrid and Supabase calls are executed only on the Spring Boot backend with enforced connect/read timeouts and graceful fallbacks.
          </span>
        </div>

        {(!user || user.role !== 'organizer') && (
          <p className="text-xs text-slate-400 bg-slate-950 p-4 rounded-xl border border-slate-800">
            Sign in as an <strong>Organizer</strong> to inspect live SendGrid &amp; Supabase integration health diagnostics.
          </p>
        )}

        {user && user.role === 'organizer' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Live Backend Diagnostics</span>
              <button
                onClick={fetchStatus}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 border border-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{loading ? 'Checking...' : 'Refresh'}</span>
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {statusData?.integrations?.map(item => (
              <div key={item.provider} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-sm">{item.provider}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    item.reachable
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}>
                    {item.status}
                  </span>
                </div>
                <p className="text-slate-400">{item.message}</p>
                <div className="text-[11px] text-slate-500 flex items-center gap-3 pt-1">
                  <span>Connect Timeout: <strong>{item.connectTimeoutMs}ms</strong></span>
                  <span>Read Timeout: <strong>{item.readTimeoutMs}ms</strong></span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>Close</span>
          </button>
        </div>
      </div>
    </div>
  );
}

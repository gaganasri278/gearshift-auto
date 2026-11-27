import React, { useState, useEffect } from 'react';
import { checkBackendHealth } from '../../services/api';
import { Activity, CheckCircle2, AlertTriangle, RefreshCw, Database, Server, Clock } from 'lucide-react';

export default function ApiHealthBanner() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHealth = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await checkBackendHealth();
      setHealth(data);
    } catch (err) {
      setError(err.message || 'Failed to connect to Flask API server');
      setHealth(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHealth();
  }, []);

  return (
    <div className="w-full rounded-xl bg-slate-800/80 border border-slate-700/80 p-5 shadow-lg shadow-black/20">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-700/60">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${error ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'}`}>
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              REST API Connectivity & Health Monitor
              {health && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Online ({health.latencyMs}ms)
                </span>
              )}
              {error && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" /> Disconnected
                </span>
              )}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Live HTTP GET verification targeting <code className="text-brand-300 bg-slate-900/80 px-1.5 py-0.5 rounded text-[11px]">/api/v1/health</code>
            </p>
          </div>
        </div>

        <button
          onClick={fetchHealth}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-xs font-medium text-slate-200 transition border border-slate-600"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Checking...' : 'Re-verify API'}
        </button>
      </div>

      {/* Details Grid */}
      {health && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 mt-4">
          <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <Server className="w-3.5 h-3.5 text-brand-400" />
              <span>Backend Service</span>
            </div>
            <div className="text-sm font-semibold text-slate-200 truncate">{health.service}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Version {health.version}</div>
          </div>

          <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <Database className="w-3.5 h-3.5 text-brand-400" />
              <span>Target Database</span>
            </div>
            <div className="text-sm font-semibold text-slate-200 truncate">{health.database_target}</div>
            <div className="text-[10px] text-emerald-400 mt-0.5">PyMySQL Engine Enabled</div>
          </div>

          <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <Clock className="w-3.5 h-3.5 text-brand-400" />
              <span>Server Response</span>
            </div>
            <div className="text-sm font-semibold text-emerald-400">HTTP 200 OK</div>
            <div className="text-[10px] text-slate-500 mt-0.5">Latency: {health.latencyMs} ms</div>
          </div>

          <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
              <Activity className="w-3.5 h-3.5 text-brand-400" />
              <span>Environment</span>
            </div>
            <div className="text-sm font-semibold text-slate-200 capitalize">{health.environment}</div>
            <div className="text-[10px] text-slate-500 mt-0.5">CORS Configured</div>
          </div>
        </div>
      )}

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-rose-950/40 border border-rose-900/60 text-xs text-rose-300">
          <div className="font-semibold flex items-center gap-1.5 mb-1 text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            Connection Error
          </div>
          <p>{error}</p>
          <p className="text-[11px] text-rose-400/80 mt-1">
            Ensure Flask backend is running on <code>http://localhost:5000</code> with CORS enabled.
          </p>
        </div>
      )}
    </div>
  );
}

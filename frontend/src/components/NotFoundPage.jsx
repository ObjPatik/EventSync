import React from 'react';
import { AlertTriangle, ArrowLeft, Compass } from 'lucide-react';

export default function NotFoundPage({ attemptedPath, onGoHome }) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="glass-panel max-w-lg w-full rounded-3xl border border-slate-800 p-8 sm:p-10 text-center shadow-2xl">
        <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8 text-rose-400" />
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-xs font-mono text-slate-300 mb-4">
          <span>HTTP 404</span>
          <span>•</span>
          <span>Route Not Found</span>
        </div>
        <h1 className="text-3xl font-black text-white tracking-tight mb-3">
          Page Not Found
        </h1>
        <p className="text-sm text-slate-400 mb-6 leading-relaxed">
          The page <code className="text-indigo-300 bg-slate-900 px-1.5 py-0.5 rounded">{attemptedPath || '/unknown'}</code> does not exist or may have been moved.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            onClick={onGoHome}
            className="btn-primary w-full sm:w-auto px-6 py-2.5 text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Event Discovery</span>
          </button>
          <button
            onClick={() => window.history.back()}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold border border-slate-700 inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Compass className="w-4 h-4" />
            <span>Go Back</span>
          </button>
        </div>
      </div>
    </div>
  );
}

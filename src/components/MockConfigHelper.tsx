import { isConfigReady } from '../lib/firebase';
import { AlertCircle, CheckCircle, Database } from 'lucide-react';

export function MockConfigHelper() {
  if (isConfigReady) {
    return null;
  }

  return (
    <div className="bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-slate-900 px-4 py-3 shadow-lg flex flex-col md:flex-row items-center justify-between gap-4 font-sans text-sm animate-pulse-slow">
      <div className="flex items-center gap-3">
        <div className="bg-white p-2 rounded-full shadow-inner animate-bounce">
          <Database className="w-5 h-5 text-amber-600" />
        </div>
        <div>
          <span className="font-bold flex items-center gap-1.5 font-display text-base">
            <AlertCircle className="w-4 h-4 text-slate-900 inline" />
            Sandbox Simulator Active!
          </span>
          <p className="opacity-90 max-w-xl text-xs md:text-sm mt-0.5 font-sans leading-relaxed">
            P2P sync is currently simulated locally. For full real-time database capabilities, ensure you complete the <b>Firebase Setup</b> in the AI Studio editor interface and restart your container!
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <span className="px-3 py-1 bg-slate-900 text-white font-mono text-xs font-semibold rounded-full uppercase tracking-wider flex items-center gap-1">
          <CheckCircle className="w-3.5 h-3.5 text-yellow-400" />
          Interactive Demo Ready
        </span>
      </div>
    </div>
  );
}

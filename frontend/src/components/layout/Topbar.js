'use client';
import { useAppStore } from '../../store';
import { formatRelativeTime } from '../../lib/utils';

const ENVS = ['dev', 'staging', 'prod'];

export function Topbar({ title, actions }) {
  const { environment, setEnvironment, activeAlerts, notifications, markNotificationsRead } = useAppStore();
  const unread = notifications.filter(n => !n.read).length;

  return (
    <header className="h-14 bg-white border-b border-gray-100 px-6 flex items-center gap-4 flex-shrink-0 sticky top-0 z-10">
      <h1 className="text-[15px] font-semibold flex-1">{title}</h1>

      {/* Environment switcher */}
      <div className="flex gap-1 bg-gray-100 rounded-full p-0.5">
        {ENVS.map(env => (
          <button
            key={env}
            onClick={() => setEnvironment(env)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all capitalize ${
              environment === env
                ? 'bg-[#1a1a2e] text-[#7eb8f7] shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {env}
          </button>
        ))}
      </div>

      {/* Live indicator */}
      <div className="flex items-center gap-1.5 text-xs text-gray-500">
        <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse-slow" />
        Live
      </div>

      {/* Actions slot */}
      {actions}

      {/* Alerts bell */}
      {activeAlerts.length > 0 && (
        <div className="relative">
          <button className="w-8 h-8 rounded-md border border-gray-200 hover:bg-gray-50 flex items-center justify-center text-gray-500 text-base transition-colors">
            🔔
          </button>
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] flex items-center justify-center font-medium">
            {activeAlerts.length > 9 ? '9+' : activeAlerts.length}
          </span>
        </div>
      )}
    </header>
  );
}

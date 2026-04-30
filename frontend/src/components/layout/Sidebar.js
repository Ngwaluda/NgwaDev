'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuthStore, useAppStore } from '../../store';
import { cn } from '../../lib/utils';

const NAV = [
  { section: 'Monitoring', items: [
    { href: '/',           label: 'Overview',     icon: '◉' },
    { href: '/services',   label: 'Services',     icon: '⬡' },
    { href: '/alerts',     label: 'Alerts',       icon: '🔔', badge: 'alerts' },
  ]},
  { section: 'Deployments', items: [
    { href: '/deployments', label: 'Pipelines',   icon: '🚀' },
    { href: '/logs',        label: 'Log Explorer', icon: '📋' },
  ]},
  { section: 'Intelligence', items: [
    { href: '/analysis',   label: 'AI Analysis',  icon: '🤖' },
  ]},
  { section: 'Platform', items: [
    { href: '/settings',   label: 'Settings',     icon: '⚙' },
  ]},
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout } = useAuthStore();
  const { activeAlerts } = useAppStore();

  const initials = user?.email?.slice(0, 2).toUpperCase() ?? 'U';

  return (
    <aside className="w-[220px] min-w-[220px] bg-white border-r border-gray-100 flex flex-col h-screen sticky top-0">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-gray-100">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#1a1a2e] flex items-center justify-center">
            <span className="text-[#7eb8f7] text-sm font-medium">D</span>
          </div>
          <div>
            <div className="text-[15px] font-semibold tracking-tight">Denison</div>
            <div className="text-[10px] text-gray-400 mt-0.5">Observability Platform</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 overflow-y-auto space-y-5">
        {NAV.map(({ section, items }) => (
          <div key={section}>
            <p className="px-2 mb-1 text-[10px] font-semibold text-gray-400 uppercase tracking-widest">{section}</p>
            <ul className="space-y-0.5">
              {items.map(({ href, label, icon, badge }) => {
                const active = pathname === href || (href !== '/' && pathname.startsWith(href));
                const badgeCount = badge === 'alerts' ? activeAlerts.filter(a => a.severity === 'critical').length : 0;
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      className={cn(
                        'flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] transition-all',
                        active
                          ? 'bg-blue-50 text-blue-700 font-medium'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900',
                      )}
                    >
                      <span className="text-base w-4 text-center">{icon}</span>
                      <span className="flex-1">{label}</span>
                      {badgeCount > 0 && (
                        <span className="bg-red-500 text-white text-[10px] px-1.5 py-0.5 rounded-full leading-none">
                          {badgeCount}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div className="px-4 py-3 border-t border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center text-white text-[11px] font-medium flex-shrink-0">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[12px] font-medium truncate">{user?.email}</div>
            <div className="text-[11px] text-gray-400 capitalize">{user?.role}</div>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="text-gray-400 hover:text-gray-700 text-base transition-colors"
          >↪</button>
        </div>
      </div>
    </aside>
  );
}

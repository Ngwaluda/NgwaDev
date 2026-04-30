'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/layout/AppShell';
import { Topbar } from '../../components/layout/Topbar';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { PageLoading, EmptyState, MetricCard } from '../../components/shared';
import { useServices } from '../../hooks/useApi';
import { useAppStore } from '../../store';
import { formatRelativeTime } from '../../lib/utils';

export default function ServicesPage() {
  const { environment, liveMetrics } = useAppStore();
  const { data: services = [], isLoading } = useServices(environment);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const filtered = services.filter(s => {
    const matchSearch = s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.team?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const healthy   = services.filter(s => s.status === 'healthy').length;
  const degraded  = services.filter(s => s.status === 'degraded').length;
  const unhealthy = services.filter(s => s.status === 'unhealthy').length;

  return (
    <AppShell>
      <Topbar title="Services" />
      <div className="flex-1 overflow-y-auto p-6 space-y-5">

        <div className="grid grid-cols-4 gap-4">
          <MetricCard label="Total"     value={services.length} sub="across all teams" />
          <MetricCard label="Healthy"   value={healthy}   trend="up"   sub="nominal" />
          <MetricCard label="Degraded"  value={degraded}  trend={degraded > 0 ? 'down' : 'neutral'} sub="needs attention" />
          <MetricCard label="Unhealthy" value={unhealthy} trend={unhealthy > 0 ? 'down' : 'neutral'} sub="critical" />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="Search services or teams…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="flex-1 max-w-xs border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
          />
          {['all','healthy','degraded','unhealthy'].map(s => (
            <button key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                statusFilter === s ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >{s}</button>
          ))}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left">
                <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Service</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Team</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Environment</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">CPU</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Memory</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Error Rate</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading && (
                <tr><td colSpan={7} className="py-12 text-center"><PageLoading /></td></tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr><td colSpan={7} className="py-12 text-center">
                  <EmptyState icon="⬡" title="No services found" description="Try a different search or status filter." />
                </td></tr>
              )}
              {filtered.map(svc => {
                const live = liveMetrics[svc.id];
                return (
                  <tr key={svc.id} className="hover:bg-gray-50 transition-colors cursor-pointer"
                    onClick={() => window.location.href = `/services/${svc.id}`}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 dot-${svc.status}`} />
                        <span className="font-medium">{svc.name}</span>
                      </div>
                      <div className="text-xs text-gray-400 mt-0.5 ml-4.5">{svc.namespace}</div>
                    </td>
                    <td className="px-4 py-3.5 text-gray-500 text-xs">{svc.team || '—'}</td>
                    <td className="px-4 py-3.5">
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full capitalize">{svc.environment}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-700">
                      {live?.cpu_usage != null ? `${live.cpu_usage.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-700">
                      {live?.memory_usage != null ? `${live.memory_usage.toFixed(1)}%` : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-gray-700">
                      {live?.error_rate != null ? `${live.error_rate.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3.5"><StatusBadge status={svc.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

'use client';
import { useState } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/layout/AppShell';
import { Topbar } from '../../components/layout/Topbar';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { PageLoading, EmptyState, MetricCard } from '../../components/shared';
import { useDeployments } from '../../hooks/useApi';
import { formatRelativeTime, formatDuration, truncate } from '../../lib/utils';

const STATUS_FILTERS = ['all','success','failed','running','pending','rolled_back'];

export default function DeploymentsPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');

  const { data: deployments = [], isLoading } = useDeployments({
    status: statusFilter === 'all' ? undefined : statusFilter,
    limit: 50,
  });

  const filtered = deployments.filter(d =>
    d.service_name?.toLowerCase().includes(search.toLowerCase()) ||
    d.version?.toLowerCase().includes(search.toLowerCase()) ||
    d.branch?.toLowerCase().includes(search.toLowerCase())
  );

  const total    = deployments.length;
  const success  = deployments.filter(d => d.status === 'success').length;
  const failed   = deployments.filter(d => d.status === 'failed').length;
  const running  = deployments.filter(d => d.status === 'running').length;
  const rate     = total > 0 ? ((success / total) * 100).toFixed(0) : 0;

  return (
    <AppShell>
      <Topbar title="Deployments" />
      <div className="flex-1 overflow-y-auto p-6 space-y-5">

        <div className="grid grid-cols-4 gap-4">
          <MetricCard label="Total" value={total} sub="in current view" />
          <MetricCard label="Success rate" value={`${rate}%`} trend={rate >= 80 ? 'up' : 'down'} sub={`${success} succeeded`} />
          <MetricCard label="Failed" value={failed} trend={failed > 0 ? 'down' : 'neutral'} sub="need attention" />
          <MetricCard label="In progress" value={running} trend="neutral" sub="currently running" />
        </div>

        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="Search service, version, branch…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="flex-1 max-w-sm border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
          />
          <div className="flex gap-1">
            {STATUS_FILTERS.map(s => (
              <button key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  statusFilter === s ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'
                }`}
              >{s.replace('_', ' ')}</button>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-left">
                <th className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Service / Version</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Branch</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Triggered by</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Started</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Duration</th>
                <th className="px-4 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {isLoading && <tr><td colSpan={6} className="py-12 text-center"><PageLoading /></td></tr>}
              {!isLoading && filtered.length === 0 && (
                <tr><td colSpan={6} className="py-12">
                  <EmptyState icon="🚀" title="No deployments found" description="Try a different filter or trigger a new deployment." />
                </td></tr>
              )}
              {filtered.map(dep => (
                <tr key={dep.id}
                  onClick={() => window.location.href = `/deployments/${dep.id}`}
                  className="hover:bg-gray-50 transition-colors cursor-pointer">
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-sm">{dep.service_name}</div>
                    <div className="text-xs text-gray-400 font-mono mt-0.5">{dep.version}</div>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-gray-500 font-mono">{truncate(dep.branch || 'main', 28)}</td>
                  <td className="px-4 py-3.5 text-xs text-gray-500">{dep.triggered_by || '—'}</td>
                  <td className="px-4 py-3.5 text-xs text-gray-500">{formatRelativeTime(dep.started_at)}</td>
                  <td className="px-4 py-3.5 text-xs text-gray-500">{formatDuration(dep.duration_ms)}</td>
                  <td className="px-4 py-3.5"><StatusBadge status={dep.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

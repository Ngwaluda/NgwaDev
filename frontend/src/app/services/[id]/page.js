'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '../../../components/layout/AppShell';
import { Topbar } from '../../../components/layout/Topbar';
import { StatusBadge } from '../../../components/shared/StatusBadge';
import { MetricCard, PageLoading, EmptyState } from '../../../components/shared';
import { MetricsLineChart } from '../../../components/charts/MetricsChart';
import { useService, useServiceMetrics, useDeployments, useLogs } from '../../../hooks/useApi';
import { useAppStore } from '../../../store';
import { formatRelativeTime, truncate } from '../../../lib/utils';
import Link from 'next/link';

const METRIC_TABS = [
  { key: 'cpu_usage',    label: 'CPU',     color: '#3b82f6' },
  { key: 'memory_usage', label: 'Memory',  color: '#10b981' },
  { key: 'request_rate', label: 'Req/s',   color: '#8b5cf6' },
  { key: 'error_rate',   label: 'Errors',  color: '#ef4444' },
  { key: 'latency_p95',  label: 'Latency', color: '#f59e0b' },
];

const LOG_LEVELS = ['all','debug','info','warn','error','fatal'];
const LEVEL_COLORS = { debug:'text-gray-400', info:'text-blue-600', warn:'text-yellow-600', error:'text-red-600', fatal:'text-red-900' };

export default function ServiceDetailPage() {
  const { id } = useParams();
  const { liveMetrics } = useAppStore();
  const [activeMetric, setActiveMetric] = useState('cpu_usage');
  const [logLevel, setLogLevel] = useState('all');

  const { data: service, isLoading: loadingSvc } = useService(id);
  const { data: metrics = [], isLoading: loadingMetrics } = useServiceMetrics(id, activeMetric, 60);
  const { data: deployments = [] } = useDeployments({ serviceId: id, limit: 10 });
  const { data: logs = [], isLoading: loadingLogs } = useLogs({
    serviceId: id,
    level: logLevel === 'all' ? undefined : logLevel,
    limit: 100,
  });

  const live = liveMetrics[id];

  if (loadingSvc) return <AppShell><PageLoading /></AppShell>;
  if (!service) return <AppShell><div className="p-8 text-gray-500">Service not found.</div></AppShell>;

  // Shape metrics for chart
  const chartData = metrics.map(m => ({ recorded_at: m.recorded_at, value: parseFloat(m.value) }));
  const activeCfg = METRIC_TABS.find(t => t.key === activeMetric);

  return (
    <AppShell>
      <Topbar title={service.name} />
      <div className="flex-1 overflow-y-auto p-6 space-y-5">

        {/* Header */}
        <div className="bg-white rounded-xl border border-gray-100 p-5 flex items-start gap-5">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-1">
              <span className={`w-3 h-3 rounded-full dot-${service.status}`} />
              <h2 className="text-lg font-semibold">{service.name}</h2>
              <StatusBadge status={service.status} />
            </div>
            <p className="text-sm text-gray-500">{service.description || 'No description provided.'}</p>
            <div className="flex items-center gap-4 mt-3 text-xs text-gray-400">
              <span>Team: <span className="text-gray-700">{service.team || '—'}</span></span>
              <span>Cluster: <span className="text-gray-700">{service.cluster}</span></span>
              <span>Namespace: <span className="text-gray-700">{service.namespace}</span></span>
              <span>Env: <span className="text-gray-700 capitalize">{service.environment}</span></span>
            </div>
          </div>
        </div>

        {/* Live metrics */}
        <div className="grid grid-cols-5 gap-3">
          {METRIC_TABS.map(({ key, label }) => {
            const val = live?.[key];
            return (
              <MetricCard key={key} label={label}
                value={val != null ? `${val.toFixed(1)}${key.includes('rate') ? '%' : key === 'latency_p95' ? 'ms' : '%'}` : '—'}
              />
            );
          })}
        </div>

        {/* Metrics chart */}
        <div className="bg-white rounded-xl border border-gray-100">
          <div className="flex items-center gap-2 px-5 py-3 border-b border-gray-50">
            {METRIC_TABS.map(t => (
              <button key={t.key}
                onClick={() => setActiveMetric(t.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  activeMetric === t.key ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-100'
                }`}
              >{t.label}</button>
            ))}
          </div>
          <div className="p-5">
            {loadingMetrics
              ? <div className="h-52 flex items-center justify-center"><PageLoading /></div>
              : <MetricsLineChart data={chartData} metrics={[activeMetric]} height={200} />
            }
          </div>
        </div>

        {/* Bottom row: Deployments + Logs */}
        <div className="grid grid-cols-2 gap-5">
          {/* Deployments */}
          <div className="bg-white rounded-xl border border-gray-100">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
              <h3 className="text-sm font-semibold">Deployments</h3>
              <Link href={`/deployments?serviceId=${id}`} className="text-xs text-blue-600 hover:underline">View all →</Link>
            </div>
            <div className="divide-y divide-gray-50">
              {deployments.length === 0 && <EmptyState icon="🚀" title="No deployments" />}
              {deployments.slice(0, 6).map(d => (
                <Link key={d.id} href={`/deployments/${d.id}`}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium">{d.version}</div>
                    <div className="text-[11px] text-gray-400">{truncate(d.branch || 'main', 24)} · {formatRelativeTime(d.started_at)}</div>
                  </div>
                  <StatusBadge status={d.status} />
                </Link>
              ))}
            </div>
          </div>

          {/* Logs */}
          <div className="bg-white rounded-xl border border-gray-100 flex flex-col">
            <div className="flex items-center justify-between px-5 py-3 border-b border-gray-50 flex-shrink-0">
              <h3 className="text-sm font-semibold">Recent Logs</h3>
              <div className="flex gap-1">
                {LOG_LEVELS.map(l => (
                  <button key={l}
                    onClick={() => setLogLevel(l)}
                    className={`px-2 py-0.5 rounded text-[11px] capitalize transition-colors ${
                      logLevel === l ? 'bg-gray-800 text-white' : 'text-gray-400 hover:bg-gray-100'
                    }`}>{l}</button>
                ))}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-1 max-h-72">
              {loadingLogs && <PageLoading />}
              {!loadingLogs && logs.length === 0 && <EmptyState icon="📋" title="No logs" />}
              {logs.map(log => (
                <div key={log.id} className="flex items-start gap-2 leading-relaxed">
                  <span className="text-gray-300 flex-shrink-0 text-[10px] mt-0.5">
                    {log.logged_at ? new Date(log.logged_at).toLocaleTimeString() : ''}
                  </span>
                  <span className={`flex-shrink-0 w-10 font-semibold uppercase text-[10px] ${LEVEL_COLORS[log.level]}`}>
                    {log.level}
                  </span>
                  <span className="text-gray-700 break-all">{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

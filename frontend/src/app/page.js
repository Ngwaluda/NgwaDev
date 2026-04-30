'use client';
import { AppShell } from '../components/layout/AppShell';
import { Topbar } from '../components/layout/Topbar';
import { MetricCard, PageLoading, EmptyState } from '../components/shared';
import { StatusBadge } from '../components/shared/StatusBadge';
import { MultiMetricChart } from '../components/charts/MetricsChart';
import { PipelineSteps } from '../components/charts/PipelineSteps';
import { useServices, useDeployments, useAlertEvents } from '../hooks/useApi';
import { useAppStore } from '../store';
import { formatRelativeTime, formatDuration, truncate } from '../lib/utils';
import Link from 'next/link';
import { format } from 'date-fns';

// Generate mock multi-series chart data for demo
function generateChartData() {
  return Array.from({ length: 20 }, (_, i) => {
    const t = new Date(Date.now() - (19 - i) * 90_000);
    return {
      time: format(t, 'HH:mm'),
      cpu_usage:    20 + Math.random() * 50,
      memory_usage: 30 + Math.random() * 40,
      error_rate:   Math.random() * 3,
    };
  });
}

const CHART_DATA = generateChartData();

export default function DashboardPage() {
  const { environment, liveMetrics, activeAlerts } = useAppStore();
  const { data: services = [], isLoading: loadingSvcs } = useServices(environment);
  const { data: deployments = [], isLoading: loadingDeps } = useDeployments({ limit: 5 });
  const { data: firingAlerts = [] } = useAlertEvents('firing');

  const healthy   = services.filter(s => s.status === 'healthy').length;
  const degraded  = services.filter(s => s.status === 'degraded').length;
  const unhealthy = services.filter(s => s.status === 'unhealthy').length;

  const deploymentsToday = deployments.filter(d =>
    d.started_at && new Date(d.started_at).toDateString() === new Date().toDateString()
  );
  const successToday = deploymentsToday.filter(d => d.status === 'success').length;

  const criticalAlerts = firingAlerts.filter(a => a.severity === 'critical');

  return (
    <AppShell>
      <Topbar title="Overview" />

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Stat grid */}
        <div className="grid grid-cols-4 gap-4">
          <MetricCard label="Services" value={services.length}
            sub={`${healthy} healthy`} trend={unhealthy > 0 ? 'down' : 'up'} />
          <MetricCard label="Degraded / Down" value={`${degraded + unhealthy}`}
            sub={unhealthy > 0 ? `${unhealthy} critical` : 'All stable'} trend={unhealthy > 0 ? 'down' : 'neutral'} />
          <MetricCard label="Active Alerts" value={firingAlerts.length}
            sub={`${criticalAlerts.length} critical`} trend={criticalAlerts.length > 0 ? 'down' : 'neutral'} />
          <MetricCard label="Deployments today" value={deploymentsToday.length}
            sub={`${successToday} successful`} trend={successToday === deploymentsToday.length ? 'up' : 'neutral'} />
        </div>

        {/* Main row */}
        <div className="grid grid-cols-5 gap-5">
          {/* Service health (3/5) */}
          <div className="col-span-3 bg-white rounded-xl border border-gray-100">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
              <h2 className="text-sm font-semibold">Service Health</h2>
              <Link href="/services" className="text-xs text-blue-600 hover:underline">View all →</Link>
            </div>
            <div className="divide-y divide-gray-50">
              {loadingSvcs && <div className="p-8 flex justify-center"><PageLoading /></div>}
              {!loadingSvcs && services.length === 0 && (
                <EmptyState icon="⬡" title="No services" description="Add services via the API or settings." />
              )}
              {services.slice(0, 7).map(svc => {
                const live = liveMetrics[svc.id];
                const cpu = live?.cpu_usage ?? '—';
                const mem = live?.memory_usage ?? '—';
                return (
                  <Link key={svc.id} href={`/services/${svc.id}`}
                    className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
                    <span className={`w-2 h-2 rounded-full flex-shrink-0 dot-${svc.status}`} />
                    <span className="text-sm font-medium flex-1">{svc.name}</span>
                    <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">{svc.environment}</span>
                    <span className="text-xs text-gray-500 w-20 text-right">
                      {typeof cpu === 'number' ? `${cpu.toFixed(0)}% CPU` : '—'}
                    </span>
                    <span className="text-xs text-gray-500 w-20 text-right">
                      {typeof mem === 'number' ? `${mem.toFixed(0)}% Mem` : '—'}
                    </span>
                    <StatusBadge status={svc.status} />
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Alerts (2/5) */}
          <div className="col-span-2 bg-white rounded-xl border border-gray-100">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
              <h2 className="text-sm font-semibold">Active Alerts</h2>
              <Link href="/alerts" className="text-xs text-blue-600 hover:underline">View all →</Link>
            </div>
            <div className="p-3 space-y-2">
              {firingAlerts.length === 0 && (
                <EmptyState icon="✅" title="No active alerts" description="All systems nominal." />
              )}
              {firingAlerts.slice(0, 5).map(alert => (
                <div key={alert.id}
                  className={`p-3 rounded-lg border-l-4 ${
                    alert.severity === 'critical' ? 'bg-red-50 border-red-500' :
                    alert.severity === 'warning'  ? 'bg-yellow-50 border-yellow-500' :
                                                    'bg-blue-50 border-blue-500'
                  }`}>
                  <div className="text-xs font-semibold text-gray-800 leading-snug">{alert.rule_name}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{alert.service_name} · {formatRelativeTime(alert.triggered_at)}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Metrics chart + Recent deployments */}
        <div className="grid grid-cols-5 gap-5">
          <div className="col-span-3 bg-white rounded-xl border border-gray-100">
            <div className="px-5 py-4 border-b border-gray-50">
              <h2 className="text-sm font-semibold">Cluster Metrics — Last 30 min</h2>
            </div>
            <div className="p-5">
              <MultiMetricChart data={CHART_DATA} height={200} />
            </div>
          </div>

          <div className="col-span-2 bg-white rounded-xl border border-gray-100">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
              <h2 className="text-sm font-semibold">Recent Deployments</h2>
              <Link href="/deployments" className="text-xs text-blue-600 hover:underline">View all →</Link>
            </div>
            <div className="divide-y divide-gray-50">
              {loadingDeps && <PageLoading />}
              {deployments.slice(0, 5).map(dep => (
                <Link key={dep.id} href={`/deployments/${dep.id}`}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium truncate">{dep.service_name} {dep.version}</div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{truncate(dep.branch || 'main', 25)} · {formatRelativeTime(dep.started_at)}</div>
                  </div>
                  <StatusBadge status={dep.status} />
                </Link>
              ))}
              {!loadingDeps && deployments.length === 0 && (
                <EmptyState icon="🚀" title="No deployments yet" />
              )}
            </div>
          </div>
        </div>

        {/* Latest pipeline */}
        {deployments[0] && (
          <div className="bg-white rounded-xl border border-gray-100">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-50">
              <h2 className="text-sm font-semibold">Latest Pipeline — {deployments[0].service_name} {deployments[0].version}</h2>
              <StatusBadge status={deployments[0].status} />
            </div>
            <div className="px-5 py-4">
              <PipelineSteps deployment={deployments[0]} />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

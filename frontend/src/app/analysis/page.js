'use client';
import { AppShell } from '../../components/layout/AppShell';
import { Topbar } from '../../components/layout/Topbar';
import { PageLoading, EmptyState } from '../../components/shared';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { useDeployments } from '../../hooks/useApi';
import { formatRelativeTime } from '../../lib/utils';
import Link from 'next/link';

export default function AnalysisPage() {
  // Show failed deployments — these are the ones that have (or can get) AI analysis
  const { data: deployments = [], isLoading } = useDeployments({ status: 'failed', limit: 30 });

  return (
    <AppShell>
      <Topbar title="AI Analysis" />
      <div className="flex-1 overflow-y-auto p-6 space-y-5">

        <div className="bg-[#0f172a] rounded-xl p-5 text-slate-300 flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-blue-900/50 border border-blue-700/50 flex items-center justify-center flex-shrink-0 text-xl">🤖</div>
          <div>
            <h2 className="text-sm font-semibold text-blue-300 mb-1">AI Root Cause Analysis</h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Denison uses GPT-4o to analyse failure logs and surface plain-English root cause reports with step-by-step remediation guidance.
              Click any failed deployment below to view or request an analysis.
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold">Failed Deployments</h3>
            <span className="text-xs text-gray-400">{deployments.length} available for analysis</span>
          </div>

          {isLoading && <div className="py-12 flex justify-center"><PageLoading /></div>}
          {!isLoading && deployments.length === 0 && (
            <EmptyState icon="✅" title="No failed deployments" description="All recent deployments succeeded — nothing to analyse." />
          )}

          <div className="divide-y divide-gray-50">
            {deployments.map(dep => (
              <Link key={dep.id} href={`/deployments/${dep.id}`}
                className="flex items-center gap-4 px-5 py-4 hover:bg-gray-50 transition-colors group">
                <div className="w-8 h-8 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center text-sm flex-shrink-0">❌</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{dep.service_name}</span>
                    <span className="text-xs font-mono text-gray-400">{dep.version}</span>
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {dep.branch || 'main'} · Failed {formatRelativeTime(dep.started_at)}
                  </div>
                </div>
                <StatusBadge status={dep.status} />
                <span className="text-xs text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">
                  View analysis →
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { AppShell } from '../../../components/layout/AppShell';
import { Topbar } from '../../../components/layout/Topbar';
import { StatusBadge } from '../../../components/shared/StatusBadge';
import { PageLoading, Modal, ConfirmDialog } from '../../../components/shared';
import { PipelineSteps } from '../../../components/charts/PipelineSteps';
import { useDeployment, useAnalysis, useRequestAnalysis, useRollback, useLogs } from '../../../hooks/useApi';
import { formatRelativeTime, formatDuration } from '../../../lib/utils';

const LEVEL_COLORS = { debug:'text-gray-400', info:'text-blue-600', warn:'text-yellow-600', error:'text-red-600', fatal:'text-red-900 font-semibold' };

export default function DeploymentDetailPage() {
  const { id } = useParams();
  const [showRollbackConfirm, setShowRollbackConfirm] = useState(false);

  const { data: deployment, isLoading } = useDeployment(id);
  const { data: analysis }              = useAnalysis(id);
  const { data: logs = [] }             = useLogs({ deploymentId: id, limit: 200 });
  const requestAnalysis = useRequestAnalysis();
  const rollback        = useRollback();

  if (isLoading) return <AppShell><PageLoading /></AppShell>;
  if (!deployment) return <AppShell><div className="p-8 text-gray-500">Deployment not found.</div></AppShell>;

  const isFailed   = deployment.status === 'failed';
  const canRollback = ['failed', 'success'].includes(deployment.status);

  async function handleRollback() {
    await rollback.mutateAsync(id);
  }

  async function handleRequestAnalysis() {
    await requestAnalysis.mutateAsync(id);
  }

  return (
    <AppShell>
      <Topbar
        title={`${deployment.service_name} ${deployment.version}`}
        actions={
          canRollback && (
            <button
              onClick={() => setShowRollbackConfirm(true)}
              className="px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
            >↩ Rollback</button>
          )
        }
      />

      <div className="flex-1 overflow-y-auto p-6 space-y-5">

        {/* Meta */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <h2 className="text-base font-semibold">{deployment.service_name}</h2>
                <span className="font-mono text-sm text-gray-500">{deployment.version}</span>
                <StatusBadge status={deployment.status} />
              </div>
              {deployment.commit_message && (
                <p className="text-sm text-gray-600 mb-3">{deployment.commit_message}</p>
              )}
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-500">
                <span>Branch: <span className="text-gray-700 font-mono">{deployment.branch || '—'}</span></span>
                <span>Commit: <span className="text-gray-700 font-mono">{deployment.commit_sha?.slice(0,8) || '—'}</span></span>
                <span>Triggered by: <span className="text-gray-700">{deployment.triggered_by || '—'}</span></span>
                <span>Started: <span className="text-gray-700">{formatRelativeTime(deployment.started_at)}</span></span>
                <span>Duration: <span className="text-gray-700">{formatDuration(deployment.duration_ms)}</span></span>
              </div>
            </div>
            {deployment.pipeline_url && (
              <a href={deployment.pipeline_url} target="_blank" rel="noreferrer"
                className="text-xs text-blue-600 hover:underline flex-shrink-0">
                View pipeline →
              </a>
            )}
          </div>
        </div>

        {/* Pipeline stages */}
        <div className="bg-white rounded-xl border border-gray-100">
          <div className="px-5 py-4 border-b border-gray-50">
            <h3 className="text-sm font-semibold">Pipeline Stages</h3>
          </div>
          <div className="px-5 py-4">
            <PipelineSteps deployment={deployment} />
          </div>
        </div>

        {/* AI Analysis + Logs */}
        <div className="grid grid-cols-2 gap-5">

          {/* AI Analysis */}
          <div className="bg-[#0f172a] rounded-xl p-5 text-slate-300">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse-slow" />
                <span className="text-sm font-semibold text-blue-300">AI Root Cause Analysis</span>
              </div>
              {!analysis && isFailed && (
                <button
                  onClick={handleRequestAnalysis}
                  disabled={requestAnalysis.isPending}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-600 text-white text-xs font-medium rounded-lg transition-colors disabled:opacity-50"
                >
                  {requestAnalysis.isPending ? 'Analysing…' : '🤖 Analyse'}
                </button>
              )}
              {analysis && (
                <span className="text-[10px] text-slate-500 bg-slate-800 px-2 py-1 rounded-full">
                  {(analysis.confidence * 100).toFixed(0)}% confidence
                </span>
              )}
            </div>

            {!analysis && !isFailed && (
              <p className="text-slate-500 text-sm">Analysis is available for failed deployments.</p>
            )}
            {!analysis && isFailed && (
              <p className="text-slate-500 text-sm">Click "Analyse" to run AI root cause analysis on this deployment's logs.</p>
            )}
            {analysis && (
              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">Summary</p>
                  <p className="text-slate-200 leading-relaxed">{analysis.summary}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">Root Cause</p>
                  <p className="text-slate-300 leading-relaxed">{analysis.probable_cause}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">Recommended Action</p>
                  <p className="text-slate-300 leading-relaxed whitespace-pre-line">{analysis.recommended_action}</p>
                </div>
                {analysis.prevention && (
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-slate-500 mb-1">Prevention</p>
                    <p className="text-slate-400 leading-relaxed text-xs">{analysis.prevention}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Logs */}
          <div className="bg-white rounded-xl border border-gray-100 flex flex-col max-h-[480px]">
            <div className="px-5 py-4 border-b border-gray-50 flex-shrink-0">
              <h3 className="text-sm font-semibold">Deployment Logs</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-3 font-mono text-xs space-y-0.5">
              {logs.length === 0 && <p className="text-gray-400 p-4 text-center">No logs for this deployment.</p>}
              {logs.map(log => (
                <div key={log.id} className="flex items-start gap-2 leading-relaxed py-0.5 hover:bg-gray-50 px-1 rounded">
                  <span className="text-gray-300 flex-shrink-0 text-[10px] mt-0.5 w-16">
                    {log.logged_at ? new Date(log.logged_at).toLocaleTimeString() : ''}
                  </span>
                  <span className={`flex-shrink-0 w-10 font-bold text-[10px] uppercase ${LEVEL_COLORS[log.level] || ''}`}>
                    {log.level}
                  </span>
                  <span className="text-gray-700 break-all">{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={showRollbackConfirm}
        onClose={() => setShowRollbackConfirm(false)}
        onConfirm={handleRollback}
        title="Confirm rollback"
        description={`This will trigger a rollback deployment for ${deployment.service_name}. The service will be rolled back to the previous successful version.`}
        danger
      />
    </AppShell>
  );
}

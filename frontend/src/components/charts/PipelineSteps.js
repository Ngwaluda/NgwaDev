'use client';
import { cn } from '../../lib/utils';

const STAGE_STATUS = {
  success:  { cls: 'bg-green-50 text-green-800 border-green-200',  icon: '✓' },
  failed:   { cls: 'bg-red-50 text-red-800 border-red-200',        icon: '✗' },
  running:  { cls: 'bg-blue-50 text-blue-800 border-blue-200',     icon: '◎' },
  pending:  { cls: 'bg-gray-100 text-gray-500 border-gray-200',    icon: '○' },
  skipped:  { cls: 'bg-gray-50 text-gray-400 border-gray-100',     icon: '—' },
};

const DEFAULT_STAGES = [
  { name: 'Checkout', key: 'checkout' },
  { name: 'Install',  key: 'install' },
  { name: 'Lint',     key: 'lint' },
  { name: 'Test',     key: 'test' },
  { name: 'Build',    key: 'build' },
  { name: 'Scan',     key: 'scan' },
  { name: 'Push',     key: 'push' },
  { name: 'Deploy',   key: 'deploy' },
];

function inferStageStatuses(deploymentStatus) {
  // Infer pipeline stage states from overall deployment status
  const map = {
    success:    ['success','success','success','success','success','success','success','success'],
    failed:     ['success','success','success','success','success','failed','pending','pending'],
    running:    ['success','success','success','success','success','success','running','pending'],
    pending:    ['pending','pending','pending','pending','pending','pending','pending','pending'],
    rolled_back:['success','success','success','success','success','success','success','failed'],
    cancelled:  ['success','success','success','success','skipped','skipped','skipped','skipped'],
  };
  return map[deploymentStatus] || map.pending;
}

export function PipelineSteps({ deployment, stages }) {
  const statuses = stages || inferStageStatuses(deployment?.status);

  return (
    <div className="flex items-center gap-0 overflow-x-auto pb-1">
      {DEFAULT_STAGES.map((stage, i) => {
        const status = statuses[i] || 'pending';
        const cfg = STAGE_STATUS[status] || STAGE_STATUS.pending;
        return (
          <div key={stage.key} className="flex items-center">
            <div className={cn('px-3 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap flex items-center gap-1.5', cfg.cls)}>
              <span className="text-xs">{cfg.icon}</span>
              {stage.name}
            </div>
            {i < DEFAULT_STAGES.length - 1 && (
              <span className="text-gray-300 mx-1 text-sm">›</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

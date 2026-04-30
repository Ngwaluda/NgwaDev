'use client';
import { useState } from 'react';
import { AppShell } from '../../components/layout/AppShell';
import { Topbar } from '../../components/layout/Topbar';
import { StatusBadge } from '../../components/shared/StatusBadge';
import { MetricCard, PageLoading, EmptyState, Modal } from '../../components/shared';
import { useAlertEvents, useAlertRules, useCreateAlertRule, useAcknowledgeAlert } from '../../hooks/useApi';
import { formatRelativeTime } from '../../lib/utils';

const SEVERITY_STYLES = {
  critical: 'bg-red-50 border-l-4 border-l-red-500',
  warning:  'bg-yellow-50 border-l-4 border-l-yellow-500',
  info:     'bg-blue-50 border-l-4 border-l-blue-500',
};
const SEVERITY_ICONS = { critical: '🔴', warning: '🟡', info: '🔵' };

function CreateRuleModal({ open, onClose }) {
  const createRule = useCreateAlertRule();
  const [form, setForm] = useState({
    name: '', metricType: 'cpu_usage', threshold: 80,
    operator: 'gt', severity: 'warning', enabled: true,
  });
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await createRule.mutateAsync({ ...form, threshold: parseFloat(form.threshold) });
      onClose();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to create rule');
    }
  }

  const field = (label, key, type = 'text', extra = {}) => (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <input type={type} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400"
        {...extra} />
    </div>
  );

  const select = (label, key, options) => (
    <div>
      <label className="block text-xs font-medium text-gray-500 mb-1">{label}</label>
      <select value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-400 bg-white">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );

  return (
    <Modal open={open} onClose={onClose} title="Create Alert Rule">
      <form onSubmit={handleSubmit} className="space-y-4">
        {field('Rule name', 'name', 'text', { required: true, placeholder: 'e.g. High CPU on api-gateway' })}
        {select('Metric', 'metricType', [
          { value: 'cpu_usage',    label: 'CPU Usage %' },
          { value: 'memory_usage', label: 'Memory Usage %' },
          { value: 'error_rate',   label: 'Error Rate %' },
          { value: 'latency_p95',  label: 'Latency p95 (ms)' },
          { value: 'request_rate', label: 'Request Rate /s' },
        ])}
        <div className="grid grid-cols-2 gap-3">
          {select('Operator', 'operator', [
            { value: 'gt',  label: 'Greater than (>)' },
            { value: 'gte', label: 'Greater or equal (≥)' },
            { value: 'lt',  label: 'Less than (<)' },
            { value: 'lte', label: 'Less or equal (≤)' },
          ])}
          {field('Threshold', 'threshold', 'number', { min: 0, step: 0.1 })}
        </div>
        {select('Severity', 'severity', [
          { value: 'info',     label: 'Info' },
          { value: 'warning',  label: 'Warning' },
          { value: 'critical', label: 'Critical' },
        ])}
        {error && <p className="text-red-600 text-xs">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-gray-200 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={createRule.isPending}
            className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 font-medium disabled:opacity-50">
            {createRule.isPending ? 'Creating…' : 'Create rule'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function AlertsPage() {
  const [tab, setTab] = useState('firing');
  const [showCreate, setShowCreate] = useState(false);

  const { data: firingAlerts = [],  isLoading: loadingFiring } = useAlertEvents('firing');
  const { data: resolvedAlerts = [] } = useAlertEvents('resolved');
  const { data: rules = [],          isLoading: loadingRules }  = useAlertRules();
  const acknowledgeAlert = useAcknowledgeAlert();

  const critical = firingAlerts.filter(a => a.severity === 'critical').length;
  const warning  = firingAlerts.filter(a => a.severity === 'warning').length;

  return (
    <AppShell>
      <Topbar title="Alerts"
        actions={
          <button onClick={() => setShowCreate(true)}
            className="px-3 py-1.5 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors">
            + New Rule
          </button>
        }
      />
      <div className="flex-1 overflow-y-auto p-6 space-y-5">

        <div className="grid grid-cols-4 gap-4">
          <MetricCard label="Firing"    value={firingAlerts.length}  trend={firingAlerts.length > 0 ? 'down' : 'neutral'} />
          <MetricCard label="Critical"  value={critical}  trend={critical > 0 ? 'down' : 'neutral'} sub="need immediate action" />
          <MetricCard label="Warning"   value={warning}   trend="neutral" sub="needs attention" />
          <MetricCard label="Rules"     value={rules.length} sub="configured" />
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-gray-100 rounded-lg p-0.5 w-fit">
          {[['firing','🔴 Firing'],['resolved','✅ Resolved'],['rules','📋 Rules']].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`px-4 py-1.5 rounded-md text-xs font-medium transition-all ${
                tab === key ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'
              }`}>{label}</button>
          ))}
        </div>

        {/* Firing alerts */}
        {tab === 'firing' && (
          <div className="space-y-2">
            {loadingFiring && <PageLoading />}
            {!loadingFiring && firingAlerts.length === 0 && (
              <EmptyState icon="✅" title="No active alerts" description="All systems are operating normally." />
            )}
            {firingAlerts.map(alert => (
              <div key={alert.id} className={`p-4 rounded-xl ${SEVERITY_STYLES[alert.severity] || 'bg-gray-50 border-l-4 border-l-gray-300'}`}>
                <div className="flex items-start gap-3">
                  <span>{SEVERITY_ICONS[alert.severity]}</span>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-sm font-semibold text-gray-900">{alert.rule_name}</span>
                      <StatusBadge status={alert.severity} />
                    </div>
                    <div className="text-xs text-gray-600">
                      Service: <strong>{alert.service_name || '—'}</strong>
                      {alert.value != null && <> · Current value: <strong>{Number(alert.value).toFixed(2)}</strong></>}
                    </div>
                    <div className="text-xs text-gray-400 mt-1">Fired {formatRelativeTime(alert.triggered_at)}</div>
                  </div>
                  <button
                    onClick={() => acknowledgeAlert.mutate(alert.id)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-gray-300 hover:bg-white transition-colors">
                    Acknowledge
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Resolved alerts */}
        {tab === 'resolved' && (
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left">
                  {['Rule','Service','Value','Fired','Resolved','Duration'].map(h => (
                    <th key={h} className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {resolvedAlerts.length === 0 && (
                  <tr><td colSpan={6} className="py-12">
                    <EmptyState icon="📋" title="No resolved alerts" />
                  </td></tr>
                )}
                {resolvedAlerts.map(a => {
                  const fired = a.triggered_at ? new Date(a.triggered_at) : null;
                  const resolved = a.resolved_at ? new Date(a.resolved_at) : null;
                  const dur = fired && resolved ? Math.round((resolved - fired) / 60000) : null;
                  return (
                    <tr key={a.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 font-medium">{a.rule_name}</td>
                      <td className="px-5 py-3 text-gray-500">{a.service_name || '—'}</td>
                      <td className="px-5 py-3 text-gray-500">{a.value != null ? Number(a.value).toFixed(2) : '—'}</td>
                      <td className="px-5 py-3 text-gray-500">{formatRelativeTime(a.triggered_at)}</td>
                      <td className="px-5 py-3 text-gray-500">{formatRelativeTime(a.resolved_at)}</td>
                      <td className="px-5 py-3 text-gray-500">{dur != null ? `${dur}m` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Rules */}
        {tab === 'rules' && (
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left">
                  {['Name','Metric','Condition','Severity','Status'].map(h => (
                    <th key={h} className="px-5 py-3 text-xs font-semibold text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {loadingRules && <tr><td colSpan={5} className="py-12 text-center"><PageLoading /></td></tr>}
                {rules.length === 0 && !loadingRules && (
                  <tr><td colSpan={5} className="py-12">
                    <EmptyState icon="📋" title="No alert rules" description='Click "+ New Rule" to create your first alert rule.' />
                  </td></tr>
                )}
                {rules.map(rule => (
                  <tr key={rule.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium">{rule.name}</td>
                    <td className="px-5 py-3 text-gray-500 font-mono text-xs">{rule.metric_type}</td>
                    <td className="px-5 py-3 text-gray-500 font-mono text-xs">{rule.operator} {rule.threshold}</td>
                    <td className="px-5 py-3"><StatusBadge status={rule.severity} /></td>
                    <td className="px-5 py-3">
                      <span className={`text-xs font-medium ${rule.enabled ? 'text-green-600' : 'text-gray-400'}`}>
                        {rule.enabled ? '● Enabled' : '○ Disabled'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CreateRuleModal open={showCreate} onClose={() => setShowCreate(false)} />
    </AppShell>
  );
}

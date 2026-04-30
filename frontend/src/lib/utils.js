import { clsx } from 'clsx';

export function cn(...inputs) { return clsx(inputs); }

export function formatRelativeTime(dateStr) {
  if (!dateStr) return '—';
  const diff = Date.now() - new Date(dateStr).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60)  return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function formatDuration(ms) {
  if (!ms) return '—';
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

export function statusBadgeClass(status) {
  const map = {
    healthy: 'badge-healthy', degraded: 'badge-degraded', unhealthy: 'badge-unhealthy',
    success: 'badge-success', failed: 'badge-failed', running: 'badge-running',
    pending: 'badge-pending', rolled_back: 'badge-rollback', cancelled: 'badge-pending',
    firing: 'badge-failed', resolved: 'badge-success',
    critical: 'badge-critical', warning: 'badge-warning', info: 'badge-info',
  };
  return `inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${map[status] || 'badge-pending'}`;
}

export function severityColor(severity) {
  return { critical: '#ef4444', warning: '#f59e0b', info: '#3b82f6' }[severity] || '#9ca3af';
}

export function truncate(str, n = 40) {
  if (!str) return '';
  return str.length > n ? str.slice(0, n) + '…' : str;
}

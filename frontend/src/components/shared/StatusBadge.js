import { statusBadgeClass } from '../../lib/utils';

export function StatusBadge({ status }) {
  return <span className={statusBadgeClass(status)}>{status?.replace('_', ' ')}</span>;
}

'use client';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ReferenceLine,
} from 'recharts';
import { format } from 'date-fns';

const METRIC_CONFIG = {
  cpu_usage:    { color: '#3b82f6', label: 'CPU %',      unit: '%' },
  memory_usage: { color: '#10b981', label: 'Memory %',   unit: '%' },
  request_rate: { color: '#8b5cf6', label: 'Req/s',      unit: '/s' },
  error_rate:   { color: '#ef4444', label: 'Error %',    unit: '%' },
  latency_p95:  { color: '#f59e0b', label: 'Latency p95', unit: 'ms' },
};

export function MetricsLineChart({ data = [], metrics = ['cpu_usage', 'memory_usage'], height = 220, threshold }) {
  const formatted = data.map(d => ({
    ...d,
    time: d.recorded_at ? format(new Date(d.recorded_at), 'HH:mm') : '',
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={formatted} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis
          dataKey="time"
          tick={{ fontSize: 11, fill: '#94a3b8' }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          tick={{ fontSize: 11, fill: '#94a3b8' }}
          tickLine={false}
          axisLine={false}
          tickFormatter={v => `${v}`}
        />
        <Tooltip
          contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12, boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
          labelStyle={{ color: '#64748b', marginBottom: 4 }}
          formatter={(value, name) => {
            const cfg = METRIC_CONFIG[name] || {};
            return [`${Number(value).toFixed(1)}${cfg.unit || ''}`, cfg.label || name];
          }}
        />
        <Legend
          wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
          formatter={(name) => METRIC_CONFIG[name]?.label || name}
        />
        {threshold && (
          <ReferenceLine y={threshold} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Threshold', fill: '#ef4444', fontSize: 11 }} />
        )}
        {metrics.map(m => (
          <Line
            key={m}
            type="monotone"
            dataKey="value"
            name={m}
            stroke={METRIC_CONFIG[m]?.color || '#94a3b8'}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── Multi-series chart (takes pre-shaped data) ───────────────────────────────
export function MultiMetricChart({ data = [], height = 200 }) {
  // data: [{ time, cpu_usage, memory_usage, error_rate, ... }, ...]
  const shownMetrics = Object.keys(METRIC_CONFIG).filter(k => data[0]?.[k] !== undefined);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
        <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
        <YAxis tick={{ fontSize: 11, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
        <Tooltip
          contentStyle={{ border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12 }}
          formatter={(v, name) => [`${Number(v).toFixed(1)}${METRIC_CONFIG[name]?.unit || ''}`, METRIC_CONFIG[name]?.label || name]}
        />
        {shownMetrics.map(m => (
          <Line key={m} type="monotone" dataKey={m} name={m}
            stroke={METRIC_CONFIG[m].color} strokeWidth={2} dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

// ─── Sparkline ────────────────────────────────────────────────────────────────
export function Sparkline({ values = [], color = '#3b82f6', height = 32, width = 80 }) {
  if (!values.length) return <div style={{ width, height }} />;
  const data = values.map((v, i) => ({ i, v }));
  return (
    <ResponsiveContainer width={width} height={height}>
      <LineChart data={data}>
        <Line type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

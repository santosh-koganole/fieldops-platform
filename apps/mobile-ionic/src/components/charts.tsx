// Plain CSS bar chart: no chart library needed for an MVP.
// Production options: Recharts or Chart.js (web), Victory Native (React Native).

export function StatCard({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="stat-card">
      <div className="stat-value" style={color ? { color: `var(--ion-color-${color})` } : undefined}>
        {value}
      </div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  color: string;
}

export function BarChart({ data }: { data: BarDatum[] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div>
      {data.map((d) => (
        <div key={d.label} className="bar-row">
          <span>{d.label}</span>
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ width: `${(d.value / max) * 100}%`, background: `var(--ion-color-${d.color})` }}
            />
          </div>
          <span className="bar-value">{d.value}</span>
        </div>
      ))}
    </div>
  );
}
import type { ReactNode } from 'react'

type Tone = 'indigo' | 'green' | 'amber' | 'rose' | 'blue'

export default function StatCard({
  label,
  value,
  suffix,
  icon,
  hint,
  tone = 'indigo',
  delay = 0,
}: {
  label: string
  value: ReactNode
  suffix?: string
  icon: ReactNode
  hint?: ReactNode
  tone?: Tone
  delay?: number
}) {
  return (
    <div
      className={`stat-card panel tone-${tone}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="stat-glow" aria-hidden="true" />
      <div className="stat-copy">
        <div className="stat-label">{label}</div>
        <div className="stat-value">
          {value}
          {suffix ? <span className="stat-suffix">{suffix}</span> : null}
        </div>
        {hint ? <div className="stat-hint">{hint}</div> : null}
      </div>
      <div className="stat-icon">{icon}</div>
    </div>
  )
}

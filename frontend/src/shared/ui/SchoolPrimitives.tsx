import { ArrowUpRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function Person({ name, code }: { name: string; code?: string }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
  return (
    <div className="person-cell">
      <span className="person-initials" aria-hidden="true">
        {initials}
      </span>
      <span>
        <strong>{name}</strong> {code && <small>{code}</small>}
      </span>
    </div>
  );
}
export function Metric({
  label,
  value,
  detail,
  Icon,
  tone = 'green',
}: {
  label: string;
  value: ReactNode;
  detail: string;
  Icon: LucideIcon;
  tone?: 'green' | 'amber' | 'blue' | 'neutral';
}) {
  return (
    <div className={`insight-metric ${tone}`}>
      <div>
        <span className="metric-label">{label}</span>
        <span className="metric-symbol">
          <Icon size={18} aria-hidden="true" />
        </span>
      </div>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </div>
  );
}
export function ActionCard({
  title,
  description,
  to,
  Icon,
  badge,
}: {
  title: string;
  description: string;
  to: string;
  Icon: LucideIcon;
  badge?: ReactNode;
}) {
  return (
    <Link className="action-card" to={to}>
      <span className="action-card-icon">
        <Icon size={22} aria-hidden="true" />
      </span>
      <div>
        <h3>
          {title} {badge}
        </h3>
        <p>{description}</p>
      </div>
      <ArrowUpRight size={18} aria-hidden="true" />
    </Link>
  );
}

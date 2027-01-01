import type { ReactNode } from 'react';

interface SectionCardProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}

export function SectionCard({ title, subtitle, right, children }: SectionCardProps) {
  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          {subtitle ? <p className="card-subtitle">{subtitle}</p> : null}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

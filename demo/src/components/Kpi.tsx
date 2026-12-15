import type { CSSProperties, ReactNode } from 'react';

export type ItemKpi = { label: string; nilai: ReactNode; satuan?: string; sorot?: boolean };

export function KpiStrip({ items, kotak = false }: { items: ItemKpi[]; kotak?: boolean }) {
  return (
    <dl className={kotak ? 'kpis kpi-box' : 'kpis'} style={{ '--cols': items.length } as CSSProperties}>
      {items.map((k) => (
        <div key={k.label} className={k.sorot ? 'kpi highlight' : 'kpi'}>
          <dt>{k.label}</dt>
          <dd>
            {k.nilai}
            {k.satuan && <span className="unit">{k.satuan}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

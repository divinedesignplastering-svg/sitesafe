import React, { useMemo, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import { HazardItem, IncidentReport, RiskLevel } from '../types/ohs';
import { calculateRiskScore, getRiskLevel } from '../utils/ohsHelpers';

interface SafetyStatsChartsProps {
  incidents: IncidentReport[];
  hazards: HazardItem[];
}

interface TrendBucket {
  label: string;
  rangeLabel: string;
  total: number;
  nearMiss: number;
  injuryOrDamage: number;
}

export const SafetyStatsCharts: React.FC<SafetyStatsChartsProps> = ({
  incidents,
  hazards,
}) => {
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);
  const [hoveredRisk, setHoveredRisk] = useState<RiskLevel | null>(null);

  // Build 6 weekly buckets anchored to latest incident date (or today) so trend chart always has clean visual cadence
  const trendData = useMemo<TrendBucket[]>(() => {
    const referenceMs =
      incidents.length > 0
        ? Math.max(
            ...incidents.map((i) => new Date(`${i.incidentDate}T12:00:00`).getTime()),
            new Date('2026-11-25T12:00:00').getTime()
          )
        : Date.now();

    const buckets: TrendBucket[] = [];
    const msPerWeek = 7 * 24 * 60 * 60 * 1000;

    for (let i = 5; i >= 0; i--) {
      const end = new Date(referenceMs - i * msPerWeek);
      const start = new Date(end.getTime() - msPerWeek + 24 * 60 * 60 * 1000);
      const label = end.toLocaleDateString('en-AU', { day: '2-digit', month: 'short' });
      const rangeLabel = `${start.toLocaleDateString('en-AU', {
        day: '2-digit',
        month: 'short',
      })} – ${label}`;

      let total = 0;
      let nearMiss = 0;
      let injuryOrDamage = 0;

      incidents.forEach((inc) => {
        const incMs = new Date(`${inc.incidentDate}T12:00:00`).getTime();
        if (incMs >= start.getTime() - 12 * 3600 * 1000 && incMs <= end.getTime() + 12 * 3600 * 1000) {
          total += 1;
          if (inc.incidentType === 'Near Miss') {
            nearMiss += 1;
          } else {
            injuryOrDamage += 1;
          }
        }
      });

      buckets.push({ label, rangeLabel, total, nearMiss, injuryOrDamage });
    }
    return buckets;
  }, [incidents]);

  const maxTrendValue = Math.max(3, ...trendData.map((b) => b.total));

  // Open Hazards distribution by Risk Level + Status summary
  const hazardStats = useMemo(() => {
    const openHazards = hazards.filter((h) => h.status !== 'Closed');
    const closedHazards = hazards.filter((h) => h.status === 'Closed');
    const levels: Array<{
      level: RiskLevel;
      range: string;
      count: number;
      barColor: string;
      textColor: string;
    }> = [
      { level: 'Extreme', range: '15–25', count: 0, barColor: '#DC2626', textColor: 'text-red-700' },
      { level: 'High', range: '10–14', count: 0, barColor: '#EA580C', textColor: 'text-orange-700' },
      { level: 'Medium', range: '5–9', count: 0, barColor: '#D97706', textColor: 'text-amber-700' },
      { level: 'Low', range: '1–4', count: 0, barColor: '#16A34A', textColor: 'text-emerald-700' },
    ];

    openHazards.forEach((h) => {
      const lvl = getRiskLevel(calculateRiskScore(h.likelihood, h.consequence));
      const match = levels.find((l) => l.level === lvl);
      if (match) match.count += 1;
    });

    const maxLevelCount = Math.max(1, ...levels.map((l) => l.count));
    const statusBreakdown = {
      Open: hazards.filter((h) => h.status === 'Open').length,
      'In Progress': hazards.filter((h) => h.status === 'In Progress').length,
      Controlled: hazards.filter((h) => h.status === 'Controlled').length,
      Closed: closedHazards.length,
    };

    return { openTotal: openHazards.length, closedTotal: closedHazards.length, levels, maxLevelCount, statusBreakdown };
  }, [hazards]);

  // SVG layout math for Incident Trend Chart
  const chartW = 520;
  const chartH = 180;
  const padLeft = 32;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = chartW - padLeft - padRight;
  const plotH = chartH - padTop - padBottom;
  const stepX = plotW / trendData.length;
  const barW = Math.min(34, stepX * 0.48);

  const linePoints = trendData
    .map((b, idx) => {
      const cx = padLeft + idx * stepX + stepX / 2;
      const cy = padTop + plotH - (b.total / maxTrendValue) * plotH;
      return `${cx},${cy}`;
    })
    .join(' ');

  const hoveredBucket = hoveredBucketIdx !== null ? trendData[hoveredBucketIdx] : null;

  return (
    <section
      aria-label="Safety summary statistics and trends"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Safety Summary Statistics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Six-week incident reporting trend and active open hazard risk breakdown for this site
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
          <span>{incidents.length} total incidents</span>
          <span aria-hidden="true">·</span>
          <span>{hazardStats.openTotal} open hazards</span>
          <span aria-hidden="true">·</span>
          <span>{hazardStats.closedTotal} closed</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left Chart: Incident Trends */}
        <div className="lg:col-span-7 p-5">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <div className="flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-orange-700" />
                <h3 className="text-sm font-semibold text-slate-900">Incident Trend (6-Week Window)</h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Weekly total comparing Near Misses vs Injuries, Property & Environmental reports
              </p>
            </div>
            <div className="text-right text-xs min-h-[32px]">
              {hoveredBucket ? (
                <div>
                  <p className="font-medium text-slate-900">{hoveredBucket.rangeLabel}</p>
                  <p className="font-mono text-slate-600 tabular-nums">
                    {hoveredBucket.total} total ({hoveredBucket.injuryOrDamage} injury/dmg · {hoveredBucket.nearMiss} near miss)
                  </p>
                </div>
              ) : (
                <div className="flex items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-orange-700 inline-block" />
                    Injury / Damage
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-slate-400 inline-block" />
                    Near Miss
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-auto min-w-[320px] select-none"
              role="img"
              aria-label="Bar and trend chart of site incidents over the past six weeks"
            >
              {/* Horizontal Gridlines & Y-Axis Ticks */}
              {[0, Math.ceil(maxTrendValue / 2), maxTrendValue].map((tick) => {
                const y = padTop + plotH - (tick / maxTrendValue) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartW - padRight}
                      y2={y}
                      stroke="#E2E8F0"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      className="fill-slate-400 text-[10px] font-mono"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {/* Stacked Weekly Bars */}
              {trendData.map((bucket, idx) => {
                const cx = padLeft + idx * stepX + stepX / 2;
                const x = cx - barW / 2;
                const injuryH = (bucket.injuryOrDamage / maxTrendValue) * plotH;
                const nearMissH = (bucket.nearMiss / maxTrendValue) * plotH;
                const injuryY = padTop + plotH - injuryH;
                const nearMissY = injuryY - nearMissH;
                const isHovered = hoveredBucketIdx === idx;

                return (
                  <g
                    key={bucket.label}
                    onMouseEnter={() => setHoveredBucketIdx(idx)}
                    onMouseLeave={() => setHoveredBucketIdx(null)}
                    className="cursor-pointer"
                  >
                    {/* Invisible hover column */}
                    <rect
                      x={padLeft + idx * stepX}
                      y={padTop}
                      width={stepX}
                      height={plotH}
                      fill={isHovered ? '#F8FAFC' : 'transparent'}
                    />
                    {bucket.injuryOrDamage > 0 && (
                      <rect
                        x={x}
                        y={injuryY}
                        width={barW}
                        height={injuryH}
                        rx={2}
                        fill={isHovered ? '#9A3412' : '#C2410C'}
                      />
                    )}
                    {bucket.nearMiss > 0 && (
                      <rect
                        x={x}
                        y={nearMissY}
                        width={barW}
                        height={nearMissH}
                        rx={2}
                        fill={isHovered ? '#475569' : '#94A3B8'}
                      />
                    )}
                    <text
                      x={cx}
                      y={chartH - 8}
                      textAnchor="middle"
                      className={`text-[10px] font-mono ${
                        isHovered ? 'fill-slate-900 font-semibold' : 'fill-slate-500'
                      }`}
                    >
                      {bucket.label}
                    </text>
                  </g>
                );
              })}

              {/* Trend Polyline */}
              <polyline
                fill="none"
                stroke="#0F172A"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={linePoints}
                pointerEvents="none"
              />
              {trendData.map((bucket, idx) => {
                const cx = padLeft + idx * stepX + stepX / 2;
                const cy = padTop + plotH - (bucket.total / maxTrendValue) * plotH;
                const isHovered = hoveredBucketIdx === idx;
                return (
                  <circle
                    key={`pt-${bucket.label}`}
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 4 : 2.75}
                    fill="#FFFFFF"
                    stroke="#0F172A"
                    strokeWidth="1.75"
                    pointerEvents="none"
                  />
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right Chart: Open Hazards Count by Risk Level */}
        <div className="lg:col-span-5 p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <BarChart3 className="h-4 w-4 text-slate-600" />
                <h3 className="text-sm font-semibold text-slate-900">Open Hazards by Risk Rating</h3>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                {hazardStats.openTotal} open
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Unresolved site hazards grouped by 5×5 likelihood × consequence score
            </p>

            {/* Interactive SVG Horizontal Bar Chart */}
            <div className="mt-4 space-y-3">
              {hazardStats.levels.map((item) => {
                const widthPct =
                  hazardStats.openTotal > 0
                    ? Math.round((item.count / hazardStats.maxLevelCount) * 100)
                    : 0;
                const sharePct =
                  hazardStats.openTotal > 0
                    ? Math.round((item.count / hazardStats.openTotal) * 100)
                    : 0;
                const isHovered = hoveredRisk === item.level;

                return (
                  <div
                    key={item.level}
                    onMouseEnter={() => setHoveredRisk(item.level)}
                    onMouseLeave={() => setHoveredRisk(null)}
                    className={`rounded-md p-1.5 -mx-1.5 transition-colors ${
                      isHovered ? 'bg-slate-50' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className={`font-medium ${item.textColor}`}>
                        {item.level}{' '}
                        <span className="text-slate-400 font-mono">({item.range})</span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-800 font-medium">
                        {item.count}{' '}
                        <span className="text-slate-400">({sharePct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-xs overflow-hidden">
                      <div
                        className="h-full rounded-xs transition-all duration-200"
                        style={{
                          width: `${item.count > 0 ? Math.max(6, widthPct) : 0}%`,
                          backgroundColor: item.barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Workflow Status Strip */}
          <div className="pt-3 border-t border-slate-200 grid grid-cols-4 gap-2 text-center">
            {(
              [
                { label: 'Open', value: hazardStats.statusBreakdown.Open, cls: 'text-red-700' },
                { label: 'In Progress', value: hazardStats.statusBreakdown['In Progress'], cls: 'text-amber-700' },
                { label: 'Controlled', value: hazardStats.statusBreakdown.Controlled, cls: 'text-slate-900' },
                { label: 'Closed', value: hazardStats.statusBreakdown.Closed, cls: 'text-emerald-700' },
              ] as const
            ).map((col) => (
              <div key={col.label}>
                <p className={`font-mono text-base font-semibold tabular-nums ${col.cls}`}>
                  {col.value}
                </p>
                <p className="text-[11px] text-slate-500 truncate">{col.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Cross,
  DoorOpen,
  MapPin,
  MousePointerClick,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { FloorPlanMarker, FloorPlanMarkerType, Site } from '../types/ohs';
import { compressImageFile, generateId } from '../utils/ohsHelpers';

interface SiteFloorPlanProps {
  site: Site;
  markers: FloorPlanMarker[];
  backgroundImageUrl: string | null;
  onAddMarker: (marker: FloorPlanMarker) => void;
  onUpdateMarker: (marker: FloorPlanMarker) => void;
  onDeleteMarker: (markerId: string) => void;
  onSetBackgroundImage: (siteId: string, dataUrl: string | null) => void;
  onNotify: (message: string) => void;
}

const MARKER_META: Record<
  FloorPlanMarkerType,
  {
    label: string;
    shortLabel: string;
    bg: string;
    ring: string;
    text: string;
    defaultName: string;
  }
> = {
  hazard: {
    label: 'Fixed Hazard',
    shortLabel: 'Hazard',
    bg: '#DC2626',
    ring: '#FECACA',
    text: 'text-red-700',
    defaultName: 'Fixed Site Hazard',
  },
  exit: {
    label: 'Emergency Exit',
    shortLabel: 'Exit',
    bg: '#15803D',
    ring: '#BBF7D0',
    text: 'text-emerald-700',
    defaultName: 'Emergency Exit / Egress',
  },
  'first-aid': {
    label: 'First Aid Station',
    shortLabel: 'First Aid',
    bg: '#1D4ED8',
    ring: '#BFDBFE',
    text: 'text-blue-700',
    defaultName: 'First Aid & Eyewash Station',
  },
};

export const SiteFloorPlan: React.FC<SiteFloorPlanProps> = ({
  site,
  markers,
  backgroundImageUrl,
  onAddMarker,
  onUpdateMarker,
  onDeleteMarker,
  onSetBackgroundImage,
  onNotify,
}) => {
  const [activeTool, setActiveTool] = useState<'select' | FloorPlanMarkerType>('select');
  const [filterType, setFilterType] = useState<'all' | FloorPlanMarkerType>('all');
  const [selectedMarkerId, setSelectedMarkerId] = useState<string | null>(markers[0]?.id ?? null);
  const planContainerRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setActiveTool('select');
    setFilterType('all');
    setSelectedMarkerId(markers[0]?.id ?? null);
  }, [site.id]);

  const visibleMarkers =
    filterType === 'all' ? markers : markers.filter((m) => m.type === filterType);

  const selectedMarker = markers.find((m) => m.id === selectedMarkerId) ?? null;

  const counts = {
    hazard: markers.filter((m) => m.type === 'hazard').length,
    exit: markers.filter((m) => m.type === 'exit').length,
    'first-aid': markers.filter((m) => m.type === 'first-aid').length,
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeTool === 'select' || !planContainerRef.current) return;
    const rect = planContainerRef.current.getBoundingClientRect();
    const xPct = Math.max(3, Math.min(97, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));

    const meta = MARKER_META[activeTool];
    const nextIdx = counts[activeTool] + 1;
    const created: FloorPlanMarker = {
      id: generateId('fp'),
      siteId: site.id,
      type: activeTool,
      x: Number(xPct.toFixed(1)),
      y: Number(yPct.toFixed(1)),
      label: `${meta.defaultName} #${nextIdx}`,
      notes: '',
      createdAt: new Date().toISOString(),
    };

    onAddMarker(created);
    setSelectedMarkerId(created.id);
    setActiveTool('select');
    onNotify(`Marked ${meta.label} on ${site.name} floor plan.`);
  };

  const handlePlanUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    try {
      const { dataUrl } = await compressImageFile(file, 1400, 0.85);
      onSetBackgroundImage(site.id, dataUrl);
      onNotify('Uploaded custom floor plan image for this site.');
    } catch {
      onNotify('Could not read uploaded floor plan image.');
    }
  };

  const renderMarkerIcon = (type: FloorPlanMarkerType) => {
    if (type === 'hazard') return <AlertTriangle className="h-3.5 w-3.5 text-white" />;
    if (type === 'exit') return <DoorOpen className="h-3.5 w-3.5 text-white" />;
    return <Cross className="h-3.5 w-3.5 text-white" />;
  };

  return (
    <section
      aria-label="Interactive site safety floor plan"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-orange-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900">
              Interactive Site Safety Floor Plan
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 truncate">
            {site.address} · Mark fixed hazards, emergency exits, and first aid stations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handlePlanUpload(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            {backgroundImageUrl ? 'Replace Plan Image' : 'Upload Site Plan'}
          </button>
          {backgroundImageUrl && (
            <button
              type="button"
              onClick={() => {
                onSetBackgroundImage(site.id, null);
                onNotify('Restored schematic site floor plan.');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Schematic
            </button>
          )}
        </div>
      </div>

      {/* Placement Toolbar */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-500 mr-1">Tool:</span>
          <button
            type="button"
            onClick={() => setActiveTool('select')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              activeTool === 'select'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <MousePointerClick className="h-3.5 w-3.5" />
            Inspect
          </button>
          {(
            [
              { id: 'hazard', label: '+ Fixed Hazard', activeCls: 'bg-red-700 text-white border-red-700' },
              { id: 'exit', label: '+ Emergency Exit', activeCls: 'bg-emerald-700 text-white border-emerald-700' },
              { id: 'first-aid', label: '+ First Aid Station', activeCls: 'bg-blue-700 text-white border-blue-700' },
            ] as const
          ).map((tool) => (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                activeTool === tool.id
                  ? tool.activeCls
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {tool.label}
            </button>
          ))}
        </div>

        {/* Layer Filter */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start md:self-auto">
          {(
            [
              { id: 'all', label: `All (${markers.length})` },
              { id: 'hazard', label: `Hazards (${counts.hazard})` },
              { id: 'exit', label: `Exits (${counts.exit})` },
              { id: 'first-aid', label: `First Aid (${counts['first-aid']})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterType === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Plan Canvas + Marker Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 divide-y xl:divide-y-0 xl:divide-x divide-slate-200">
        {/* Interactive Canvas */}
        <div className="xl:col-span-8 p-5">
          {activeTool !== 'select' && (
            <p className="mb-2.5 text-xs font-medium text-orange-800 bg-orange-50 border border-orange-200 rounded-md px-3 py-2">
              Click anywhere on the floor plan below to place a{' '}
              <span className="font-semibold">{MARKER_META[activeTool].label}</span> marker.
            </p>
          )}

          <div
            ref={planContainerRef}
            onClick={handleCanvasClick}
            className={`relative w-full aspect-[16/10] rounded-md border border-slate-200 overflow-hidden bg-slate-50 select-none ${
              activeTool !== 'select' ? 'cursor-crosshair' : 'cursor-default'
            }`}
          >
            {backgroundImageUrl ? (
              <img
                src={backgroundImageUrl}
                alt={`${site.name} uploaded floor plan`}
                className="w-full h-full object-contain bg-white pointer-events-none"
              />
            ) : (
              /* Crisp Architectural Schematic Floor Plan generated for the active site */
              <svg
                viewBox="0 0 800 500"
                className="w-full h-full block pointer-events-none"
                role="img"
                aria-label={`Architectural safety floor plan for ${site.name} at ${site.address}`}
              >
                <defs>
                  <pattern id="plan-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="#E2E8F0"
                      strokeWidth="0.75"
                    />
                  </pattern>
                </defs>
                <rect width="800" height="500" fill="#F8FAFC" />
                <rect width="800" height="500" fill="url(#plan-grid)" />

                {/* Outer Structural Slab Footprint */}
                <rect
                  x="48"
                  y="44"
                  width="704"
                  height="400"
                  fill="#FFFFFF"
                  stroke="#334155"
                  strokeWidth="3"
                />

                {/* Structural Grid References */}
                {['A', 'B', 'C', 'D', 'E'].map((col, idx) => {
                  const gx = 100 + idx * 150;
                  return (
                    <g key={col}>
                      <line
                        x1={gx}
                        y1="44"
                        x2={gx}
                        y2="444"
                        stroke="#CBD5E1"
                        strokeDasharray="4 4"
                        strokeWidth="1"
                      />
                      <text
                        x={gx}
                        y="32"
                        textAnchor="middle"
                        className="fill-slate-400 text-[11px] font-mono"
                      >
                        GRID {col}
                      </text>
                    </g>
                  );
                })}

                {/* Internal Zones & Partitions */}
                {/* North Partition Corridor */}
                <rect x="48" y="44" width="230" height="170" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
                <text x="64" y="70" className="fill-slate-500 text-[11px] font-semibold">
                  NORTH WORK BAY / PARTITIONS
                </text>

                {/* Central Services & Lift Core */}
                <rect x="278" y="130" width="210" height="160" fill="#F1F5F9" stroke="#64748B" strokeWidth="2" />
                <text x="383" y="205" textAnchor="middle" className="fill-slate-600 text-[11px] font-semibold">
                  CORE RISER & GOODS LIFT
                </text>
                <text x="383" y="222" textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
                  STAIR A / STAIR B
                </text>

                {/* East Perimeter Work Zone */}
                <rect x="488" y="44" width="264" height="246" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
                <text x="506" y="70" className="fill-slate-500 text-[11px] font-semibold">
                  EAST PERIMETER FITOUT ZONE
                </text>

                {/* South Suite / Material Laydown */}
                <rect x="48" y="290" width="440" height="154" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
                <text x="64" y="316" className="fill-slate-500 text-[11px] font-semibold">
                  SOUTH SUITE & MATERIAL LAYDOWN
                </text>

                {/* Site Office & Loading Entry */}
                <rect x="488" y="290" width="264" height="154" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1.5" />
                <text x="506" y="316" className="fill-slate-500 text-[11px] font-semibold">
                  SITE AMENITIES & SIGN-ON ENTRY
                </text>

                {/* Site Title Block inside Schematic */}
                <text x="48" y="476" className="fill-slate-600 text-[11px] font-mono">
                  SITE: {site.projectCode} · {site.address.toUpperCase()}
                </text>
                <text x="752" y="476" textAnchor="end" className="fill-slate-400 text-[10px] font-mono">
                  NORTH ↑ · NOT TO SCALE
                </text>
              </svg>
            )}

            {/* Interactive Placed Markers */}
            {visibleMarkers.map((marker) => {
              const meta = MARKER_META[marker.type];
              const isSelected = selectedMarkerId === marker.id;
              return (
                <button
                  key={marker.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMarkerId(marker.id);
                  }}
                  style={{
                    left: `${marker.x}%`,
                    top: `${marker.y}%`,
                    backgroundColor: meta.bg,
                    boxShadow: isSelected
                      ? `0 0 0 4px ${meta.ring}, 0 2px 8px rgba(15,23,42,0.35)`
                      : '0 2px 6px rgba(15,23,42,0.28)',
                  }}
                  title={`${meta.label}: ${marker.label}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 h-7 w-7 rounded-full flex items-center justify-center border-2 border-white transition-transform hover:scale-110 focus:outline-none"
                >
                  {renderMarkerIcon(marker.type)}
                  {isSelected && (
                    <span
                      className={`pointer-events-none absolute left-1/2 -translate-x-1/2 ${
                        marker.y < 20 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
                      } px-2 py-0.5 rounded bg-slate-900/95 text-white text-[11px] font-medium whitespace-nowrap max-w-[190px] truncate shadow-sm`}
                    >
                      {marker.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Selected Marker Editor & Marker Directory */}
        <div className="xl:col-span-4 p-5 flex flex-col justify-between gap-5">
          {selectedMarker ? (
            <div className="space-y-3 pb-4 border-b border-slate-200">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${MARKER_META[selectedMarker.type].text}`}>
                  {MARKER_META[selectedMarker.type].label}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteMarker(selectedMarker.id);
                    setSelectedMarkerId(null);
                    onNotify('Removed marker from floor plan.');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-800"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Marker Label
                </label>
                <input
                  type="text"
                  value={selectedMarker.label}
                  onChange={(e) =>
                    onUpdateMarker({ ...selectedMarker, label: e.target.value })
                  }
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Location Notes / Control Info
                </label>
                <textarea
                  rows={2}
                  value={selectedMarker.notes}
                  onChange={(e) =>
                    onUpdateMarker({ ...selectedMarker, notes: e.target.value })
                  }
                  placeholder="e.g. Bolted ply cover, eyewash checked weekly..."
                  className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-orange-600 focus:outline-none"
                />
              </div>
              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                Position: X {selectedMarker.x}% · Y {selectedMarker.y}%
              </p>
            </div>
          ) : (
            <div className="pb-4 border-b border-slate-200 text-xs text-slate-500">
              Select any pin on the floor plan to edit its label or notes, or choose a marker tool above to add a new location.
            </div>
          )}

          {/* Compact Marker Index */}
          <div className="flex-1">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">
              Marked Locations ({visibleMarkers.length})
            </h3>
            {visibleMarkers.length === 0 ? (
              <p className="text-xs text-slate-500">No markers placed in this layer yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {visibleMarkers.map((m) => {
                  const meta = MARKER_META[m.type];
                  const active = selectedMarkerId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMarkerId(m.id)}
                      className={`w-full text-left py-2 px-2 rounded transition-colors flex items-start justify-between gap-2 ${
                        active ? 'bg-slate-100' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 truncate">{m.label}</p>
                        {m.notes && (
                          <p className="text-[11px] text-slate-500 truncate">{m.notes}</p>
                        )}
                      </div>
                      <span className={`text-[11px] font-medium whitespace-nowrap shrink-0 ${meta.text}`}>
                        {meta.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

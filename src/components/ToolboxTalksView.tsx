import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Megaphone,
  Plus,
  Printer,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CompanyBranding,
  Site,
  ToolboxAttendee,
  ToolboxTalkRecord,
} from '../types/ohs';
import { downloadCsv, formatDateShort, formatDateTime, generateId } from '../utils/ohsHelpers';
import { DocumentHeaderBanner } from './DocumentHeaderBanner';
import { SignaturePad } from './SignaturePad';

interface ToolboxTalksViewProps {
  site: Site;
  branding: CompanyBranding;
  talks: ToolboxTalkRecord[];
  onCreateTalk: (record: ToolboxTalkRecord) => void;
  onUpdateTalk: (updated: ToolboxTalkRecord) => void;
  onNotify: (message: string) => void;
}

const TOOLBOX_TOPIC_PRESETS: Array<{
  category: string;
  topic: string;
  keyPoints: string[];
}> = [
  {
    category: 'Working at Heights',
    topic: 'Mobile Scaffold Inspection, Edge Protection & Dropped-Object Controls',
    keyPoints: [
      'Confirm locking castors, guardrails, and toe-boards before climbing any scaffold.',
      'No loose tools or materials on elevated decks during relocation.',
      'Maintain 3m barricaded exclusion zones below overhead tasks.',
    ],
  },
  {
    category: 'Electrical & LOTO',
    topic: 'Temporary Power Distribution, RCD Testing & Isolation Lockout',
    keyPoints: [
      'Verify current test-and-tag dates on all 240V leads and portable tools.',
      'Keep electrical leads elevated off wet floors using insulated hooks.',
      'Never remove another worker’s personal danger lock or out-of-service tag.',
    ],
  },
  {
    category: 'Dust & Respiratory',
    topic: 'Crystalline Silica Control, Wet Cutting & Fit-Tested P2 Respirators',
    keyPoints: [
      'Use H-Class extraction shrouds or wet suppression on all concrete/masonry drilling.',
      'Clean-shaven fit check required for P2/N95 disposable or half-face respirators.',
      'Never dry-sweep silica dust; use HEPA vacuuming only.',
    ],
  },
  {
    category: 'Manual Handling',
    topic: 'Team Lifts, Sheet Handling Trolleys & Safe Posture',
    keyPoints: [
      'Use A-frame trolleys or mechanical lifters for plasterboard and heavy pallets.',
      'Two-person lift mandatory for loads exceeding 20kg or awkward 3m+ lengths.',
      'Keep walkways clear of offcuts prior to carrying materials.',
    ],
  },
  {
    category: 'Emergency & Fire',
    topic: 'Emergency Evacuation Alarms, Assembly Muster & Fire Extinguisher Locations',
    keyPoints: [
      'Review today’s unobstructed primary and secondary fire egress routes.',
      'Confirm assembly muster point and named First Aid Officer / Fire Warden.',
      'Report any blocked fire stairs or discharged extinguishers immediately.',
    ],
  },
];

export const ToolboxTalksView: React.FC<ToolboxTalksViewProps> = ({
  site,
  branding,
  talks,
  onCreateTalk,
  onUpdateTalk,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [viewingTalkId, setViewingTalkId] = useState<string | null>(null);

  // Create Talk Form State
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState('Working at Heights');
  const [presenter, setPresenter] = useState(site.siteSupervisor);
  const [meetingDate, setMeetingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [meetingTime, setMeetingTime] = useState('07:00');
  const [location, setLocation] = useState('Main Site Sign-On Area');
  const [keyPointsText, setKeyPointsText] = useState('');
  const [actionItems, setActionItems] = useState('');

  // Attendee Sign-Off Form State (used inside Viewing Talk modal)
  const [attName, setAttName] = useState('');
  const [attCompany, setAttCompany] = useState(branding.companyName);
  const [attTrade, setAttTrade] = useState('');
  const [attSignature, setAttSignature] = useState<string | null>(null);

  const viewingTalk = useMemo(
    () => (viewingTalkId ? talks.find((t) => t.id === viewingTalkId) ?? null : null),
    [talks, viewingTalkId]
  );

  const filteredTalks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return talks;
    return talks.filter(
      (t) =>
        t.topic.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.presenter.toLowerCase().includes(q) ||
        t.referenceCode.toLowerCase().includes(q)
    );
  }, [talks, searchQuery]);

  const totalSignedAttendees = talks.reduce((sum, t) => sum + t.attendees.length, 0);

  const applyPreset = (preset: (typeof TOOLBOX_TOPIC_PRESETS)[number]) => {
    setCategory(preset.category);
    setTopic(preset.topic);
    setKeyPointsText(preset.keyPoints.join('\n'));
  };

  const handleCreateTalk = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    const points = keyPointsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    const record: ToolboxTalkRecord = {
      id: generateId('tbt'),
      siteId: site.id,
      referenceCode: `TBT-${new Date().getFullYear()}-${String(talks.length + 85).padStart(3, '0')}`,
      topic: topic.trim(),
      category: category.trim() || 'General Safety',
      presenter: presenter.trim() || site.siteSupervisor,
      meetingDate,
      meetingTime,
      location: location.trim() || 'Site Assembly Area',
      keyPoints:
        points.length > 0
          ? points
          : ['Reviewed daily task hazards, mandatory PPE, and site emergency muster point.'],
      actionItems: actionItems.trim() || 'None recorded',
      attendees: [],
      createdAt: new Date().toISOString(),
    };

    onCreateTalk(record);
    setShowCreateModal(false);
    setViewingTalkId(record.id);
    setTopic('');
    setKeyPointsText('');
    setActionItems('');
    onNotify(`Logged Toolbox Talk ${record.referenceCode}. Workers can now sign attendance.`);
  };

  const handleAddAttendee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingTalk || !attName.trim() || !attSignature) {
      onNotify('Enter worker name and capture their digital signature to record attendance.');
      return;
    }
    const attendee: ToolboxAttendee = {
      id: generateId('att'),
      workerName: attName.trim(),
      company: attCompany.trim() || branding.companyName,
      trade: attTrade.trim() || 'Site Worker',
      signatureDataUrl: attSignature,
      signedAt: new Date().toISOString(),
    };
    onUpdateTalk({
      ...viewingTalk,
      attendees: [...viewingTalk.attendees, attendee],
    });
    setAttName('');
    setAttTrade('');
    setAttSignature(null);
    onNotify(`${attendee.workerName} signed onto ${viewingTalk.referenceCode}.`);
  };

  const handleRemoveAttendee = (attendeeId: string) => {
    if (!viewingTalk) return;
    onUpdateTalk({
      ...viewingTalk,
      attendees: viewingTalk.attendees.filter((a) => a.id !== attendeeId),
    });
  };

  const handleExportCsv = () => {
    const headers = [
      'Reference',
      'Date',
      'Time',
      'Site',
      'Category',
      'Topic',
      'Presenter',
      'Location',
      'Attendees Signed',
      'Action Items',
    ];
    const rows = talks.map((t) => [
      t.referenceCode,
      t.meetingDate,
      t.meetingTime,
      site.name,
      t.category,
      t.topic,
      t.presenter,
      t.location,
      String(t.attendees.length),
      t.actionItems,
    ]);
    downloadCsv(`toolbox-talks-${site.projectCode}.csv`, headers, rows);
    onNotify(`Exported ${talks.length} toolbox talks to CSV.`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Toolbox Talks &amp; Pre-Start Meetings
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Log daily pre-start briefings, review critical hazards with crews, and capture digital
            worker attendance signatures.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {talks.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            New Toolbox Talk
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Talks Logged ({site.projectCode})</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {talks.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Consultation records on file</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Signed Worker Attendances</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-emerald-700">
            {totalSignedAttendees}
          </div>
          <div className="mt-1 text-xs text-slate-500">Verified crew sign-offs</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Latest Briefing Date</div>
          <div className="mt-1 text-base font-bold font-mono tabular-nums text-slate-900">
            {talks[0] ? formatDateShort(talks[0].meetingDate) : 'None yet'}
          </div>
          <div className="mt-1 text-xs text-slate-500 truncate">
            {talks[0]?.presenter || site.siteSupervisor}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Ready Briefing Presets</div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-slate-900">
            {TOOLBOX_TOPIC_PRESETS.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">1-click high-risk topics</div>
        </div>
      </div>

      {/* Meetings Register */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-orange-700" />
            <h2 className="text-sm font-semibold text-slate-900">Pre-Start &amp; Toolbox Meeting Log</h2>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topic, presenter, or ref..."
              className="w-60 rounded-md border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-orange-600 focus:outline-none"
            />
          </div>
        </div>

        {filteredTalks.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <ClipboardList className="h-8 w-8 text-slate-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700">No toolbox talks recorded yet</p>
            <p className="text-xs text-slate-500">
              Start a pre-start meeting log to document safety discussions and collect crew signatures.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Topic &amp; Category</th>
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Presenter</th>
                  <th className="py-3 px-4">Signed Crew</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredTalks.map((talk) => (
                  <tr key={talk.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {talk.referenceCode}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{talk.topic}</div>
                      <div className="text-slate-500 mt-0.5">
                        {talk.category} · {talk.location}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {talk.meetingDate} {talk.meetingTime}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{talk.presenter}</td>
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                      {talk.attendees.length} signed
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setViewingTalkId(talk.id)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded"
                      >
                        Sign-Off Sheet
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CREATE TOOLBOX TALK MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px] no-print"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">
                Log New Toolbox Talk / Pre-Start Briefing
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTalk} className="p-6 overflow-y-auto space-y-4">
              {/* Quick Presets */}
              <div>
                <div className="text-xs font-medium text-slate-600 mb-2">
                  Quick Safety Briefing Templates:
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TOOLBOX_TOPIC_PRESETS.map((preset) => (
                    <button
                      key={preset.category}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
                    >
                      {preset.category}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Briefing Topic / Title *
                </label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Overhead Framing Drop Zones & Scaffold Safety"
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                  <input
                    type="text"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={meetingDate}
                    onChange={(e) => setMeetingDate(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Presenter / Supervisor
                  </label>
                  <input
                    type="text"
                    value={presenter}
                    onChange={(e) => setPresenter(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Key Hazards &amp; Safety Points Discussed (one per line)
                </label>
                <textarea
                  rows={4}
                  value={keyPointsText}
                  onChange={(e) => setKeyPointsText(e.target.value)}
                  placeholder="List key controls, exclusion zones, or PPE rules covered..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Follow-Up Action Items / Worker Feedback
                </label>
                <textarea
                  rows={2}
                  value={actionItems}
                  onChange={(e) => setActionItems(e.target.value)}
                  placeholder="Any crew safety feedback or follow-up controls assigned..."
                  className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-orange-600 focus:outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 rounded-md"
                >
                  Create &amp; Open Sign-Off Sheet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW & SIGN-OFF SHEET MODAL */}
      {viewingTalk && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between no-print">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="h-5 w-5 text-orange-700 shrink-0" />
                <h2 className="text-base font-semibold text-slate-900 truncate">
                  Toolbox Talk Record &amp; Crew Signatures — {viewingTalk.referenceCode}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setViewingTalkId(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <DocumentHeaderBanner
                  branding={branding}
                  documentLabel="TOOLBOX TALK & PRE-START RECORD"
                  referenceCode={viewingTalk.referenceCode}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-md bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500 block">Site</span>
                  <span className="font-semibold text-slate-900">{site.name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Date &amp; Time</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {viewingTalk.meetingDate} · {viewingTalk.meetingTime}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Presenter</span>
                  <span className="font-semibold text-slate-900">{viewingTalk.presenter}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Location</span>
                  <span className="font-semibold text-slate-900">{viewingTalk.location}</span>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">{viewingTalk.topic}</h3>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {viewingTalk.keyPoints.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 mt-0.5 shrink-0" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
                {viewingTalk.actionItems && (
                  <div className="mt-3 p-3 rounded-md bg-slate-50 border border-slate-200 text-xs">
                    <span className="font-semibold text-slate-900">Action Items / Feedback:</span>{' '}
                    <span className="text-slate-700">{viewingTalk.actionItems}</span>
                  </div>
                )}
              </div>

              {/* Digital Attendee Sign-Off Form */}
              <form
                onSubmit={handleAddAttendee}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3 no-print"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <UserPlus className="h-4 w-4 text-orange-700" />
                  <span>Add Worker Digital Attendance Signature</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={attName}
                    onChange={(e) => setAttName(e.target.value)}
                    placeholder="Worker full name *"
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-orange-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={attCompany}
                    onChange={(e) => setAttCompany(e.target.value)}
                    placeholder="Company"
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-orange-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={attTrade}
                    onChange={(e) => setAttTrade(e.target.value)}
                    placeholder="Trade / Role"
                    className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs focus:border-orange-600 focus:outline-none"
                  />
                </div>
                <SignaturePad
                  value={attSignature}
                  onChange={setAttSignature}
                  label="Attendee Digital Signature * (draw with mouse or finger)"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!attName.trim() || !attSignature}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-orange-700 hover:bg-orange-800 disabled:bg-slate-300 rounded-md"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Record Signed Attendance
                  </button>
                </div>
              </form>

              {/* Signed Attendees Table */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Signed Attendees ({viewingTalk.attendees.length})
                </h3>
                {viewingTalk.attendees.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    No workers have signed this briefing sheet yet.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-md overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <th className="py-2.5 px-3">Worker &amp; Trade</th>
                          <th className="py-2.5 px-3">Company</th>
                          <th className="py-2.5 px-3">Signature</th>
                          <th className="py-2.5 px-3">Signed At</th>
                          <th className="py-2.5 px-3 text-right no-print">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {viewingTalk.attendees.map((att) => (
                          <tr key={att.id}>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-900">{att.workerName}</div>
                              <div className="text-[11px] text-slate-500">{att.trade}</div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700">{att.company}</td>
                            <td className="py-2.5 px-3">
                              {att.signatureDataUrl ? (
                                <img
                                  src={att.signatureDataUrl}
                                  alt={`Signature of ${att.workerName}`}
                                  className="h-9 object-contain bg-white border border-slate-200 rounded px-1.5"
                                />
                              ) : (
                                <span className="font-mono text-[11px] text-slate-500">
                                  Signed on file
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {formatDateTime(att.signedAt)}
                            </td>
                            <td className="py-2.5 px-3 text-right no-print">
                              <button
                                type="button"
                                onClick={() => handleRemoveAttendee(att.id)}
                                className="p-1 text-slate-400 hover:text-red-700 rounded"
                                aria-label={`Remove ${att.workerName}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

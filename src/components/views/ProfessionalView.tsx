import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Briefcase,
  Check,
  FolderGit2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import type {
  PersonProfile,
  ProfessionalOpportunity,
  ProfessionalProject,
} from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';

interface ProfessionalViewProps {
  people: PersonProfile[];
  projects: ProfessionalProject[];
  opportunities: ProfessionalOpportunity[];
  opportunityNotes?: Record<string, string>;
  onToggleConnect: (personId: string) => void;
  onToggleProjectRequest: (projectId: string) => void;
  onToggleOpportunitySave: (oppId: string) => void;
  onApplyOpportunity: (oppId: string, note?: string) => void;
  onWithdrawOpportunity?: (oppId: string) => void;
  onCreateProject?: (
    payload: Omit<ProfessionalProject, 'id' | 'requested' | 'teamCount'>
  ) => void;
  onCreateOpportunity?: (
    payload: Omit<ProfessionalOpportunity, 'id' | 'saved' | 'applied' | 'posted'>
  ) => void;
  onStartMessage: (personId: string) => void;
  onOpenMemberProfile?: (personId: string) => void;
}

type ProTab = 'opportunities' | 'projects' | 'network';

export const ProfessionalView: React.FC<ProfessionalViewProps> = ({
  people,
  projects,
  opportunities,
  opportunityNotes = {},
  onToggleConnect,
  onToggleProjectRequest,
  onToggleOpportunitySave,
  onApplyOpportunity,
  onWithdrawOpportunity,
  onCreateProject,
  onCreateOpportunity,
  onStartMessage,
  onOpenMemberProfile,
}) => {
  const [activeTab, setActiveTab] = useState<ProTab>('opportunities');
  const [typeFilter, setTypeFilter] = useState<'All' | ProfessionalOpportunity['type']>('All');
  const [oppSearch, setOppSearch] = useState('');
  const [selectedOppId, setSelectedOppId] = useState<string>(opportunities[0]?.id ?? '');
  const [interestNote, setInterestNote] = useState('');
  const [skillFilter, setSkillFilter] = useState<string>('All');
  const [peopleSearch, setPeopleSearch] = useState('');

  // Post role / Post project modal states
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [roleTitle, setRoleTitle] = useState('');
  const [roleOrg, setRoleOrg] = useState('');
  const [roleType, setRoleType] = useState<ProfessionalOpportunity['type']>('Full-time');
  const [roleLoc, setRoleLoc] = useState('Remote');
  const [roleComp, setRoleComp] = useState('');
  const [roleSkills, setRoleSkills] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [roleError, setRoleError] = useState<string | null>(null);

  const [showProjectModal, setShowProjectModal] = useState(false);
  const [projTitle, setProjTitle] = useState('');
  const [projLead, setProjLead] = useState('');
  const [projStage, setProjStage] = useState<ProfessionalProject['stage']>('Discovery');
  const [projCommit, setProjCommit] = useState('5–8 hrs/wk');
  const [projSkills, setProjSkills] = useState('');
  const [projSummary, setProjSummary] = useState('');
  const [projError, setProjError] = useState<string | null>(null);

  useEffect(() => {
    if (!showRoleModal && !showProjectModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRoleModal(false);
        setShowProjectModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showRoleModal, showProjectModal]);

  const proPeople = people.filter((p) => p.departments.includes('professional'));

  const availableSkills = useMemo(() => {
    const set = new Set<string>();
    proPeople.forEach((p) => (p.skills || []).forEach((s) => set.add(s)));
    return ['All', ...Array.from(set).slice(0, 7)];
  }, [proPeople]);

  const filteredOpps = useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    return opportunities.filter((o) => {
      const typeOk = typeFilter === 'All' || o.type === typeFilter;
      const searchOk =
        !q ||
        o.title.toLowerCase().includes(q) ||
        o.organization.toLowerCase().includes(q) ||
        o.location.toLowerCase().includes(q) ||
        o.skills.some((s) => s.toLowerCase().includes(q));
      return typeOk && searchOk;
    });
  }, [opportunities, typeFilter, oppSearch]);

  const selectedOpp =
    filteredOpps.find((o) => o.id === selectedOppId) || filteredOpps[0] || null;

  const filteredPeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    return proPeople.filter((p) => {
      const skillOk = skillFilter === 'All' || (p.skills || []).includes(skillFilter);
      const searchOk =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.professionalTitle || p.headline).toLowerCase().includes(q) ||
        (p.company || '').toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        (p.skills || []).some((s) => s.toLowerCase().includes(q));
      return skillOk && searchOk;
    });
  }, [proPeople, skillFilter, peopleSearch]);

  const savedOrAppliedCount = opportunities.filter((o) => o.saved || o.applied).length;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
      {/* Uniform Space Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-line pb-5">
        <div className="space-y-1.5">
          <p className="type-kicker inline-flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5" strokeWidth={2} />
            <span>04 · Work</span>
          </p>
          <h1 className="type-page text-ink">
            Roles, projects & directory
          </h1>
          <p className="type-body text-muted max-w-2xl">
            Open positions, collaborative builds, and specialists searchable by skill.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <div className="inline-flex max-w-full overflow-x-auto thin-scroll items-center gap-1 p-1 bg-subtle border border-line rounded-xl">
            {(
              [
                ['opportunities', 'Roles', Briefcase],
                ['projects', 'Projects', FolderGit2],
                ['network', 'Directory', Users],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === id
                    ? 'bg-card text-ink shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="w-3.5 h-3.5" strokeWidth={1.9} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {onCreateOpportunity && (
            <button
              type="button"
              onClick={() => setShowRoleModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Post role</span>
            </button>
          )}
          {onCreateProject && (
            <button
              type="button"
              onClick={() => setShowProjectModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-line bg-card text-ink rounded-lg hover:bg-subtle transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Post project</span>
            </button>
          )}
        </div>
      </header>

      {/* 4-Column KPI Strip (gap-px prevents broken 2x2 mobile dividers) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-divider border border-line rounded-xl overflow-hidden">
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs text-muted">Open opportunities</p>
          <p className="font-mono font-semibold text-2xl text-ink tabular-nums mt-1">
            {opportunities.length}
          </p>
        </div>
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs text-muted">Active project builds</p>
          <p className="font-mono font-semibold text-2xl text-ink tabular-nums mt-1">
            {projects.length}
          </p>
        </div>
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs text-muted">Specialists in directory</p>
          <p className="font-mono font-semibold text-2xl text-ink tabular-nums mt-1">
            {proPeople.length}
          </p>
        </div>
        <div className="bg-card p-4 sm:p-5">
          <p className="text-xs text-muted">Saved or applied</p>
          <p className="font-mono font-semibold text-2xl text-ink tabular-nums mt-1">
            {savedOrAppliedCount}
          </p>
        </div>
      </section>

      {/* OPPORTUNITIES: SPLIT MASTER-DETAIL LEDGER */}
      {activeTab === 'opportunities' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
              {(['All', 'Full-time', 'Contract', 'Advisory', 'Fellowship'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    typeFilter === t
                      ? 'bg-brand text-brand-fg border-brand'
                      : 'bg-card text-body border-line hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={oppSearch}
                onChange={(e) => setOppSearch(e.target.value)}
                placeholder="Search roles or skills..."
                aria-label="Search opportunities"
                className="w-full h-9 pl-9 pr-3 text-xs bg-card border border-line rounded-md text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
              />
            </div>
          </div>

          {filteredOpps.length === 0 ? (
            <div className="bg-card border border-line rounded-lg p-10 text-center text-sm text-muted">
              No opportunities match your filter or search.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Master Ledger List */}
              <div className="lg:col-span-5 bg-card border border-line rounded-lg divide-y divide-divider overflow-hidden">
                {filteredOpps.map((opp) => {
                  const isSelected = selectedOpp?.id === opp.id;
                  return (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => setSelectedOppId(opp.id)}
                      className={`w-full p-4 sm:p-5 text-left transition-colors cursor-pointer block ${
                        isSelected ? 'bg-subtle' : 'hover:bg-surface-hover'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-muted">
                        <span className="font-semibold text-ink truncate">{opp.organization}</span>
                        <span className="font-mono tabular-nums shrink-0">{opp.posted}</span>
                      </div>
                      <h3 className="font-display font-semibold text-sm sm:text-base text-ink mt-1 leading-snug">
                        {opp.title}
                      </h3>
                      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs">
                        <span className="text-muted">
                          {opp.type} · {opp.location}
                        </span>
                        <span className="font-mono font-medium text-ink tabular-nums">
                          {opp.compensation}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Detail Brief Panel */}
              <div className="lg:col-span-7 bg-card border border-line rounded-lg p-5 sm:p-8 lg:sticky lg:top-[76px]">
                {selectedOpp ? (
                  <div className="space-y-6">
                    <div className="border-b border-divider pb-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                        <span className="font-semibold text-ink">{selectedOpp.organization}</span>
                        <span className="font-mono tabular-nums">{selectedOpp.posted}</span>
                      </div>
                      <h2 className="font-display font-bold text-xl sm:text-2xl text-ink tracking-tight">
                        {selectedOpp.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-body">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-muted" />
                          {selectedOpp.location}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{selectedOpp.type}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono font-medium text-ink tabular-nums">
                          {selectedOpp.compensation}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted">Role brief</h3>
                      <p className="text-sm sm:text-[15px] leading-relaxed text-body">
                        {selectedOpp.description}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-muted">Core capabilities</h3>
                      <p className="text-sm text-ink font-medium">
                        {selectedOpp.skills.join('  ·  ')}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-divider space-y-3">
                      {!selectedOpp.applied ? (
                        <textarea
                          rows={2}
                          value={interestNote}
                          onChange={(e) => setInterestNote(e.target.value)}
                          placeholder="Optional note: links, relevant experience, or availability..."
                          className="w-full p-3 text-xs bg-input border border-line rounded-md text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none resize-none"
                        />
                      ) : (
                        opportunityNotes[selectedOpp.id] && (
                          <div className="p-3 rounded-md bg-subtle border border-divider space-y-1">
                            <p className="text-[11px] font-medium text-muted">Your submitted note</p>
                            <p className="text-xs text-body leading-relaxed">
                              {opportunityNotes[selectedOpp.id]}
                            </p>
                          </div>
                        )
                      )}

                      <div className="flex flex-wrap items-center gap-2.5">
                        {!selectedOpp.applied ? (
                          <button
                            type="button"
                            onClick={() => {
                              onApplyOpportunity(selectedOpp.id, interestNote.trim() || undefined);
                              setInterestNote('');
                            }}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium rounded-md transition-colors bg-brand text-brand-fg hover:bg-brand-hover cursor-pointer"
                          >
                            <span>Express interest</span>
                          </button>
                        ) : (
                          <>
                            <span className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-md bg-subtle text-ink border border-line-strong">
                              <Check className="w-3.5 h-3.5" />
                              <span>Interest submitted</span>
                            </span>
                            {onWithdrawOpportunity && (
                              <button
                                type="button"
                                onClick={() => onWithdrawOpportunity(selectedOpp.id)}
                                className="px-3.5 py-2.5 text-xs font-medium rounded-md border border-line text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              >
                                Withdraw interest
                              </button>
                            )}
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => onToggleOpportunitySave(selectedOpp.id)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                            selectedOpp.saved
                              ? 'bg-subtle border-line-strong text-ink'
                              : 'bg-card border-line text-body hover:text-ink hover:bg-surface-hover'
                          }`}
                        >
                          <Bookmark
                            className="w-3.5 h-3.5"
                            fill={selectedOpp.saved ? 'currentColor' : 'none'}
                          />
                          <span>{selectedOpp.saved ? 'Saved' : 'Save role'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-muted">Select an opportunity to inspect details.</p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PROJECTS: STRUCTURED SHARP GRID WITH STAGE BAR */}
      {activeTab === 'projects' && (
        projects.length === 0 ? (
          <div className="bg-card border border-line rounded-lg p-10 text-center text-sm text-muted">
            No active project builds yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((project) => {
              const pct =
                project.stage === 'Discovery' ? 35 : project.stage === 'Active Build' ? 68 : 90;
              return (
                <article
                  key={project.id}
                  className="bg-card border border-line rounded-lg p-5 sm:p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-ink">{project.stage}</span>
                      <span className="font-mono text-muted tabular-nums">
                        {project.teamCount} members
                      </span>
                    </div>
                    <div className="h-1 bg-subtle w-full rounded-full overflow-hidden">
                      <div
                        className="h-full bg-brand transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <h3 className="font-display font-semibold text-base text-ink pt-1">
                      {project.title}
                    </h3>
                    <p className="text-sm text-body leading-relaxed">{project.summary}</p>
                    <div className="text-xs text-muted pt-1 space-y-1">
                      <p>
                        Lead: <span className="text-ink font-medium">{project.lead}</span> ·{' '}
                        {project.commitment}
                      </p>
                      <p>Skills: {project.skillsNeeded.join(' · ')}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleProjectRequest(project.id)}
                    className={`w-full py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      project.requested
                        ? 'bg-subtle text-ink border border-line-strong'
                        : 'bg-brand text-brand-fg hover:bg-brand-hover'
                    }`}
                  >
                    {project.requested ? 'Request sent' : 'Request collaboration'}
                  </button>
                </article>
              );
            })}
          </div>
        )
      )}

      {/* DIRECTORY: MOBILE CARDS + DESKTOP TABLE */}
      {activeTab === 'network' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
              {availableSkills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() => setSkillFilter(skill)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    skillFilter === skill
                      ? 'bg-brand text-brand-fg border-brand'
                      : 'bg-card text-body border-line hover:border-line-strong'
                  }`}
                >
                  {skill}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64 shrink-0">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                placeholder="Search name or skill..."
                aria-label="Search directory"
                className="w-full h-9 pl-9 pr-3 text-xs bg-card border border-line rounded-md text-ink placeholder:text-muted focus:border-line-strong focus:outline-none"
              />
            </div>
          </div>

          {filteredPeople.length === 0 ? (
            <div className="bg-card border border-line rounded-lg p-10 text-center text-sm text-muted">
              No specialists match your search.
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden bg-card border border-line rounded-lg divide-y divide-divider">
                {filteredPeople.map((person) => (
                  <div key={person.id} className="p-4 space-y-3">
                    <button
                      type="button"
                      disabled={!onOpenMemberProfile}
                      onClick={() => onOpenMemberProfile?.(person.id)}
                      className="flex items-center gap-3 min-w-0 w-full text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                    >
                      <Avatar
                        name={person.name}
                        initials={person.initials}
                        src={person.avatarUrl}
                        toneClass={person.avatarTone}
                        size="md"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
                        <p className="text-xs text-body truncate">
                          {person.professionalTitle || person.headline}
                          {person.company ? ` · ${person.company}` : ''}
                        </p>
                        <p className="text-[11px] text-muted truncate">{person.location}</p>
                      </div>
                    </button>
                    {(person.skills || []).length > 0 && (
                      <p className="text-xs text-muted">{(person.skills || []).join(' · ')}</p>
                    )}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleConnect(person.id)}
                        className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                          person.connected
                            ? 'bg-subtle text-body border border-line'
                            : 'bg-brand text-brand-fg hover:bg-brand-hover'
                        }`}
                      >
                        {person.connected ? 'Friend' : 'Add friend'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartMessage(person.id)}
                        className="px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium border border-line text-body hover:text-ink rounded-md hover:bg-subtle cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block bg-card border border-line rounded-lg overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b border-line text-xs text-muted bg-subtle/60">
                      <th className="py-3 px-5 font-medium">Name</th>
                      <th className="py-3 px-4 font-medium">Role & Organization</th>
                      <th className="py-3 px-4 font-medium">Skills</th>
                      <th className="py-3 px-4 font-medium">Location</th>
                      <th className="py-3 px-5 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider text-sm">
                    {filteredPeople.map((person) => (
                      <tr key={person.id} className="hover:bg-surface-hover transition-colors">
                        <td className="py-3.5 px-5">
                          <button
                            type="button"
                            disabled={!onOpenMemberProfile}
                            onClick={() => onOpenMemberProfile?.(person.id)}
                            className="flex items-center gap-3 text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                          >
                            <Avatar
                              name={person.name}
                              initials={person.initials}
                              src={person.avatarUrl}
                              toneClass={person.avatarTone}
                              size="sm"
                            />
                            <span className="font-medium text-ink whitespace-nowrap">
                              {person.name}
                            </span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-body">
                          {person.professionalTitle || person.headline}
                          {person.company ? ` · ${person.company}` : ''}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-muted">
                          {(person.skills || []).join(', ')}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-muted whitespace-nowrap">
                          {person.location}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleConnect(person.id)}
                              className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                                person.connected
                                  ? 'bg-subtle text-body'
                                  : 'bg-brand text-brand-fg hover:bg-brand-hover'
                              }`}
                            >
                              {person.connected ? 'Friend' : 'Add friend'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onStartMessage(person.id)}
                              aria-label={`Message ${person.name}`}
                              className="p-1.5 border border-line text-body hover:text-ink rounded-md hover:bg-subtle cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Post Role Modal */}
      {showRoleModal && onCreateOpportunity && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Post a role"
          onClick={() => setShowRoleModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!roleTitle.trim() || !roleOrg.trim() || !roleDesc.trim()) {
                setRoleError('Enter a role title, organization, and description.');
                return;
              }
              setRoleError(null);
              onCreateOpportunity({
                title: roleTitle.trim(),
                organization: roleOrg.trim(),
                type: roleType,
                location: roleLoc.trim() || 'Remote',
                compensation: roleComp.trim() || 'Open / Discuss',
                description: roleDesc.trim(),
                skills: roleSkills
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              });
              setRoleTitle('');
              setRoleOrg('');
              setRoleComp('');
              setRoleSkills('');
              setRoleDesc('');
              setShowRoleModal(false);
              setActiveTab('opportunities');
            }}
            className="w-full max-w-lg bg-card border border-line rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-ink">Post an opportunity</h2>
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                aria-label="Close"
                className="p-1.5 text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 max-h-[70vh] overflow-y-auto thin-scroll">
              <input
                type="text"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Role title (e.g. Senior Frontend Engineer)"
                className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={roleOrg}
                  onChange={(e) => setRoleOrg(e.target.value)}
                  placeholder="Organization"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
                <select
                  value={roleType}
                  onChange={(e) => setRoleType(e.target.value as ProfessionalOpportunity['type'])}
                  aria-label="Role type"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:outline-none"
                >
                  <option>Full-time</option>
                  <option>Contract</option>
                  <option>Advisory</option>
                  <option>Fellowship</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={roleLoc}
                  onChange={(e) => setRoleLoc(e.target.value)}
                  placeholder="Location (e.g. Remote)"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
                <input
                  type="text"
                  value={roleComp}
                  onChange={(e) => setRoleComp(e.target.value)}
                  placeholder="Compensation (optional)"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>
              <input
                type="text"
                value={roleSkills}
                onChange={(e) => setRoleSkills(e.target.value)}
                placeholder="Skills (comma separated, e.g. React, TypeScript)"
                className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
              />
              <textarea
                rows={3}
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                placeholder="Describe the role, scope, and what success looks like..."
                className="w-full p-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none resize-none"
              />
              {roleError && <p className="text-xs text-rose-600">{roleError}</p>}
            </div>
            <div className="px-5 py-4 border-t border-divider flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="px-4 py-2 text-xs font-semibold text-body hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
              >
                Publish role
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Post Project Modal */}
      {showProjectModal && onCreateProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Post a project"
          onClick={() => setShowProjectModal(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (!projTitle.trim() || !projSummary.trim()) {
                setProjError('Enter a project title and summary.');
                return;
              }
              setProjError(null);
              onCreateProject({
                title: projTitle.trim(),
                lead: projLead.trim() || 'Community member',
                stage: projStage,
                commitment: projCommit.trim() || 'Flexible',
                summary: projSummary.trim(),
                skillsNeeded: projSkills
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean),
              });
              setProjTitle('');
              setProjLead('');
              setProjSkills('');
              setProjSummary('');
              setShowProjectModal(false);
              setActiveTab('projects');
            }}
            className="w-full max-w-lg bg-card border border-line rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-ink">Post a project build</h2>
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                aria-label="Close"
                className="p-1.5 text-muted hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 max-h-[70vh] overflow-y-auto thin-scroll">
              <input
                type="text"
                value={projTitle}
                onChange={(e) => setProjTitle(e.target.value)}
                placeholder="Project name"
                className="w-full h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={projLead}
                  onChange={(e) => setProjLead(e.target.value)}
                  placeholder="Project lead (optional)"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
                <select
                  value={projStage}
                  onChange={(e) => setProjStage(e.target.value as ProfessionalProject['stage'])}
                  aria-label="Project stage"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:outline-none"
                >
                  <option>Discovery</option>
                  <option>Active Build</option>
                  <option>Beta</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={projCommit}
                  onChange={(e) => setProjCommit(e.target.value)}
                  placeholder="Commitment (e.g. 5–8 hrs/wk)"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
                <input
                  type="text"
                  value={projSkills}
                  onChange={(e) => setProjSkills(e.target.value)}
                  placeholder="Skills needed (comma separated)"
                  className="h-10 px-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>
              <textarea
                rows={3}
                value={projSummary}
                onChange={(e) => setProjSummary(e.target.value)}
                placeholder="What are you building and who should join?"
                className="w-full p-3 text-sm bg-input border border-line rounded-lg text-ink focus:bg-card focus:border-line-strong focus:outline-none resize-none"
              />
              {projError && <p className="text-xs text-rose-600">{projError}</p>}
            </div>
            <div className="px-5 py-4 border-t border-divider flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowProjectModal(false)}
                className="px-4 py-2 text-xs font-semibold text-body hover:text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer"
              >
                Publish project
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

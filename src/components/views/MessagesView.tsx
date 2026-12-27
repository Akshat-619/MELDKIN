import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Phone, Plus, Search, Send, Video, X } from 'lucide-react';
import { DEPARTMENTS } from '../../data/seedData';
import type { Conversation, DepartmentId, PersonProfile } from '../../types/ecosystem';
import { Avatar } from '../common/Avatar';

interface MessagesViewProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onSendMessage: (conversationId: string, text: string) => void;
  onStartCall?: (conversationId: string, mode: 'voice' | 'video') => void;
  activeCallConvId?: string | null;
  onOpenActiveCall?: () => void;
  people?: PersonProfile[];
  onStartMessage?: (personId: string, department: DepartmentId) => void;
  onOpenMemberProfile?: (personId: string) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onSendMessage,
  onStartCall,
  activeCallConvId = null,
  onOpenActiveCall,
  people = [],
  onStartMessage,
  onOpenMemberProfile,
}) => {
  const [filterDept, setFilterDept] = useState<'all' | DepartmentId>('all');
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeConversationId));
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [newChatSearch, setNewChatSearch] = useState('');
  const [newChatDept, setNewChatDept] = useState<DepartmentId>('social');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      const deptMatch = filterDept === 'all' || c.contextDepartment === filterDept;
      const searchMatch =
        !q ||
        c.personName.toLowerCase().includes(q) ||
        c.roleLabel.toLowerCase().includes(q);
      return deptMatch && searchMatch;
    });
  }, [conversations, filterDept, search]);

  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) || filteredConversations[0] || null;

  const peopleChoices = useMemo(() => {
    const q = newChatSearch.trim().toLowerCase();
    return people.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.headline.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
    );
  }, [people, newChatSearch]);

  useEffect(() => {
    if (activeConversation) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeConversation?.id, activeConversation?.messages.length]);

  useEffect(() => {
    if (!newChatOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNewChatOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newChatOpen]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !draft.trim()) return;
    onSendMessage(activeConversation.id, draft.trim());
    setDraft('');
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-3.5 sm:py-6 space-y-4 sm:space-y-6">
      <header
        className={`border-b border-line pb-4 sm:pb-5 flex-col sm:flex-row sm:items-end justify-between gap-3 ${
          mobileShowThread && activeConversation ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="space-y-1.5">
          <p className="type-kicker">Inbox</p>
          <h1 className="type-page text-ink">Messages</h1>
          <p className="type-body text-muted">
            One inbox across all four spaces, tagged by where you connected.
          </p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-auto">
          <span className="type-meta hidden sm:inline">Synced live</span>
          {onStartMessage && people.length > 0 && (
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New chat</span>
            </button>
          )}
        </div>
      </header>

      <div
        className={`bg-card border border-line rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 ${
          mobileShowThread && activeConversation
            ? 'h-[calc(100dvh-176px-env(safe-area-inset-bottom))] min-h-[340px]'
            : 'h-[calc(100dvh-290px-env(safe-area-inset-bottom))] min-h-[340px]'
        } sm:h-[calc(100dvh-265px)] lg:h-[calc(100dvh-218px)]`}
      >
        {/* Conversation List */}
        <aside
          className={`md:col-span-4 border-r border-line flex flex-col min-h-0 ${
            mobileShowThread ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 sm:p-4 border-b border-divider space-y-3 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                aria-label="Search conversations"
                className="w-full h-9 pl-9 pr-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 thin-scroll">
              {(['all', 'chilling', 'educational', 'social', 'professional'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilterDept(id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    filterDept === id
                      ? 'bg-brand text-brand-fg'
                      : 'text-body hover:bg-subtle'
                  }`}
                >
                  {id === 'all' ? 'All' : DEPARTMENTS[id].name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll divide-y divide-divider">
            {filteredConversations.length === 0 ? (
              <div className="p-6 text-sm text-muted text-center space-y-3">
                <p>No matching conversations.</p>
                {onStartMessage && people.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNewChatOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-line text-ink rounded-lg hover:bg-subtle cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Start a chat</span>
                  </button>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = activeConversation?.id === conv.id;
                const lastMsg = conv.messages[conv.messages.length - 1];
                const dept = DEPARTMENTS[conv.contextDepartment];
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      setMobileShowThread(true);
                    }}
                    className={`w-full p-3.5 sm:p-4 text-left transition-colors flex items-start gap-3 cursor-pointer ${
                      isSelected ? 'bg-subtle' : 'hover:bg-subtle'
                    }`}
                  >
                    <Avatar
                      name={conv.personName}
                      initials={conv.personInitials}
                      src={conv.personAvatar}
                      toneClass={conv.personTone}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink truncate">
                          {conv.personName}
                        </p>
                        <span className="text-[11px] text-muted tabular-nums shrink-0">
                          {conv.lastTimestamp}
                        </span>
                      </div>
                      <p className="text-xs font-medium mt-0.5 truncate text-accent">
                        {dept.name} · {conv.roleLabel}
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-body truncate">
                          {lastMsg?.text || 'Start a conversation'}
                        </p>
                        {conv.unread > 0 && (
                          <span className="text-[11px] font-mono font-semibold text-brand-fg bg-brand rounded px-1.5 py-0.5 tabular-nums shrink-0">
                            {conv.unread}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat Thread */}
        <section
          className={`md:col-span-8 flex flex-col min-h-0 ${
            mobileShowThread ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center gap-3">
              <p className="text-sm font-medium text-ink">Pick a thread or start a new one</p>
              <p className="text-xs text-muted max-w-xs">
                Every direct conversation keeps its space label so you always remember how you connected.
              </p>
              {onStartMessage && people.length > 0 && (
                <button
                  type="button"
                  onClick={() => setNewChatOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-brand text-brand-fg rounded-lg hover:bg-brand-hover cursor-pointer mt-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New chat</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <header className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-divider flex items-center justify-between gap-3 shrink-0 bg-card">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    className="md:hidden p-1.5 -ml-1.5 text-body hover:bg-subtle rounded-lg cursor-pointer"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      activeConversation.personId && onOpenMemberProfile?.(activeConversation.personId)
                    }
                    disabled={!onOpenMemberProfile || !activeConversation.personId}
                    className="flex items-center gap-3 min-w-0 text-left enabled:cursor-pointer enabled:hover:opacity-80 transition-opacity"
                  >
                    <Avatar
                      name={activeConversation.personName}
                      initials={activeConversation.personInitials}
                      src={activeConversation.personAvatar}
                      toneClass={activeConversation.personTone}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <h2 className="text-sm font-display font-semibold text-ink truncate">
                        {activeConversation.personName}
                      </h2>
                      <p className="text-xs text-muted truncate">
                        {DEPARTMENTS[activeConversation.contextDepartment].name} context ·{' '}
                        {activeConversation.roleLabel}
                      </p>
                    </div>
                  </button>
                </div>

                {onStartCall && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {activeCallConvId === activeConversation.id && onOpenActiveCall ? (
                      <button
                        type="button"
                        onClick={onOpenActiveCall}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span>Return to call</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onStartCall(activeConversation.id, 'voice')}
                          disabled={Boolean(activeCallConvId && activeCallConvId !== activeConversation.id)}
                          title="Start voice call"
                          aria-label={`Voice call ${activeConversation.personName}`}
                          className="h-9 w-9 rounded-full border border-line bg-subtle/60 hover:bg-subtle text-body hover:text-ink inline-flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Phone className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartCall(activeConversation.id, 'video')}
                          disabled={Boolean(activeCallConvId && activeCallConvId !== activeConversation.id)}
                          title="Start video call"
                          aria-label={`Video call ${activeConversation.personName}`}
                          className="h-9 px-3 rounded-full bg-brand text-brand-fg hover:bg-brand-hover inline-flex items-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                        >
                          <Video className="w-4 h-4" />
                          <span className="hidden sm:inline">Video</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </header>

              <div className="flex-1 overflow-y-auto thin-scroll p-4 sm:p-5 space-y-4 bg-subtle/50">
                {activeConversation.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'me' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[84%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                        msg.sender === 'me'
                          ? 'bg-brand text-brand-fg rounded-br-md'
                          : 'bg-card border border-line text-ink rounded-bl-md'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="text-[11px] text-muted mt-1 px-1 tabular-nums">
                      {msg.timestamp}
                    </span>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSend}
                className="p-3.5 sm:p-4 border-t border-divider bg-card flex flex-col gap-1.5 shrink-0"
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="text"
                    maxLength={2000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activeConversation.personName}...`}
                    aria-label="Message input"
                    className="flex-1 h-10 px-3.5 text-sm bg-subtle border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none min-w-0"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="h-10 px-4 inline-flex items-center gap-1.5 text-sm font-medium bg-brand text-brand-fg rounded-lg hover:bg-brand-hover disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </div>
                {draft.length >= 1600 && (
                  <p className="text-[11px] font-mono text-muted text-right tabular-nums">
                    {draft.length}/2000
                  </p>
                )}
              </form>
            </>
          )}
        </section>
      </div>

      {/* New Chat Modal */}
      {newChatOpen && onStartMessage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setNewChatOpen(false)}
        >
          <div
            className="w-full max-w-md bg-card border border-line rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh]"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Start a new conversation"
          >
            <div className="px-5 py-4 border-b border-divider flex items-center justify-between">
              <div>
                <h2 className="font-display font-semibold text-base text-ink">New chat</h2>
                <p className="text-xs text-muted">Pick a member to open a direct thread.</p>
              </div>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                className="p-1.5 text-muted hover:text-ink hover:bg-subtle rounded-lg cursor-pointer"
                aria-label="Close new chat dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-divider space-y-3">
              <div className="relative">
                <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={newChatSearch}
                  onChange={(e) => setNewChatSearch(e.target.value)}
                  placeholder="Search members..."
                  autoFocus
                  className="w-full h-9 pl-9 pr-3 text-sm bg-input border border-line rounded-lg text-ink placeholder:text-muted focus:bg-card focus:border-line-strong focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-muted">Space context</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-1">
                  {(['chilling', 'educational', 'social', 'professional'] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setNewChatDept(id)}
                      className={`py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        newChatDept === id
                          ? 'bg-brand text-brand-fg border-brand'
                          : 'border-line text-body hover:bg-subtle'
                      }`}
                    >
                      {DEPARTMENTS[id].name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto thin-scroll divide-y divide-divider">
              {peopleChoices.length === 0 ? (
                <div className="p-6 text-sm text-muted text-center">
                  No members match your search.
                </div>
              ) : (
                peopleChoices.map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => {
                      onStartMessage(person.id, newChatDept);
                      setNewChatOpen(false);
                      setNewChatSearch('');
                      setMobileShowThread(true);
                    }}
                    className="w-full px-5 py-3.5 text-left hover:bg-subtle transition-colors flex items-center gap-3 cursor-pointer"
                  >
                    <Avatar
                      name={person.name}
                      initials={person.initials}
                      src={person.avatarUrl}
                      toneClass={person.avatarTone}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-ink truncate">{person.name}</p>
                      <p className="text-xs text-muted truncate">{person.headline}</p>
                    </div>
                    <span className="text-xs font-medium text-accent shrink-0">Chat</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

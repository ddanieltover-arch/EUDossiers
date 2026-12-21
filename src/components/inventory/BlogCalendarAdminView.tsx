import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, AlertTriangle, Power, BookOpen, ExternalLink } from 'lucide-react';
import calendarData from '../../../seo/content-calendar.json';
import blogConfig from '../../../seo/blog.config.json';
import keywordsData from '../../../seo/keywords.json';
import { BLOG_POSTS } from '../../data/blogData';

interface CalendarEntry {
  week: number;
  date: string;
  topicId: string;
  topic: string;
  primaryKeyword: string;
  contentType: string;
  targetPage: string;
  status: string;
  url: string;
  quarantineReason?: string;
  promotionChecklist?: string[];
}

export const BlogCalendarAdminView: React.FC = () => {
  const [statusFilter, setStatusFilter] = useState<'all' | 'scheduled' | 'published' | 'quarantined'>('all');
  const entries = (calendarData.entries || []) as CalendarEntry[];

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return entries;
    return entries.filter((e) => e.status === statusFilter);
  }, [entries, statusFilter]);

  const scheduledCount = entries.filter((e) => e.status === 'scheduled').length;
  const quarantinedCount = entries.filter((e) => e.status === 'quarantined').length;
  const thisWeekEntries = entries.filter((e) => e.week === 1);

  return (
    <div className="space-y-6">
      {/* Status & Kill Switch Banner */}
      <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#04928F]" />
            <h2 className="text-lg font-extrabold text-[var(--color-text-primary)]">
              Auto-Blog 12-Week Content Calendar
            </h2>
          </div>
          <p className="text-xs text-[var(--color-text-muted)]">
            Cadence: {blogConfig.postsPerWeek} posts/week ({blogConfig.publishDays.join(', ')} @ {blogConfig.publishTime} {blogConfig.timezone}) · Model: {blogConfig.llmModel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-bold ${
              blogConfig.enabled
                ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>Automation: {blogConfig.enabled ? 'ACTIVE' : 'PAUSED (Kill Switch)'}</span>
          </span>
          <span className="px-3 py-1.5 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-semibold">
            {BLOG_POSTS.length} Published · {scheduledCount} Scheduled · {quarantinedCount} Quarantined
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[var(--color-text-muted)]">This Week (Week 1)</div>
          <div className="text-xl font-black text-[var(--color-text-primary)]">{thisWeekEntries.length} Posts Planned</div>
          <div className="text-[11px] text-[var(--color-text-muted)]">Mon / Wed / Fri 09:00 CET</div>
        </div>
        <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[var(--color-text-muted)]">Keyword Registry ({keywordsData.mode})</div>
          <div className="text-xl font-black text-[#04928F]">{keywordsData.keywords.length} Primary Keywords</div>
          <div className="text-[11px] text-[var(--color-text-muted)]">Expanded across 3 intent angles each</div>
        </div>
        <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-4 space-y-1">
          <div className="text-xs text-[var(--color-text-muted)]">Needs Refresh (&gt;{blogConfig.refreshAfterDays}d)</div>
          <div className="text-xl font-black text-amber-500">{(calendarData.refreshCandidates || []).length} Articles</div>
          <div className="text-[11px] text-[var(--color-text-muted)]">Flagged for factual &amp; link review</div>
        </div>
      </div>

      {/* Schedule Table */}
      <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-[var(--color-text-primary)] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#04928F]" />
            <span>12-Week Schedule &amp; Promotion Checklist</span>
          </h3>
          <div className="flex gap-1.5 text-xs">
            {(['all', 'scheduled', 'published', 'quarantined'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-lg font-semibold capitalize cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[#04928F] text-white'
                    : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-muted)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                <th className="py-2 pr-3">Week / Date</th>
                <th className="py-2 pr-3">Topic &amp; Keyword</th>
                <th className="py-2 pr-3">Intent</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">PM Promotion Checklist</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.topicId} className="border-b border-[var(--color-border-subtle)] align-top">
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <div className="font-bold text-[var(--color-text-primary)]">W{item.week}</div>
                    <div className="text-[10px] text-[var(--color-text-muted)]">{item.date}</div>
                  </td>
                  <td className="py-2.5 pr-3 max-w-xs">
                    <div className="font-semibold text-[var(--color-text-primary)]">{item.topic}</div>
                    <div className="text-[10px] font-mono text-[#04928F] mt-0.5">{item.primaryKeyword}</div>
                    {item.quarantineReason && (
                      <div className="text-[10px] text-rose-500 mt-1 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{item.quarantineReason}</span>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-[var(--color-text-muted)]">{item.contentType}</td>
                  <td className="py-2.5 pr-3 font-mono text-[10px]">
                    <a href={item.targetPage} target="_blank" rel="noreferrer" className="text-[#04928F] hover:underline inline-flex items-center gap-0.5">
                      <span>{item.targetPage}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#04928F]/15 text-[#04928F]">
                      {item.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-[10px] text-[var(--color-text-muted)]">
                    {(item.promotionChecklist || []).map((c) => (
                      <div key={c} className="flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                        <span>{c}</span>
                      </div>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

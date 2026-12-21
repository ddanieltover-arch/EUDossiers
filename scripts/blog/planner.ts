import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { BLOG_POSTS } from '../../src/data/blogData';

export interface KeywordEntry {
  keyword: string;
  variants: string[];
  priority: number;
  intent: string;
  target: string;
  source: string;
}

export interface TopicItem {
  id: string;
  keyword: string;
  secondaryKeywords: string[];
  intent: 'commercial' | 'informational' | 'comparison';
  contentType: string;
  workingTitle: string;
  angle: string;
  questionsToAnswer: string[];
  targetPage: string;
  priority: number;
  status: 'queued' | 'scheduled' | 'drafting' | 'published' | 'quarantined' | 'needs-refresh' | 'archived';
  publishAt: string;
  url: string;
  week?: number;
}

export interface CalendarEntry {
  week: number;
  date: string;
  topicId: string;
  topic: string;
  primaryKeyword: string;
  contentType: string;
  targetPage: string;
  status: TopicItem['status'];
  url: string;
  wordCount?: number;
  gateSummary?: string;
  quarantineReason?: string;
  imagePath?: string;
  promotionChecklist: string[];
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 72);
}

function getNextPublishSlots(count: number, startFrom = new Date()): string[] {
  // Monday (1), Wednesday (3), Friday (5) at 09:00 CET
  const slots: string[] = [];
  const cursor = new Date(startFrom);
  cursor.setUTCHours(8, 0, 0, 0);
  while (slots.length < count) {
    const day = cursor.getUTCDay();
    if (day === 1 || day === 3 || day === 5) {
      slots.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return slots;
}

export function runPlanner(): { topics: TopicItem[]; calendar: CalendarEntry[] } {
  const keywordsRaw = fs.readFileSync('seo/keywords.json', 'utf-8');
  const keywordsJson = JSON.parse(keywordsRaw) as { keywords: KeywordEntry[] };
  const currentHash = crypto.createHash('sha256').update(keywordsRaw).digest('hex');

  const queuePath = 'seo/topic-queue.json';
  const existingQueueData: {
    keywordHash?: string;
    topics: TopicItem[];
  } = fs.existsSync(queuePath)
    ? JSON.parse(fs.readFileSync(queuePath, 'utf-8'))
    : { topics: [] };

  const activeKeywordsSet = new Set(keywordsJson.keywords.map((k) => k.keyword.toLowerCase()));
  const existingTopics = existingQueueData.topics || [];

  // Archive unpublished topics whose keyword was removed (never delete published posts)
  for (const t of existingTopics) {
    if (
      t.status !== 'published' &&
      t.status !== 'archived' &&
      !activeKeywordsSet.has(t.keyword.toLowerCase())
    ) {
      t.status = 'archived';
    }
  }

  // Flag aging published posts (>270 days) as needs-refresh
  const config = JSON.parse(fs.readFileSync('seo/blog.config.json', 'utf-8')) as {
    refreshAfterDays?: number;
  };
  const refreshCutoffMs = (config.refreshAfterDays || 270) * 86400_000;
  const nowMs = Date.now();
  const refreshCandidates = BLOG_POSTS.filter((p) => {
    const pubMs = new Date(p.publishDate).getTime();
    return Number.isFinite(pubMs) && nowMs - pubMs > refreshCutoffMs;
  }).map((p) => p.slug);

  // Expand keywords into 3 distinct angles each if not already present
  const angles: Array<{
    intent: TopicItem['intent'];
    contentType: string;
    titlePrefix: (kw: string) => string;
    angleDesc: string;
  }> = [
    {
      intent: 'informational',
      contentType: 'How-To & Technical Explainer',
      titlePrefix: (kw) => `Complete Technical Guide to ${kw.replace(/\b\w/g, (c) => c.toUpperCase())}`,
      angleDesc: 'Step-by-step physical, optical, and electronic inspection criteria.',
    },
    {
      intent: 'commercial',
      contentType: 'Procurement & Specification Guide',
      titlePrefix: (kw) => `Institutional Procurement & Specifications: ${kw.replace(/\b\w/g, (c) => c.toUpperCase())}`,
      angleDesc: 'Compliance team sourcing, bulk tier options, and dossier preparation.',
    },
    {
      intent: 'comparison',
      contentType: 'Comparison & FAQ Breakdown',
      titlePrefix: (kw) => `${kw.replace(/\b\w/g, (c) => c.toUpperCase())}: Standards Comparison & Key FAQs`,
      angleDesc: 'Side-by-side regulatory alignment and common inspection questions.',
    },
  ];

  const existingKeys = new Set(
    existingTopics.map((t) => `${t.keyword.toLowerCase()}::${t.intent}`)
  );
  const publishedSlugs = new Set(BLOG_POSTS.map((p) => p.slug));

  let addedCount = 0;
  for (const kw of keywordsJson.keywords) {
    for (const a of angles) {
      const composite = `${kw.keyword.toLowerCase()}::${a.intent}`;
      if (existingKeys.has(composite)) continue;
      const workingTitle = a.titlePrefix(kw.keyword);
      const slug = slugify(`${kw.keyword}-${a.intent}`);
      if (publishedSlugs.has(slug)) continue;

      existingTopics.push({
        id: `top-${crypto.createHash('md5').update(composite).digest('hex').slice(0, 8)}`,
        keyword: kw.keyword,
        secondaryKeywords: kw.variants || [],
        intent: a.intent,
        contentType: a.contentType,
        workingTitle,
        angle: a.angleDesc,
        questionsToAnswer: [
          `What standards govern ${kw.keyword}?`,
          `How do EU compliance teams verify ${kw.keyword}?`,
          `What documentation is required for ${kw.keyword}?`,
        ],
        targetPage: kw.target || '/catalogue',
        priority: kw.priority || 5,
        status: 'queued',
        publishAt: '',
        url: `/blog/${slug}`,
      });
      existingKeys.add(composite);
      addedCount++;
    }
  }

  if (existingQueueData.keywordHash !== currentHash) {
    const logLine = `[${new Date().toISOString()}] Keyword hash updated (${currentHash.slice(0, 12)}). Added ${addedCount} topics. Refresh candidates: ${refreshCandidates.length}\n`;
    fs.appendFileSync('seo/keyword-changes.log', logLine);
  }

  // Sort queued/scheduled topics by priority desc, preserving weekly mix (14-week / 36-slot plan)
  const activePool = existingTopics
    .filter((t) => t.status === 'queued' || t.status === 'scheduled')
    .sort((a, b) => b.priority - a.priority);

  const slots = getNextPublishSlots(36);
  const intentOrder: TopicItem['intent'][] = ['commercial', 'informational', 'comparison'];
  const scheduled: TopicItem[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < slots.length; i++) {
    const desiredIntent = intentOrder[i % 3];
    const match =
      activePool.find((t) => !usedIds.has(t.id) && t.intent === desiredIntent) ||
      activePool.find((t) => !usedIds.has(t.id));
    if (!match) break;
    usedIds.add(match.id);
    match.status = 'scheduled';
    match.publishAt = slots[i];
    match.week = Math.floor(i / 3) + 1;
    scheduled.push(match);
  }

  fs.writeFileSync(
    queuePath,
    JSON.stringify({ keywordHash: currentHash, updatedAt: new Date().toISOString(), topics: existingTopics }, null, 2)
  );

  // Build 12-week content calendar combining published/quarantined + scheduled
  const calendar: CalendarEntry[] = existingTopics
    .filter((t) => t.status === 'published' || t.status === 'quarantined' || t.status === 'scheduled')
    .sort((a, b) => (a.publishAt || '9999').localeCompare(b.publishAt || '9999'))
    .slice(0, 48)
    .map((t, idx) => ({
      week: t.week || Math.floor(idx / 3) + 1,
      date: t.publishAt || new Date().toISOString().slice(0, 10),
      topicId: t.id,
      topic: t.workingTitle,
      primaryKeyword: t.keyword,
      contentType: t.contentType,
      targetPage: t.targetPage,
      status: t.status,
      url: t.url,
      promotionChecklist: [
        'Share on LinkedIn / X with UTM',
        'Include in weekly WhatsApp broadcast',
        `Verify internal link to ${t.targetPage}`,
      ],
    }));

  fs.writeFileSync(
    'seo/content-calendar.json',
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        timezone: 'Europe/Berlin',
        postsPerWeek: 3,
        refreshCandidates,
        entries: calendar,
      },
      null,
      2
    )
  );

  // Readable CONTENT_CALENDAR.md for PM visibility
  const mdLines = [
    '# Eudossier 12-Week Auto-Blog Content Calendar',
    '',
    `Updated: ${new Date().toISOString()} · Cadence: 3 posts/week (Mon/Wed/Fri 09:00 CET) · Queue size: ${existingTopics.filter((t) => t.status === 'queued' || t.status === 'scheduled').length}`,
    '',
    '| Week | Date | Status | Intent | Title | Primary Keyword | Target |',
    '|---|---|---|---|---|---|---|',
    ...calendar.map(
      (c) =>
        `| W${c.week} | ${c.date} | ${c.status} | ${c.contentType} | ${c.topic} | \`${c.primaryKeyword}\` | ${c.targetPage} |`
    ),
    '',
  ];
  fs.writeFileSync('CONTENT_CALENDAR.md', mdLines.join('\n'));

  return { topics: existingTopics, calendar };
}

if (import.meta.url === `file://${path.resolve(process.argv[1] || '')}` || process.argv[1]?.endsWith('planner.ts')) {
  const { topics, calendar } = runPlanner();
  console.log(`Planner complete: ${topics.length} total topics, ${calendar.length} calendar entries written.`);
}

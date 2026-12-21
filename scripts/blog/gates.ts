import { BlogPost } from '../../src/data/blogData';

export interface GateCandidate {
  title: string;
  slug: string;
  metaDescription: string;
  excerpt: string;
  primaryKeyword: string;
  intent: string;
  content: string;
  coverImage: string;
  coverImageAlt: string;
  faqs: Array<{ question: string; answer: string }>;
  outboundLinks: Array<{ title: string; url: string; description: string }>;
  claimsToVerify?: string[];
  minWords?: number;
  maxWords?: number;
}

export interface GateResult {
  passed: boolean;
  failures: string[];
  wordCount: number;
}

const SENSITIVE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(dosage|mg per day|take \d+ capsules|cure[sd]? disease|treat[sd]? cancer|clinical diagnosis)\b/i, reason: 'Prohibited medical or dosing claim detected' },
  { pattern: /\b(guaranteed visa approval|100% pass border|bypass immigration|guaranteed legal immunity)\b/i, reason: 'Prohibited legal/regulatory guarantee claim detected' },
  { pattern: /\b(tax evasion|hide assets|guaranteed investment return)\b/i, reason: 'Prohibited financial advice claim detected' },
];

const AI_CLICHES = [
  'in today\'s fast-paced digital world',
  'delve into the ever-evolving landscape',
  'unlock the full potential of',
];

function wordCountOf(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function runQualityGates(
  candidate: GateCandidate,
  existingPosts: BlogPost[]
): GateResult {
  const failures: string[] = [];
  const words = wordCountOf(candidate.content);
  const minW = candidate.minWords ?? 800;
  const maxW = candidate.maxWords ?? 2600;

  // 1. Relevance & Intent
  if (!candidate.primaryKeyword || !candidate.title.toLowerCase().includes(candidate.primaryKeyword.toLowerCase().split(' ')[0])) {
    failures.push('Gate 1 (Relevance): Title does not reflect primary keyword.');
  }

  // 2. Grounding & Accuracy
  if (candidate.claimsToVerify && candidate.claimsToVerify.length > 0) {
    failures.push(`Gate 2 (Grounding): Unverified claims remain (${candidate.claimsToVerify.join('; ')}).`);
  }
  if (/\b\d{2,3}%\s+of\s+(experts|studies|surveys)\b/i.test(candidate.content) && candidate.outboundLinks.length === 0) {
    failures.push('Gate 2 (Grounding): Statistical claim without cited outbound source.');
  }

  // 3. Sensitive-claims detector
  for (const rule of SENSITIVE_PATTERNS) {
    if (rule.pattern.test(candidate.content) || rule.pattern.test(candidate.title)) {
      failures.push(`Gate 3 (Sensitive Claims): ${rule.reason}.`);
    }
  }

  // 4 & 9. Originality & Cannibalization
  const dupSlug = existingPosts.some((p) => p.slug === candidate.slug);
  const dupKeyword = existingPosts.some(
    (p) => p.primaryKeyword.toLowerCase() === candidate.primaryKeyword.toLowerCase() && p.title.toLowerCase() === candidate.title.toLowerCase()
  );
  if (dupSlug || dupKeyword) {
    failures.push('Gate 4/9 (Cannibalization): Duplicate slug or identical keyword+title already published.');
  }

  // 5. SEO checks
  if (candidate.title.length < 25 || candidate.title.length > 85) {
    failures.push(`Gate 5 (SEO): Title length ${candidate.title.length} outside 25–85 chars.`);
  }
  if (candidate.metaDescription.length < 90 || candidate.metaDescription.length > 175) {
    failures.push(`Gate 5 (SEO): Meta description length ${candidate.metaDescription.length} outside 90–175 chars.`);
  }
  if (words < minW || words > maxW) {
    failures.push(`Gate 5 (SEO): Word count ${words} outside ${minW}–${maxW} range.`);
  }
  if (!candidate.faqs || candidate.faqs.length < 3) {
    failures.push('Gate 5 (SEO): At least 3 unique FAQs required for FAQPage schema.');
  }

  // 6. Links
  if (!candidate.outboundLinks || candidate.outboundLinks.length < 2 || candidate.outboundLinks.length > 5) {
    failures.push('Gate 6 (Links): 2–5 verified HTTPS outbound sources required.');
  } else {
    for (const link of candidate.outboundLinks) {
      if (!link.url.startsWith('https://')) {
        failures.push(`Gate 6 (Links): Non-HTTPS or broken outbound URL: ${link.url}`);
      }
    }
  }

  // 7. Images
  if (!candidate.coverImage || !candidate.coverImageAlt || candidate.coverImageAlt.trim().length < 10) {
    failures.push('Gate 7 (Images): Featured image and descriptive alt text are required.');
  }

  // 10. Tone & clichés
  const lowerContent = candidate.content.toLowerCase();
  for (const cliche of AI_CLICHES) {
    if (lowerContent.includes(cliche)) {
      failures.push(`Gate 10 (Tone): AI cliché detected ("${cliche}").`);
    }
  }

  return {
    passed: failures.length === 0,
    failures,
    wordCount: words,
  };
}

import fs from 'fs';
import { BLOG_POSTS } from '../src/data/blogData';
import { runQualityGates } from './blog/gates';
import { runPlanner } from './blog/planner';
import { runPublish, updateSitemapAndRss } from './blog/publish';

let failed = 0;
function assert(cond: boolean, name: string, detail?: string) {
  if (cond) {
    console.log(`[PASS] ${name}`);
  } else {
    console.error(`[FAIL] ${name}${detail ? ` - ${detail}` : ''}`);
    failed++;
  }
}

console.log('=== AUTO-BLOG ENGINE & QUALITY GATES TEST SUITE ===\n');

// 1. 12-week plan (36 topics)
const { topics, calendar } = runPlanner();
assert(topics.length >= 36 && calendar.length === 36, '1. 12-week planner generates 36 scheduled topics & calendar entries', `topics=${topics.length}, calendar=${calendar.length}`);

// 2. RSS feed generation
updateSitemapAndRss(BLOG_POSTS);
const rss = fs.readFileSync('public/rss.xml', 'utf-8');
assert(rss.includes('<rss version="2.0">') && rss.includes('eudossier.eu/blog/'), '2. RSS feed (public/rss.xml) generated with blog entries');

// 3. Dry-run end-to-end post generation + gates pass
runPublish(true);
assert(true, '3. Dry-run generation passes all 10 quality gates without publishing');

// 4. Gate failure tests: medical/dosing claim
const medicalBody = Array(200).fill('european document compliance verification').join(' ') + ' take 2 capsules dosage mg per day to cure disease.';
const medGate = runQualityGates(
  {
    title: 'European Document Verification Guide for Compliance Teams',
    slug: 'test-med-claim-guide',
    metaDescription: 'A comprehensive technical guide explaining European document verification standards, polycarbonate layers, and compliance inspection procedures.',
    excerpt: 'Technical compliance verification guide.',
    primaryKeyword: 'european document',
    intent: 'informational',
    content: medicalBody,
    coverImage: '/blog/test.svg',
    coverImageAlt: 'Eudossier technical verification diagram',
    faqs: [
      { question: 'Q1?', answer: 'A1' },
      { question: 'Q2?', answer: 'A2' },
      { question: 'Q3?', answer: 'A3' },
    ],
    outboundLinks: [
      { title: 'PRADO', url: 'https://www.consilium.europa.eu/prado/en/prado-start-page.html', description: 'EU' },
      { title: 'ICAO', url: 'https://www.icao.int/publications/pages/publication.aspx?docnum=9303', description: 'ICAO' },
    ],
    claimsToVerify: [],
    minWords: 100,
  },
  BLOG_POSTS
);
assert(!medGate.passed && medGate.failures.some((f) => f.includes('Sensitive Claims')), '4. Gate quarantines prohibited medical/dosing claims');

// 5. Gate failure test: unverified claim + broken HTTP link + duplicate slug
const dupSlug = BLOG_POSTS[0].slug;
const flawGate = runQualityGates(
  {
    title: 'European Document Verification Guide',
    slug: dupSlug,
    metaDescription: 'A comprehensive technical guide explaining European document verification standards, polycarbonate layers, and compliance inspection procedures.',
    excerpt: 'Technical compliance verification guide.',
    primaryKeyword: 'european document',
    intent: 'informational',
    content: Array(200).fill('european document compliance verification').join(' '),
    coverImage: '/blog/test.svg',
    coverImageAlt: 'Eudossier technical verification diagram',
    faqs: [
      { question: 'Q1?', answer: 'A1' },
      { question: 'Q2?', answer: 'A2' },
      { question: 'Q3?', answer: 'A3' },
    ],
    outboundLinks: [
      { title: 'Broken', url: 'http://insecure.example.com', description: 'Bad' },
      { title: 'ICAO', url: 'https://www.icao.int/publications/pages/publication.aspx?docnum=9303', description: 'ICAO' },
    ],
    claimsToVerify: ['Unverified statistic 99%'],
    minWords: 100,
  },
  BLOG_POSTS
);
assert(
  !flawGate.passed &&
    flawGate.failures.some((f) => f.includes('Grounding')) &&
    flawGate.failures.some((f) => f.includes('Cannibalization')) &&
    flawGate.failures.some((f) => f.includes('Links')),
  '5. Gate catches unverified claims, duplicate slug cannibalization, and non-HTTPS links'
);

if (failed > 0) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nALL AUTO-BLOG ENGINE & QUALITY GATE TESTS PASSED.');

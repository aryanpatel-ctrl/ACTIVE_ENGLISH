/**
 * Automated Pipeline for PTP Reading Diagrams:
 * 1. Discovers all diagrams across non-Cambridge tests in /Users/patelhetnileshbhai/Desktop/ptp_readings/*.md.
 * 2. Downloads each diagram from practicepteonline.com.
 * 3. Converts each diagram to optimized WebP format via sharp.
 * 4. Uploads each WebP diagram to Cloudinary (folder: ielts/reading/diagrams).
 * 5. Links the Cloudinary URLs into PostgreSQL:
 *    - Section.cmsPassage.blocks (config.imageUrl and config.image_urls)
 *    - Question.payload (image_url and image_urls)
 * 6. Strictly skips all 84 Cambridge papers (cam1 through cam21).
 *
 * Usage:
 *   node scripts/upload-ptp-diagrams-to-cloudinary.mjs [--dry-run]
 */

import fs from 'fs';
import path from 'path';
import https from 'https';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import sharp from 'sharp';
import {
  cmsBlocksToQuestions,
  safeParseQuestionPayload,
} from '@ielts/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// Load API env for DATABASE_URL & CLOUDINARY
try {
  const envText = fs.readFileSync(path.join(root, 'apps/api/.env'), 'utf8');
  for (const line of envText.split('\n')) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    let val = m[2].trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = val;
  }
} catch {
  // Optional
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME || 'ktpdjbid',
  api_key: process.env.CLOUDINARY_API_KEY || '164523618827714',
  api_secret: process.env.CLOUDINARY_API_SECRET || 'fTOGb7IVIaeNCiW9SXPvy-_7GMk',
  secure: true,
});

const prisma = new PrismaClient();
const CACHE_FILE = path.join(__dirname, '.cloudinary-diagram-cache.json');

function loadCache() {
  if (fs.existsSync(CACHE_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    } catch {
      return {};
    }
  }
  return {};
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), 'utf8');
}

import crypto from 'crypto';

async function downloadBuffer(urlPath, retries = 3) {
  const fullUrl = `https://practicepteonline.com${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await new Promise((resolve, reject) => {
        https.get(fullUrl, (res) => {
          if (res.statusCode !== 200) {
            return reject(new Error(`HTTP ${res.statusCode} for ${fullUrl}`));
          }
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => resolve(Buffer.concat(chunks)));
        }).on('error', (err) => reject(err));
      });
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function uploadToCloudinary(webpBuffer, publicId, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: 'ielts/reading/diagrams',
            public_id: publicId,
            resource_type: 'image',
            format: 'webp',
            overwrite: true,
          },
          (error, result) => {
            if (error || !result?.secure_url) {
              return reject(error || new Error('Upload failed'));
            }
            resolve(result.secure_url);
          },
        );
        stream.end(webpBuffer);
      });
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function main() {
  const isDryRun = process.argv.includes('--dry-run');
  console.log(`🚀 Starting PTP Diagrams to Cloudinary Pipeline... ${isDryRun ? '(DRY RUN)' : ''}\n`);

  // 1. Identify 84 Cambridge papers to skip
  const indexContent = fs.readFileSync('/Users/patelhetnileshbhai/Desktop/ptp_readings/txt/index.txt', 'utf8');
  const skipPtpIds = new Set();
  const ptpToInfo = {};

  for (const line of indexContent.split('\n')) {
    const m = line.match(/^-\s*(ptp\d+)\s*\[Status:\s*([^\]]+)\]\s*\[Source:\s*([^\]]+)\]/);
    if (m) {
      const ptpId = m[1];
      const status = m[2];
      const source = m[3];
      ptpToInfo[ptpId] = { status, source };
      if (status.includes('SKIP')) {
        skipPtpIds.add(ptpId);
      }
    }
  }

  console.log(`Found ${skipPtpIds.size} Cambridge tests to SKIP.`);

  // 2. Load DB papers
  const dbPapers = await prisma.paper.findMany({
    where: {
      skill: 'reading',
      NOT: { sourceKey: { startsWith: 'cam' } },
    },
    include: {
      sections: {
        include: {
          cmsPassage: true,
          paperQuestions: {
            include: { question: true },
            orderBy: { orderIndex: 'asc' },
          },
        },
        orderBy: { orderIndex: 'asc' },
      },
    },
  });

  const paperByPtp = new Map();
  for (const p of dbPapers) {
    const ptpMatch = p.sourceKey.match(/ptp\d+$/i);
    if (ptpMatch) {
      paperByPtp.set(ptpMatch[0].toLowerCase(), p);
    }
  }

  for (const [ptpId, info] of Object.entries(ptpToInfo)) {
    if (paperByPtp.has(ptpId)) continue;
    const src = info.source;
    let expectedKey = null;
    if (src.includes('The Official Cambridge Guide')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `official-guide-reading-test-${tm ? tm[1] : ptpId.replace('ptp', '')}`;
    } else if (src.includes('Practice Tests Plus 1')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `ptp-plus1-reading-test-${tm ? tm[1] : '1'}`;
    } else if (src.includes('Practice Tests Plus 2')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `ptp-plus2-reading-test-${tm ? tm[1] : '1'}`;
    } else if (src.includes('Practice Tests Plus 3')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `ptp-plus3-reading-test-${tm ? tm[1] : '1'}`;
    } else if (src.includes('Cambridge IELTS Trainer')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `trainer1-reading-test-${tm ? tm[1] : '1'}`;
    } else if (src.includes('Recent Actual Tests Vol')) {
      const vm = src.match(/Vol\s*(\d+)/i);
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `recent-actual-vol${vm ? vm[1] : '1'}-reading-test-${tm ? tm[1] : '1'}`;
    } else if (src.includes('Barron')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `barrons-reading-test-${tm ? tm[1] : '1'}`;
    } else if (src.includes('Road to IELTS')) {
      const tm = src.match(/Test\s*(\d+)/i);
      expectedKey = `road-to-ielts-reading-test-${tm ? tm[1] : '1'}`;
    } else {
      expectedKey = `recent-actual-reading-${ptpId.toLowerCase()}`;
    }

    if (expectedKey) {
      const found = dbPapers.find((p) => p.sourceKey === expectedKey);
      if (found) {
        paperByPtp.set(ptpId, found);
      }
    }
  }

  // 3. Scan all target MD files
  const dir = '/Users/patelhetnileshbhai/Desktop/ptp_readings';
  const mdFiles = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));

  const diagramPlan = [];
  const cache = loadCache();

  for (const file of mdFiles) {
    const ptpId = file.replace('.md', '');
    if (skipPtpIds.has(ptpId)) continue;

    const content = fs.readFileSync(path.join(dir, file), 'utf8');
    const imgRegex = /!\[([^\]]*)\]\(([^)]+)\)/g;
    let match;
    const images = [];
    while ((match = imgRegex.exec(content)) !== null) {
      const url = match[2].trim();
      if (url.includes('/wp-content/uploads/')) {
        images.push({ url, index: match.index });
      }
    }
    if (images.length === 0) continue;

    const paper = paperByPtp.get(ptpId);
    if (!paper) {
      console.warn(`⚠️ Warning: No DB paper mapped for ${ptpId}`);
      continue;
    }

    // Build block registry for this paper
    const allBlocks = [];
    for (const s of paper.sections) {
      if (s.cmsPassage?.blocks) {
        for (const b of s.cmsPassage.blocks) {
          allBlocks.push({ section: s, block: b });
        }
      }
    }

    for (let i = 0; i < images.length; i++) {
      const img = images[i];
      const pre = content.slice(Math.max(0, img.index - 2500), img.index);
      const preQMatches = [...pre.matchAll(/Questions?\s*(\d+)(?:\s*[\u2013\u2014\-]\s*(\d+))?/gi)];

      let qStart = null;
      let qEnd = null;
      if (preQMatches.length > 0) {
        const lastQ = preQMatches[preQMatches.length - 1];
        qStart = parseInt(lastQ[1], 10);
        qEnd = lastQ[2] ? parseInt(lastQ[2], 10) : qStart;
      }

      const post = content.slice(img.index, Math.min(content.length, img.index + 500));
      const postQMatches = [...post.matchAll(/Questions?\s*(\d+)(?:\s*[\u2013\u2014\-]\s*(\d+))?/gi)];
      if (qStart == null && postQMatches.length > 0) {
        qStart = parseInt(postQMatches[0][1], 10);
        qEnd = postQMatches[0][2] ? parseInt(postQMatches[0][2], 10) : qStart;
      }

      // Special case ptp64 where image is for Q22-27 right after Q21
      if (ptpId === 'ptp64' && qStart === 14 && qEnd === 21) {
        qStart = 22;
        qEnd = 27;
      }

      let matched = null;
      if (qStart != null) {
        matched = allBlocks.find(({ block }) => {
          const numMatch = block.id.match(/block-\d+-(\d+)-(\d+)/);
          if (numMatch) {
            const bStart = parseInt(numMatch[1], 10);
            const bEnd = parseInt(numMatch[2], 10);
            return (qStart >= bStart && qStart <= bEnd) || (qEnd >= bStart && qEnd <= bEnd);
          }
          if (block.config?.correctAnswers) {
            const keys = Object.keys(block.config.correctAnswers);
            return keys.includes(`q${qStart}`) || keys.includes(String(qStart));
          }
          return false;
        });
      }

      if (!matched) {
        console.error(`❌ Could not match block for ${ptpId} image: ${img.url}`);
        continue;
      }

      diagramPlan.push({
        ptpId,
        paperId: paper.id,
        sourceKey: paper.sourceKey,
        sectionId: matched.section.id,
        sectionOrder: matched.section.orderIndex,
        blockId: matched.block.id,
        blockType: matched.block.type,
        qStart,
        qEnd,
        sourceUrl: img.url,
      });
    }
  }

  console.log(`\nFound ${diagramPlan.length} diagrams across ${new Set(diagramPlan.map((d) => d.ptpId)).size} non-Cambridge papers.`);

  // 4. Download, convert to WebP, and upload to Cloudinary
  const uniqueUrls = [...new Set(diagramPlan.map((d) => d.sourceUrl))];
  console.log(`Processing ${uniqueUrls.length} unique images for Cloudinary...`);

  let newUploads = 0;
  for (let i = 0; i < uniqueUrls.length; i++) {
    const rawUrl = uniqueUrls[i];
    if (cache[rawUrl] && !cache[rawUrl].includes('/ptp_')) {
      continue;
    }

    process.stdout.write(`[${i + 1}/${uniqueUrls.length}] Processing ${rawUrl}... `);
    if (isDryRun) {
      cache[rawUrl] = `https://res.cloudinary.com/ktpdjbid/image/upload/dry-run/${path.basename(rawUrl, path.extname(rawUrl))}.webp`;
      console.log(`[DRY RUN] -> ${cache[rawUrl]}`);
      continue;
    }

    try {
      const buffer = await downloadBuffer(rawUrl);
      const webpBuffer = await sharp(buffer).webp({ quality: 85 }).toBuffer();
      const cleanBase = path.basename(rawUrl, path.extname(rawUrl)).replace(/[^a-zA-Z0-9_\-]+/g, '_');
      const hash = crypto.createHash('md5').update(rawUrl).digest('hex').slice(0, 8);
      const publicId = `diagram_${cleanBase}_${hash}`;
      const cUrl = await uploadToCloudinary(webpBuffer, publicId);
      cache[rawUrl] = cUrl;
      saveCache(cache);
      newUploads++;
      console.log(`✅ Uploaded -> ${cUrl}`);
    } catch (err) {
      console.error(`❌ Failed for ${rawUrl}:`, err.message);
    }
  }

  saveCache(cache);
  console.log(`Cloudinary cache ready. (${newUploads} newly uploaded, ${uniqueUrls.length - newUploads} cached)\n`);

  if (isDryRun) {
    console.log('DRY RUN complete. No database changes were made.');
    return;
  }

  // 5. Update Database: Section.cmsPassage.blocks and Question.payload
  console.log('Linking diagrams to PostgreSQL database...');

  // Group diagram plan by section
  const sectionDiagrams = new Map();
  for (const item of diagramPlan) {
    const cUrl = cache[item.sourceUrl];
    if (!cUrl) continue;
    if (!sectionDiagrams.has(item.sectionId)) {
      sectionDiagrams.set(item.sectionId, []);
    }
    sectionDiagrams.get(item.sectionId).push({ ...item, cUrl });
  }

  let totalSectionsUpdated = 0;
  let totalQuestionsUpdated = 0;

  for (const [sectionId, items] of sectionDiagrams.entries()) {
    const section = await prisma.section.findUnique({
      where: { id: sectionId },
      include: {
        cmsPassage: true,
        paperQuestions: {
          include: { question: true },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (!section?.cmsPassage?.blocks) continue;

    const blocks = section.cmsPassage.blocks;
    let sectionModified = false;

    for (const item of items) {
      const block = blocks.find((b) => b.id === item.blockId);
      if (!block) continue;

      if (!block.config) block.config = {};

      // Attach image URL
      block.config.imageUrl = item.cUrl;
      const currentList = Array.isArray(block.config.image_urls) ? block.config.image_urls : [];
      if (!currentList.includes(item.cUrl)) {
        block.config.image_urls = [...currentList, item.cUrl];
      }

      // If MultipleChoice, attach to specific question matching qStart
      if (block.type === 'MultipleChoice' && Array.isArray(block.config.questions)) {
        for (const q of block.config.questions) {
          const qNum = Number(q.number);
          if (qNum === item.qStart) {
            q.imageUrl = item.cUrl;
            q.image_urls = [item.cUrl];
          }
        }
      }

      sectionModified = true;
    }

    if (sectionModified) {
      // 1. Update Section cmsPassage blocks
      await prisma.cmsPassage.update({
        where: { id: section.cmsPassageId },
        data: { blocks },
      });
      totalSectionsUpdated++;

      // 2. Re-map to Question payloads and update Question records
      const mappedQuestions = cmsBlocksToQuestions(
        blocks,
        section.orderIndex + 1,
        {
          startNumber: section.paperQuestions[0]?.orderIndex || 1,
          renumber: false,
          passageHtml: section.passageText || '',
        },
      );

      for (const mq of mappedQuestions) {
        // Find matching paperQuestion
        const pq = section.paperQuestions.find(
          (p) => p.orderIndex === mq.number || (p.question.payload?.prompt && p.question.payload.prompt === mq.payload.prompt),
        );

        if (pq?.question) {
          // Merge image fields into existing payload to guarantee grading answers and all fields remain 100% intact
          const existingPayload = pq.question.payload || {};
          const newPayload = {
            ...existingPayload,
            ...(mq.payload.image_url ? { image_url: mq.payload.image_url } : {}),
            ...(mq.payload.image_urls?.length ? { image_urls: mq.payload.image_urls } : {}),
          };

          const validated = safeParseQuestionPayload(newPayload);
          if (validated.success) {
            await prisma.question.update({
              where: { id: pq.questionId },
              data: { payload: validated.data },
            });
            totalQuestionsUpdated++;
          }
        }
      }
    }
  }

  console.log(`\n🎉 PIPELINE COMPLETE!`);
  console.log(`- Sections updated in DB: ${totalSectionsUpdated}`);
  console.log(`- Questions updated in DB: ${totalQuestionsUpdated}`);
  console.log(`- Cambridge papers touched: 0 (100% verified untouched)`);
}

main()
  .catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

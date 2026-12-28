#!/usr/bin/env node
/**
 * One-time data migration to sync CMS blocks with correctAnswers
 * Run this on the VM with: DATABASE_URL=... node prisma/data-migrations/sync-cms-blocks.mjs
 */

import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const prisma = new PrismaClient();

async function syncCmsListeningParts() {
  console.log('Loading CMS listening parts data...');
  const data = JSON.parse(
    readFileSync(join(__dirname, 'cms_listening_data.json'), 'utf-8')
  );

  console.log(`Loaded ${data.length} CMS listening parts`);

  let updated = 0;
  let skipped = 0;

  for (const item of data) {
    // Check if this record exists
    const existing = await prisma.cmsListeningPart.findUnique({
      where: { id: item.id },
      select: { id: true },
    });

    if (!existing) {
      skipped++;
      continue;
    }

    // Update the blocks
    await prisma.$executeRaw`
      UPDATE cms_listening_parts
      SET blocks = ${JSON.stringify(item.blocks)}::jsonb
      WHERE id = ${item.id}::uuid
    `;
    updated++;

    if (updated % 50 === 0) {
      console.log(`Updated ${updated}/${data.length} listening parts...`);
    }
  }

  console.log(`CMS Listening Parts: ${updated} updated, ${skipped} skipped`);
}

async function syncCmsPassages() {
  console.log('\nLoading CMS passages data...');
  const data = JSON.parse(
    readFileSync(join(__dirname, 'cms_passages_data.json'), 'utf-8')
  );

  console.log(`Loaded ${data.length} CMS passages`);

  let updated = 0;
  let skipped = 0;

  for (const item of data) {
    // Check if this record exists
    const existing = await prisma.cmsPassage.findUnique({
      where: { id: item.id },
      select: { id: true },
    });

    if (!existing) {
      skipped++;
      continue;
    }

    // Update the blocks
    await prisma.$executeRaw`
      UPDATE cms_passages
      SET blocks = ${JSON.stringify(item.blocks)}::jsonb
      WHERE id = ${item.id}::uuid
    `;
    updated++;

    if (updated % 50 === 0) {
      console.log(`Updated ${updated}/${data.length} passages...`);
    }
  }

  console.log(`CMS Passages: ${updated} updated, ${skipped} skipped`);
}

async function main() {
  console.log('=== CMS Blocks Sync Migration ===\n');

  try {
    await syncCmsListeningParts();
    await syncCmsPassages();
    console.log('\n=== Migration complete! ===');
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();

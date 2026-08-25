#!/usr/bin/env node
/**
 * Validate reading papers against the Cambridge CBT format lock.
 * Also verifies the 5 golden cam-*.json files match content/reading/cambridge.lock.json.
 *
 * Usage:
 *   node scripts/validate-cambridge-papers.cjs           # validate + check lock
 *   node scripts/validate-cambridge-papers.cjs --write   # regenerate lock from golden 5
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const readingDir = path.join(root, 'content/reading');
const lockPath = path.join(readingDir, 'cambridge.lock.json');

// Ensure shared package is built
require(path.join(root, 'packages/shared/dist/ptp-finalize.js'));
const { finalizePtpPaper, mapPtpPaper, CAMBRIDGE_GOLDEN_PAPERS } = require(
  path.join(root, 'packages/shared/dist'),
);

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function fingerprint(mapped) {
  const primitives = {};
  const questionTypes = {};
  for (const q of mapped.questions) {
    primitives[q.payload.primitive] = (primitives[q.payload.primitive] || 0) + 1;
    questionTypes[q.questionType] = (questionTypes[q.questionType] || 0) + 1;
  }
  const answerSlots = mapped.questions.reduce(
    (sum, q) => sum + (q.numbers?.length ?? 1),
    0,
  );
  return {
    sourceKey: mapped.sourceKey,
    answerSlots,
    bankItems: mapped.questions.length,
    primitives,
    questionTypes,
  };
}

function buildLockEntry(file) {
  const filePath = path.join(readingDir, file);
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  finalizePtpPaper(raw, { strict: true, cambridge: true, expectQuestionCount: 40 });
  const mapped = mapPtpPaper(raw);
  const fp = fingerprint(mapped);
  return {
    file,
    sourceKey: fp.sourceKey,
    sha256: sha256File(filePath),
    answerSlots: fp.answerSlots,
    bankItems: fp.bankItems,
    primitives: fp.primitives,
    questionTypes: fp.questionTypes,
  };
}

function writeLock() {
  const papers = CAMBRIDGE_GOLDEN_PAPERS.map((file) => buildLockEntry(file));
  const lock = {
    version: 1,
    lockedAt: new Date().toISOString(),
    description:
      'Golden Cambridge Academic Reading papers. Format lock: import refuses any paper that fails finalizePtpPaper({ cambridge: true }). Do not edit these JSON files without re-running: node scripts/validate-cambridge-papers.cjs --write',
    papers,
  };
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  console.log(`Wrote ${lockPath} (${papers.length} golden papers)`);
  for (const p of papers) {
    console.log(`  🔒 ${p.file}  sha256=${p.sha256.slice(0, 12)}…  slots=${p.answerSlots}`);
  }
}

function checkLock() {
  if (!fs.existsSync(lockPath)) {
    throw new Error(
      `Missing ${lockPath}. Run: node scripts/validate-cambridge-papers.cjs --write`,
    );
  }
  const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  let drift = 0;
  for (const expected of lock.papers) {
    const filePath = path.join(readingDir, expected.file);
    if (!fs.existsSync(filePath)) {
      console.error(`✗ LOCK missing file: ${expected.file}`);
      drift += 1;
      continue;
    }
    const actualHash = sha256File(filePath);
    if (actualHash !== expected.sha256) {
      console.error(
        `✗ LOCK DRIFT ${expected.file}: sha256 changed (re-lock with --write only after intentional format update)`,
      );
      console.error(`    expected ${expected.sha256}`);
      console.error(`    actual   ${actualHash}`);
      drift += 1;
      continue;
    }
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const mapped = mapPtpPaper(raw);
    const fp = fingerprint(mapped);
    if (fp.answerSlots !== expected.answerSlots || fp.bankItems !== expected.bankItems) {
      console.error(
        `✗ LOCK DRIFT ${expected.file}: mapped shape changed (slots ${fp.answerSlots} vs ${expected.answerSlots})`,
      );
      drift += 1;
      continue;
    }
    console.log(`✓ locked ${expected.file}`);
  }
  if (drift) {
    throw new Error(`${drift} golden paper(s) drifted from cambridge.lock.json`);
  }
}

function validateAll() {
  const files = fs
    .readdirSync(readingDir)
    .filter((f) => /^(ptp-\d+|cam-c\d+-t\d+)\.json$/i.test(f))
    .sort();
  let failed = 0;
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(readingDir, file), 'utf8'));
    try {
      finalizePtpPaper(raw, { strict: true, cambridge: true, expectQuestionCount: 40 });
      console.log(`✓ format OK  ${file}`);
    } catch (err) {
      failed += 1;
      console.error(`✗ format FAIL ${file}`);
      console.error(String(err.message).split('\n').slice(0, 12).join('\n'));
    }
  }
  if (failed) {
    throw new Error(
      `${failed}/${files.length} paper(s) failed Cambridge format — DB import blocked`,
    );
  }
  console.log(`\nAll ${files.length} papers pass Cambridge format lock.`);
}

const write = process.argv.includes('--write');
try {
  if (write) {
    writeLock();
  }
  validateAll();
  checkLock();
  console.log('\nCambridge format lock: PASS');
} catch (err) {
  console.error('\n' + err.message);
  process.exitCode = 1;
}

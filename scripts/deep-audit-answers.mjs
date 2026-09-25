import { PrismaClient } from '@prisma/client';
import fs from 'fs';

const prisma = new PrismaClient();

async function runAudit() {
  console.log('=== STARTING 100% COMPREHENSIVE AUDIT OF ALL ANSWERS AND OPTIONS ===\n');

  const findings = {
    questionPayload: [],
    cmsPassageBlocks: [],
    cmsListeningBlocks: [],
  };

  // 1. Audit Question.payload across all questions in the database
  console.log('--- Auditing Question.payload across all questions ---');
  const questions = await prisma.question.findMany({
    include: {
      paperQuestions: {
        include: {
          paper: {
            select: { sourceKey: true, skill: true, title: true }
          }
        }
      }
    }
  });

  console.log(`Auditing ${questions.length} questions in Question table...`);

  for (const q of questions) {
    const payload = q.payload;
    if (!payload || typeof payload !== 'object') {
      findings.questionPayload.push({
        questionId: q.id,
        issue: 'Payload is null or not an object',
      });
      continue;
    }

    const papers = q.paperQuestions.map(pq => `${pq.paper?.sourceKey || pq.paper?.title} (Q#${pq.orderIndex})`).join(', ') || 'Unlinked';
    const prim = payload.primitive;

    if (prim === 'radio_select') {
      const options = payload.options || [];
      const optIds = options.map(o => String(o.id));
      const optLabels = options.map(o => String(o.label || ''));
      const optTexts = options.map(o => String(o.text || ''));
      const ans = String(payload.correct_answer ?? '').trim();

      if (!ans) {
        findings.questionPayload.push({
          questionId: q.id,
          paper: papers,
          primitive: prim,
          issue: 'Missing correct_answer',
        });
      } else if (!optIds.includes(ans)) {
        const matchesText = optTexts.find(t => t.toLowerCase() === ans.toLowerCase()) ||
                            optLabels.find(l => l.toLowerCase() === ans.toLowerCase());
        findings.questionPayload.push({
          questionId: q.id,
          paper: papers,
          primitive: prim,
          issue: `correct_answer "${ans}" is NOT in option IDs [${optIds.join(', ')}]`,
          matchesText: matchesText ? `Matches option text/label: "${matchesText}"` : 'NO MATCH',
          options: payload.options,
        });
      }

      // Check for synthetic/dummy options like "Option A, B"
      for (const opt of options) {
        const text = opt.text || opt.label || '';
        const id = String(opt.id || '');
        if (/^option\s+[a-z][,/]/i.test(text) || /[,/]/.test(id)) {
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Synthetic/dummy option: id="${id}", text="${text}"`,
          });
        }
      }
    }

    if (prim === 'checkbox_multi') {
      const options = payload.options || [];
      const optIds = options.map(o => String(o.id));
      const optTexts = options.map(o => String(o.text || ''));
      const answers = (payload.correct_answers || []).map(a => String(a).trim());

      if (!answers || answers.length === 0) {
        findings.questionPayload.push({
          questionId: q.id,
          paper: papers,
          primitive: prim,
          issue: 'Missing correct_answers array or empty',
        });
      }

      for (const ans of answers) {
        if (!optIds.includes(ans)) {
          const matchesText = optTexts.find(t => t.toLowerCase() === ans.toLowerCase());
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `correct_answer "${ans}" NOT in option IDs [${optIds.join(', ')}]`,
            matchesText: matchesText ? `Matches option text: "${matchesText}"` : 'NO MATCH',
            options: payload.options,
          });
        }
      }

      for (const opt of options) {
        const text = opt.text || opt.label || '';
        const id = String(opt.id || '');
        if (/^option\s+[a-z][,/]/i.test(text) || /[,/]/.test(id)) {
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Synthetic/dummy option in Checkbox: id="${id}", text="${text}"`,
          });
        }
      }
    }

    if (prim === 'classification_grid') {
      const catIds = (payload.categories || []).map(c => String(c.id));
      const catLabels = (payload.categories || []).map(c => String(c.label || ''));

      for (const item of payload.items || []) {
        const catAns = String(item.correct_category_id ?? '').trim();
        if (!catAns) {
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Item "${item.id}" (${item.text}) has empty correct_category_id`,
          });
        } else if (!catIds.includes(catAns)) {
          const matchesLabel = catLabels.find(l => l.toLowerCase() === catAns.toLowerCase());
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Item "${item.id}" correct_category_id "${catAns}" NOT in categories [${catIds.join(', ')}]`,
            matchesLabel: matchesLabel ? `Matches category label: "${matchesLabel}"` : 'NO MATCH',
          });
        }
      }
    }

    if (prim === 'drag_drop_bank') {
      const bankIds = (payload.bank || []).map(b => String(b.id));
      const bankTexts = (payload.bank || []).map(b => String(b.text || b.label || ''));

      for (const blank of payload.blanks || []) {
        const bAns = String(blank.correct_answer ?? '').trim();
        if (!bAns) {
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Blank "${blank.id}" has empty correct_answer`,
          });
        } else if (!bankIds.includes(bAns)) {
          const matchesText = bankTexts.find(t => t.toLowerCase() === bAns.toLowerCase());
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Blank "${blank.id}" correct_answer "${bAns}" NOT in bank IDs [${bankIds.join(', ')}]`,
            matchesText: matchesText ? `Matches bank text: "${matchesText}"` : 'NO MATCH',
          });
        }
      }
    }

    if (prim === 'text_blank' || prim === 'diagram_label') {
      for (const blank of payload.blanks || []) {
        const answers = (blank.correct_answers || []).filter(Boolean);
        if (answers.length === 0) {
          findings.questionPayload.push({
            questionId: q.id,
            paper: papers,
            primitive: prim,
            issue: `Blank "${blank.id}" has NO correct_answers`,
          });
        }
      }
    }
  }

  // 2. Audit CmsPassage blocks
  console.log('\n--- Auditing CmsPassage.blocks across all passages ---');
  const passages = await prisma.cmsPassage.findMany({
    include: {
      sections: {
        include: {
          paper: { select: { sourceKey: true, title: true } }
        }
      }
    }
  });

  for (const p of passages) {
    const paperName = p.sections.map(s => s.paper?.sourceKey || s.paper?.title).join(', ') || 'Unlinked';
    const blocks = Array.isArray(p.blocks) ? p.blocks : [];

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const b = blocks[bIdx];
      const bType = b.type;
      const bId = b.id || `block-${bIdx}`;

      // MultipleChoice
      if (bType === 'MultipleChoice' || bType === 'SingleChoice') {
        // Can have b.config.questions OR b.questions OR top-level options
        const questionsList = b.config?.questions || b.questions || (b.options ? [b] : []);
        for (const qItem of questionsList) {
          const qId = qItem.id || qItem.number || bId;
          const options = qItem.options || b.config?.options || b.options || [];
          const optIds = options.map(o => String(o.id || o.label || o.value || o));
          const optTexts = options.map(o => String(o.text || o.label || o));
          const ans = qItem.correctAnswer ?? qItem.answer ?? b.correctAnswer ?? b.answer;

          // Check dummy options
          for (const opt of options) {
            const optStr = typeof opt === 'string' ? opt : (opt.text || opt.label || '');
            const optId = typeof opt === 'string' ? opt : (opt.id || '');
            if (/^option\s+[a-z][,/]/i.test(optStr) || /[,/]/.test(optId)) {
              findings.cmsPassageBlocks.push({
                passageId: p.id,
                passageTitle: p.title,
                paper: paperName,
                blockId: bId,
                qId,
                blockType: bType,
                issue: `Synthetic/dummy option: id="${optId}", text="${optStr}"`,
              });
            }
          }

          if (ans != null) {
            const ansStr = String(ans).trim();
            if (ansStr.length > 5 && !optIds.includes(ansStr)) {
              const matchesText = optTexts.find(t => t.toLowerCase() === ansStr.toLowerCase());
              findings.cmsPassageBlocks.push({
                passageId: p.id,
                passageTitle: p.title,
                paper: paperName,
                blockId: bId,
                qId,
                blockType: bType,
                issue: `Answer "${ansStr}" looks like full text! Options: [${optIds.join(', ')}]`,
                matchesText: matchesText ? `Matches option text: "${matchesText}"` : 'NO MATCH',
              });
            } else if (!optIds.includes(ansStr) && !optIds.map(i => i.toUpperCase()).includes(ansStr.toUpperCase())) {
              findings.cmsPassageBlocks.push({
                passageId: p.id,
                passageTitle: p.title,
                paper: paperName,
                blockId: bId,
                qId,
                blockType: bType,
                issue: `Answer "${ansStr}" NOT in options [${optIds.join(', ')}]`,
              });
            }
          }
        }
      }

      // CheckboxMultipleChoice
      if (bType === 'CheckboxMultipleChoice') {
        const questionsList = b.config?.questions || b.questions || (b.options ? [b] : []);
        for (const qItem of questionsList) {
          const qId = qItem.id || qItem.number || bId;
          const options = qItem.options || b.config?.options || b.options || [];
          const optIds = options.map(o => String(o.id || o.label || o.value || o));
          const optTexts = options.map(o => String(o.text || o.label || o));
          const ans = qItem.correctAnswers ?? qItem.answers ?? (qItem.correctAnswer ? [qItem.correctAnswer] : (b.answers || []));

          for (const opt of options) {
            const optStr = typeof opt === 'string' ? opt : (opt.text || opt.label || '');
            const optId = typeof opt === 'string' ? opt : (opt.id || '');
            if (/^option\s+[a-z][,/]/i.test(optStr) || /[,/]/.test(optId)) {
              findings.cmsPassageBlocks.push({
                passageId: p.id,
                passageTitle: p.title,
                paper: paperName,
                blockId: bId,
                qId,
                blockType: bType,
                issue: `Synthetic/dummy option in Checkbox: id="${optId}", text="${optStr}"`,
              });
            }
          }

          for (const a of ans) {
            const aStr = String(a).trim();
            if (aStr.length > 5 && !optIds.includes(aStr)) {
              findings.cmsPassageBlocks.push({
                passageId: p.id,
                passageTitle: p.title,
                paper: paperName,
                blockId: bId,
                qId,
                blockType: bType,
                issue: `Checkbox answer "${aStr}" looks like full text! Options: [${optIds.join(', ')}]`,
              });
            } else if (!optIds.includes(aStr) && !optIds.map(i => i.toUpperCase()).includes(aStr.toUpperCase())) {
              findings.cmsPassageBlocks.push({
                passageId: p.id,
                passageTitle: p.title,
                paper: paperName,
                blockId: bId,
                qId,
                blockType: bType,
                issue: `Checkbox answer "${aStr}" NOT in options [${optIds.join(', ')}]`,
              });
            }
          }
        }
      }

      // MatchingTable
      if (bType === 'MatchingTable') {
        const options = (b.config?.options || b.options || []).map(o => String(o.id || o.label || o.value || o).toUpperCase());
        const statements = b.statements || b.config?.statements || [];
        for (const st of statements) {
          const stAns = String(st.answer ?? st.correctAnswer ?? '').trim().toUpperCase();
          if (stAns && !options.includes(stAns)) {
            findings.cmsPassageBlocks.push({
              passageId: p.id,
              passageTitle: p.title,
              paper: paperName,
              blockId: bId,
              qId: st.id || st.number,
              blockType: bType,
              issue: `Statement "${st.id || st.number}" answer "${stAns}" NOT in MatchingTable options [${options.join(', ')}]`,
            });
          }
        }
      }

      // Classification
      if (bType === 'Classification') {
        const options = (b.config?.options || b.options || []).map(o => String(o.id || o.label || o.value || o).trim().toUpperCase());
        const statements = b.statements || b.config?.statements || [];
        for (const st of statements) {
          const stAns = String(st.answer ?? st.correctAnswer ?? '').trim().toUpperCase();
          if (stAns && !options.includes(stAns)) {
            findings.cmsPassageBlocks.push({
              passageId: p.id,
              passageTitle: p.title,
              paper: paperName,
              blockId: bId,
              qId: st.id || st.number,
              blockType: bType,
              issue: `Classification statement "${st.id || st.number}" answer "${stAns}" NOT in options [${options.join(', ')}]`,
            });
          }
        }
      }

      // HeadingsList
      if (bType === 'HeadingsList') {
        const headings = b.headings || b.config?.headings || b.options || [];
        const seenIds = new Set();
        for (const h of headings) {
          const hId = String(h.id || h.value || '').toUpperCase();
          const hText = String(h.text || h.label || '');
          if (seenIds.has(hId)) {
            findings.cmsPassageBlocks.push({
              passageId: p.id,
              passageTitle: p.title,
              paper: paperName,
              blockId: bId,
              blockType: bType,
              issue: `Duplicate heading ID: "${hId}"`,
            });
          }
          seenIds.add(hId);
          if (/^heading\s+[a-z0-9]/i.test(hText)) {
            findings.cmsPassageBlocks.push({
              passageId: p.id,
              passageTitle: p.title,
              paper: paperName,
              blockId: bId,
              blockType: bType,
              issue: `Dummy heading text: "${hText}" (id=${hId})`,
            });
          }
        }

        const paragraphs = b.paragraphs || b.config?.paragraphs || [];
        const validHIds = headings.map(h => String(h.id || h.value || '').toUpperCase());
        for (const pItem of paragraphs) {
          const pAns = String(pItem.answer ?? pItem.correctAnswer ?? '').trim().toUpperCase();
          if (pAns && !validHIds.includes(pAns)) {
            findings.cmsPassageBlocks.push({
              passageId: p.id,
              passageTitle: p.title,
              paper: paperName,
              blockId: bId,
              qId: pItem.id || pItem.number,
              blockType: bType,
              issue: `Heading answer "${pAns}" NOT in headings [${validHIds.join(', ')}]`,
            });
          }
        }
      }

      // DragAndDropSummary
      if (bType === 'DragAndDropSummary') {
        const bank = b.options || b.config?.options || b.bank || b.config?.bank || [];
        const bankIds = bank.map(item => String(item.id || item.value || item).toUpperCase());
        const blanks = b.blanks || b.config?.blanks || [];
        for (const bl of blanks) {
          const blAns = String(bl.answer ?? bl.correctAnswer ?? '').trim().toUpperCase();
          if (blAns && !bankIds.includes(blAns)) {
            findings.cmsPassageBlocks.push({
              passageId: p.id,
              passageTitle: p.title,
              paper: paperName,
              blockId: bId,
              qId: bl.id || bl.number,
              blockType: bType,
              issue: `DragAndDrop blank "${bl.id || bl.number}" answer "${blAns}" NOT in bank [${bankIds.join(', ')}]`,
            });
          }
        }
      }
    }
  }

  // 3. Audit CmsListeningPart blocks
  console.log('\n--- Auditing CmsListeningPart.blocks across all listening parts ---');
  const listeningParts = await prisma.cmsListeningPart.findMany({
    include: {
      sections: {
        include: {
          paper: { select: { sourceKey: true, title: true } }
        }
      }
    }
  });

  for (const lp of listeningParts) {
    const paperName = lp.sections.map(s => s.paper?.sourceKey || s.paper?.title).join(', ') || 'Unlinked';
    const blocks = Array.isArray(lp.blocks) ? lp.blocks : [];

    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      const b = blocks[bIdx];
      const bType = b.type;
      const bId = b.id || `block-${bIdx}`;

      if (bType === 'MultipleChoice' || bType === 'SingleChoice') {
        const questionsList = b.config?.questions || b.questions || (b.options ? [b] : []);
        for (const qItem of questionsList) {
          const options = qItem.options || b.config?.options || b.options || [];
          const optIds = options.map(o => String(o.id || o.label || o.value || o));
          const ans = qItem.correctAnswer ?? qItem.answer ?? b.correctAnswer ?? b.answer;
          if (ans != null && String(ans).trim() !== '') {
            const ansStr = String(ans).trim();
            if (!optIds.includes(ansStr) && !optIds.map(i => i.toUpperCase()).includes(ansStr.toUpperCase())) {
              findings.cmsListeningBlocks.push({
                listeningPartId: lp.id,
                paper: paperName,
                blockId: bId,
                blockType: bType,
                issue: `Listening MCQ answer "${ansStr}" NOT in options [${optIds.join(', ')}]`,
              });
            }
          }
        }
      }

      if (bType === 'DragAndDropSummary') {
        const bank = b.options || b.config?.options || b.bank || b.config?.bank || [];
        const bankIds = bank.map(item => String(item.id || item.value || item).toUpperCase());
        const blanks = b.blanks || b.config?.blanks || [];
        for (const bl of blanks) {
          const blAns = String(bl.answer ?? bl.correctAnswer ?? '').trim().toUpperCase();
          if (blAns && !bankIds.includes(blAns)) {
            findings.cmsListeningBlocks.push({
              listeningPartId: lp.id,
              paper: paperName,
              blockId: bId,
              blockType: bType,
              issue: `Listening DragAndDrop blank answer "${blAns}" NOT in bank [${bankIds.join(', ')}]`,
            });
          }
        }
      }
    }
  }

  console.log('\n=== AUDIT RESULTS SUMMARY ===');
  console.log(`Question Payload Findings: ${findings.questionPayload.length}`);
  console.log(`CmsPassage Block Findings: ${findings.cmsPassageBlocks.length}`);
  console.log(`CmsListening Block Findings: ${findings.cmsListeningBlocks.length}`);

  fs.writeFileSync('audit_findings.json', JSON.stringify(findings, null, 2));
  console.log('Saved detailed findings to audit_findings.json');
}

runAudit()
  .catch(err => {
    console.error('Audit failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

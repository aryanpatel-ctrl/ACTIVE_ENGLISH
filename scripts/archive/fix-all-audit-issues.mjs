import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('=== FIXING ALL AUDIT ISSUES ===\n');

  // ==========================================
  // 1. FIX 5 LISTENING TESTS WITH PLACEHOLDER ANSWERS
  // ==========================================
  console.log('1. Fixing 5 Cambridge Listening Tests...');

  const listeningFixes = [
    {
      sourceKey: 'cms-listening-1788283120558-30', // Cam 13 Test 1 Part 3 (Seed experiment)
      answers: { '26': 'G', '27': 'C', '28': 'H', '29': 'A', '30': 'E' },
    },
    {
      sourceKey: 'cms-listening-1788283136974-41', // Cam 12 Test 3 Part 3 (Tourism case study)
      answers: { '21': 'C', '22': 'E', '23': 'H', '24': 'B', '25': 'A', '26': 'F' },
    },
    {
      sourceKey: 'cms-listening-1788283103777-18', // Cam 19 Test 3 Part 3 (Mice sugar experiment)
      answers: { '26': 'C', '27': 'H', '28': 'E', '29': 'B', '30': 'F' },
    },
    {
      sourceKey: 'cms-listening-1788283157438-52', // Cam 12 Test 2 Part 3 (Vikings paper)
      answers: { '26': 'E', '27': 'G', '28': 'D', '29': 'C', '30': 'A' },
    },
    {
      sourceKey: 'cms-listening-1788283179966-64', // Cam 21 Test 2 Part 3 (Food product project)
      answers: { '27': 'C', '28': 'D', '29': 'F', '30': 'A' },
    },
  ];

  for (const fix of listeningFixes) {
    const paper = await prisma.paper.findUnique({
      where: { sourceKey: fix.sourceKey },
      include: {
        sections: { include: { cmsListeningPart: true } },
        paperQuestions: { include: { question: true } },
      },
    });

    if (!paper) {
      console.warn(`Listening paper ${fix.sourceKey} not found!`);
      continue;
    }

    // Update Question.payload
    for (const pq of paper.paperQuestions) {
      const q = pq.question;
      const payload = q.payload;
      if (payload?.primitive === 'drag_drop_bank' && payload.blanks) {
        let changed = false;
        const newBlanks = payload.blanks.map((b) => {
          if (fix.answers[b.id]) {
            changed = true;
            return { ...b, correct_answer: fix.answers[b.id] };
          }
          return b;
        });

        if (changed) {
          await prisma.question.update({
            where: { id: q.id },
            data: {
              payload: { ...payload, blanks: newBlanks },
            },
          });
          console.log(`   Updated Question.payload for ${fix.sourceKey} Q#${pq.orderIndex}`);
        }
      }
    }

    // Update CmsListeningPart.blocks
    for (const section of paper.sections) {
      if (!section.cmsListeningPart) continue;
      const blocks = section.cmsListeningPart.blocks;
      if (!Array.isArray(blocks)) continue;

      let blocksChanged = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.type === 'DragAndDropSummary') {
          const config = b.config || {};
          const blanks = config.blanks || b.blanks;
          if (Array.isArray(blanks)) {
            blocksChanged = true;
            const updatedBlanks = blanks.map((bl) => {
              const num = bl.number || bl.id;
              if (fix.answers[String(num)]) {
                return { ...bl, answer: fix.answers[String(num)], correctAnswer: fix.answers[String(num)] };
              }
              return bl;
            });
            return {
              ...b,
              blanks: updatedBlanks,
              config: { ...config, blanks: updatedBlanks },
            };
          }
        }
        return b;
      });

      if (blocksChanged) {
        await prisma.cmsListeningPart.update({
          where: { id: section.cmsListeningPart.id },
          data: { blocks: updatedBlocks },
        });
        console.log(`   Updated CmsListeningPart.blocks for ${fix.sourceKey}`);
      }
    }
  }

  // ==========================================
  // 2. FIX 9 PTP PAPERS WITH SYNTHETIC OPTIONS IN CMS PASSAGE BLOCKS
  // ==========================================
  console.log('\n2. Syncing clean options & answers into CMS passage blocks for 9 PTP papers...');
  const ptpKeys = [
    'recent-actual-reading-ptp179',
    'recent-actual-reading-ptp180',
    'recent-actual-reading-ptp181',
    'recent-actual-reading-ptp182',
    'recent-actual-reading-ptp216',
    'recent-actual-reading-ptp218',
    'recent-actual-reading-ptp219',
    'recent-actual-reading-ptp299',
    'recent-actual-reading-ptp301',
  ];

  for (const key of ptpKeys) {
    const paper = await prisma.paper.findUnique({
      where: { sourceKey: key },
      include: {
        sections: { include: { cmsPassage: true } },
        paperQuestions: { include: { question: true } },
      },
    });

    if (!paper) continue;

    for (const section of paper.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let sectionModified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.type === 'MultipleChoice') {
          const config = b.config || {};
          const qs = config.questions || b.questions || [];
          let qsModified = false;

          const updatedQs = qs.map((q) => {
            const qNum = q.number || parseInt(String(q.id || '').replace(/\D/g, ''), 10);
            const pq = paper.paperQuestions.find((p) => p.orderIndex === qNum);
            if (!pq) return q;

            const pPayload = pq.question.payload;
            if (pPayload?.primitive === 'radio_select') {
              qsModified = true;
              sectionModified = true;
              // Clean options to match payload options
              const cleanOptions = (pPayload.options || []).map((o) => ({
                id: o.id,
                text: o.label || o.text || o.id,
              }));
              return {
                ...q,
                options: cleanOptions,
                answer: pPayload.correct_answer,
                correctAnswer: pPayload.correct_answer,
              };
            }
            return q;
          });

          if (qsModified) {
            return {
              ...b,
              questions: updatedQs,
              config: { ...config, questions: updatedQs },
            };
          }
        }
        return b;
      });

      if (sectionModified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log(`   Cleaned CMS blocks for ${key}`);
      }
    }
  }

  // ==========================================
  // 3. FIX BARRONS-READING-TEST-2 BLOCK-3-38-40
  // ==========================================
  console.log('\n3. Fixing barrons-reading-test-2 block-3-38-40...');
  const barrons = await prisma.paper.findUnique({
    where: { sourceKey: 'barrons-reading-test-2' },
    include: {
      sections: { include: { cmsPassage: true } },
      paperQuestions: { where: { orderIndex: 38 }, include: { question: true } },
    },
  });

  if (barrons) {
    const q38Payload = barrons.paperQuestions[0]?.question?.payload;
    for (const section of barrons.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-3-38-40' && b.type === 'CheckboxMultipleChoice') {
          modified = true;
          const config = b.config || {};
          const cleanOptions = (q38Payload?.options || []).map((o) => ({
            id: o.id,
            text: o.label || o.text,
          }));
          const cleanAnswers = q38Payload?.correct_answers || ['B', 'C', 'E'];
          const updatedQs = (config.questions || b.questions || []).map((q) => ({
            ...q,
            options: cleanOptions,
            answers: cleanAnswers,
            correctAnswers: cleanAnswers,
          }));
          return {
            ...b,
            questions: updatedQs,
            config: {
              ...config,
              questions: updatedQs,
            },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Fixed barrons-reading-test-2 block-3-38-40 to use clean A-F options and answers.');
      }
    }
  }

  // ==========================================
  // 4. FIX CAM4-READING-TEST-1 BLOCK-1-14-14
  // ==========================================
  console.log('\n4. Fixing cam4-reading-test-1 block-1-14-14...');
  const cam4Paper = await prisma.paper.findUnique({
    where: { sourceKey: 'cam4-reading-test-1' },
    include: {
      sections: { include: { cmsPassage: true } },
      paperQuestions: { where: { orderIndex: 14 }, include: { question: true } },
    },
  });

  if (cam4Paper) {
    const q14Payload = cam4Paper.paperQuestions[0]?.question?.payload;
    for (const section of cam4Paper.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-1-14-14') {
          modified = true;
          const config = b.config || {};
          const cleanOptions = (q14Payload?.options || []).map((o) => ({
            id: o.id,
            text: o.label || o.text,
          }));
          const instruction = 'Choose the correct letter, A, B, C, D or E.';
          const updatedQs = (config.questions || b.questions || []).map((q) => ({
            ...q,
            options: cleanOptions,
            answer: 'B',
            correctAnswer: 'B',
          }));
          return {
            ...b,
            questions: updatedQs,
            config: {
              ...config,
              instruction,
              questions: updatedQs,
            },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Added option E and updated instruction for cam4-reading-test-1 block-1-14-14.');
      }
    }
  }

  // ==========================================
  // 5. FIX CAM3-READING-TEST-4 BLOCK-1-1-5 (CLASSIFICATION CITIES)
  // ==========================================
  console.log('\n5. Fixing cam3-reading-test-4 block-1-1-5...');
  const cam3Paper4 = await prisma.paper.findUnique({
    where: { sourceKey: 'cam3-reading-test-4' },
    include: {
      sections: { include: { cmsPassage: true } },
      paperQuestions: { where: { orderIndex: 1 }, include: { question: true } },
    },
  });

  if (cam3Paper4) {
    const q1Payload = cam3Paper4.paperQuestions[0]?.question?.payload;
    const cleanCities = (q1Payload?.categories || []).map((c) => ({
      id: c.id,
      text: c.label || c.id,
    }));

    for (const section of cam3Paper4.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-1-1-5') {
          modified = true;
          const config = b.config || {};
          return {
            ...b,
            options: cleanCities,
            config: {
              ...config,
              options: cleanCities,
            },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Updated cam3-reading-test-4 block-1-1-5 with all 7 city options.');
      }
    }
  }

  // ==========================================
  // 6. FIX CAM3-READING-TEST-3 BLOCK-1-7-12
  // ==========================================
  console.log('\n6. Fixing cam3-reading-test-3 block-1-7-12 statement 12...');
  const cam3Paper3 = await prisma.paper.findUnique({
    where: { sourceKey: 'cam3-reading-test-3' },
    include: { sections: { include: { cmsPassage: true } } },
  });

  if (cam3Paper3) {
    for (const section of cam3Paper3.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-1-7-12') {
          modified = true;
          const config = b.config || {};
          const statements = (config.statements || b.statements || []).map((st) => {
            if (st.number === 12 || st.id === '12') {
              return { ...st, answer: 'SE', correctAnswer: 'SE' };
            }
            return st;
          });
          return {
            ...b,
            statements,
            config: { ...config, statements },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Normalized statement 12 answer to "SE" in cam3-reading-test-3 block-1-7-12.');
      }
    }
  }

  // ==========================================
  // 7. FIX CAM7-READING-TEST-4 BLOCK-3-35-40 (RESEARCHER E)
  // ==========================================
  console.log('\n7. Fixing cam7-reading-test-4 block-3-35-40 (Option E: None of the above)...');
  const cam7Paper4 = await prisma.paper.findUnique({
    where: { sourceKey: 'cam7-reading-test-4' },
    include: {
      sections: { include: { cmsPassage: true } },
      paperQuestions: { where: { orderIndex: 35 }, include: { question: true } },
    },
  });

  if (cam7Paper4) {
    // Update Question.payload
    const q35 = cam7Paper4.paperQuestions[0]?.question;
    if (q35) {
      const payload = q35.payload;
      const updatedCategories = (payload.categories || []).map((c) => {
        if (c.id === 'E') return { id: 'E', label: 'None of the above' };
        return c;
      });
      await prisma.question.update({
        where: { id: q35.id },
        data: { payload: { ...payload, categories: updatedCategories } },
      });
      console.log('   Updated Question.payload Q#35 category E to "None of the above".');
    }

    // Update CMS block
    for (const section of cam7Paper4.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-3-35-40') {
          modified = true;
          const config = b.config || {};
          const currentOpts = config.options || b.options || [];
          const hasE = currentOpts.some((o) => o.id === 'E');
          const cleanOpts = hasE
            ? currentOpts
            : [...currentOpts, { id: 'E', text: 'None of the above' }];
          return {
            ...b,
            options: cleanOpts,
            config: { ...config, options: cleanOpts },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Added Option E: "None of the above" to cam7-reading-test-4 block-3-35-40.');
      }
    }
  }

  // ==========================================
  // 8. EXPAND MATCHING TABLE OPTIONS FOR ALL CAMBRIDGE PARAGRAPH BLOCKS
  // ==========================================
  console.log('\n8. Expanding MatchingTable options for Cambridge paragraph matching blocks...');
  const camKeysToExpand = [
    'cam6-reading-test-1',
    'cam17-reading-test-4',
    'cam10-reading-test-3',
    'cam9-reading-test-4',
    'cam13-reading-test-3',
    'cam14-reading-test-3',
    'cam10-reading-test-4',
    'cam16-reading-test-3',
    'cam5-reading-test-1',
    'cam6-reading-test-3',
    'cam19-reading-test-3',
    'cam17-reading-test-3',
    'cam2-reading-test-4',
    'cam4-reading-test-2',
    'cam2-reading-test-3',
    'cam9-reading-test-2',
    'cam12-reading-test-2',
  ];

  for (const cKey of camKeysToExpand) {
    const paper = await prisma.paper.findUnique({
      where: { sourceKey: cKey },
      include: { sections: { include: { cmsPassage: true } } },
    });

    if (!paper) continue;

    for (const section of paper.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let sectionModified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.type === 'MatchingTable') {
          const config = b.config || {};
          const options = config.options || b.options || [];
          const statements = config.statements || b.statements || [];

          // Check if options are letters A..
          const isLetterBased = options.length > 0 && /^[A-Z]$/.test(options[0].id);
          if (isLetterBased) {
            // Find max letter needed
            let maxCharCode = 71; // 'G'
            for (const opt of options) {
              if (/^[A-Z]$/.test(opt.id)) {
                maxCharCode = Math.max(maxCharCode, opt.id.charCodeAt(0));
              }
            }
            for (const st of statements) {
              const ans = String(st.answer || st.correctAnswer || '').trim().toUpperCase();
              if (/^[A-Z]$/.test(ans)) {
                maxCharCode = Math.max(maxCharCode, ans.charCodeAt(0));
              }
            }

            if (maxCharCode > options.length + 64) {
              sectionModified = true;
              const newOptions = [];
              for (let code = 65; code <= maxCharCode; code++) {
                const letter = String.fromCharCode(code);
                const existing = options.find((o) => o.id === letter);
                newOptions.push(existing || { id: letter, text: `Paragraph ${letter}` });
              }
              return {
                ...b,
                options: newOptions,
                config: { ...config, options: newOptions },
              };
            }
          }
        }
        return b;
      });

      if (sectionModified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log(`   Expanded MatchingTable paragraph options for ${cKey}`);
      }
    }
  }

  // ==========================================
  // 9. FIX HEADINGS IN 5 PAPERS
  // ==========================================
  console.log('\n9. Fixing headings in 5 papers...');

  // 9a. ptp61: block-3-26-32
  const ptp61 = await prisma.paper.findUnique({
    where: { sourceKey: 'recent-actual-reading-ptp61' },
    include: { sections: { include: { cmsPassage: true } } },
  });
  if (ptp61) {
    for (const section of ptp61.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-3-26-32' && b.type === 'HeadingsList') {
          modified = true;
          const config = b.config || {};
          const cleanHeadings = [
            { id: 'A', text: 'Magic and Heroes' },
            { id: 'B', text: 'Doing Business' },
            { id: 'C', text: 'Early Developments' },
            { id: 'D', text: 'Sounds and Symbols' },
            { id: 'E', text: 'Images on Stone' },
            { id: 'F', text: 'Stories and Seasons' },
            { id: 'G', text: 'A Personal Record' },
            { id: 'H', text: 'From Visual to Sound' },
          ];
          return {
            ...b,
            headings: cleanHeadings,
            config: { ...config, headings: cleanHeadings },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Cleaned headings for recent-actual-reading-ptp61 block-3-26-32.');
      }
    }
  }

  // 9b. ptp56: block-2-16-22 & block-3-28-32 (xi -> ix)
  const ptp56 = await prisma.paper.findUnique({
    where: { sourceKey: 'recent-actual-reading-ptp56' },
    include: { sections: { include: { cmsPassage: true } } },
  });
  if (ptp56) {
    for (const section of ptp56.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.type === 'HeadingsList') {
          modified = true;
          const config = b.config || {};
          const headings = (config.headings || b.headings || []).map((h, idx, arr) => {
            // If there are two 'xi' headings, the first one before 'x' is 'ix'
            if (h.id === 'xi' && arr[idx + 1]?.id === 'x') {
              return { ...h, id: 'ix' };
            }
            return h;
          });
          return {
            ...b,
            headings,
            config: { ...config, headings },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Corrected roman numeral ix in recent-actual-reading-ptp56 headings.');
      }
    }
  }

  // 9c. ptp69: block-1-4-12 (duplicate xii -> xiii)
  const ptp69 = await prisma.paper.findUnique({
    where: { sourceKey: 'recent-actual-reading-ptp69' },
    include: { sections: { include: { cmsPassage: true } } },
  });
  if (ptp69) {
    for (const section of ptp69.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-1-4-12' && b.type === 'HeadingsList') {
          modified = true;
          const config = b.config || {};
          const headings = (config.headings || b.headings || []).map((h) => {
            if (h.id === 'xii' && h.text === 'Burning coal') {
              return { ...h, id: 'xiii' };
            }
            return h;
          });
          return {
            ...b,
            headings,
            config: { ...config, headings },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Corrected heading xiii in recent-actual-reading-ptp69 block-1-4-12.');
      }
    }
  }

  // 9d. ptp289: block-1-1-6 (remove dummy viii, Paragraph D answer = vii)
  const ptp289 = await prisma.paper.findUnique({
    where: { sourceKey: 'recent-actual-reading-ptp289' },
    include: {
      sections: { include: { cmsPassage: true } },
      paperQuestions: { where: { orderIndex: 4 }, include: { question: true } },
    },
  });
  if (ptp289) {
    // Update Question.payload Q#4
    const q4 = ptp289.paperQuestions[0]?.question;
    if (q4) {
      const payload = q4.payload;
      if (payload?.primitive === 'classification_grid') {
        const updatedItems = (payload.items || []).map((it) => {
          if (it.id === '4' || it.label?.includes('Paragraph D')) {
            return { ...it, correct_category_id: 'vii' };
          }
          return it;
        });
        const updatedCategories = (payload.categories || []).filter((c) => c.id !== 'viii');
        await prisma.question.update({
          where: { id: q4.id },
          data: { payload: { ...payload, items: updatedItems, categories: updatedCategories } },
        });
        console.log('   Updated Question.payload Q#4 answer to vii in recent-actual-reading-ptp289.');
      } else if (payload?.primitive === 'radio_select') {
        const updatedOptions = (payload.options || []).filter((o) => o.id !== 'viii');
        await prisma.question.update({
          where: { id: q4.id },
          data: { payload: { ...payload, correct_answer: 'vii', options: updatedOptions } },
        });
        console.log('   Updated Question.payload Q#4 answer to vii in recent-actual-reading-ptp289.');
      }
    }

    for (const section of ptp289.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-1-1-6' && b.type === 'HeadingsList') {
          modified = true;
          const config = b.config || {};
          const headings = (config.headings || b.headings || []).filter((h) => h.id !== 'viii');
          const paragraphs = (config.paragraphs || b.paragraphs || []).map((p) => {
            if (p.number === 4 || p.label === 'Paragraph D') {
              return { ...p, answer: 'vii', correctAnswer: 'vii' };
            }
            return p;
          });
          return {
            ...b,
            headings,
            paragraphs,
            config: { ...config, headings, paragraphs },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Cleaned headings and set Paragraph D answer to vii in ptp289 block-1-1-6.');
      }
    }
  }

  // 9e. ptp272: block-2-14-20 (Heading x text)
  const ptp272 = await prisma.paper.findUnique({
    where: { sourceKey: 'recent-actual-reading-ptp272' },
    include: {
      sections: { include: { cmsPassage: true } },
      paperQuestions: { where: { orderIndex: 15 }, include: { question: true } },
    },
  });
  if (ptp272) {
    const headingText = 'A chaotic activity with virtually no rules';
    for (const pq of ptp272.paperQuestions) {
      const q = pq.question;
      const payload = q.payload;
      if (payload?.categories) {
        const updatedCats = payload.categories.map((c) => {
          if (c.id === 'x') return { ...c, label: headingText };
          return c;
        });
        await prisma.question.update({
          where: { id: q.id },
          data: { payload: { ...payload, categories: updatedCats } },
        });
      } else if (payload?.options) {
        const updatedOpts = payload.options.map((o) => {
          if (o.id === 'x') return { ...o, label: headingText, text: headingText };
          return o;
        });
        await prisma.question.update({
          where: { id: q.id },
          data: { payload: { ...payload, options: updatedOpts } },
        });
      }
    }

    for (const section of ptp272.sections) {
      if (!section.cmsPassage) continue;
      const blocks = section.cmsPassage.blocks;
      if (!Array.isArray(blocks)) continue;

      let modified = false;
      const updatedBlocks = blocks.map((b) => {
        if (b.id === 'block-2-14-20' && b.type === 'HeadingsList') {
          modified = true;
          const config = b.config || {};
          const headings = (config.headings || b.headings || []).map((h) => {
            if (h.id === 'x') return { ...h, text: headingText };
            return h;
          });
          return {
            ...b,
            headings,
            config: { ...config, headings },
          };
        }
        return b;
      });

      if (modified) {
        await prisma.cmsPassage.update({
          where: { id: section.cmsPassage.id },
          data: { blocks: updatedBlocks },
        });
        console.log('   Restored heading x text in recent-actual-reading-ptp272 block-2-14-20.');
      }
    }
  }

  // ==========================================
  // 10. CLEAN UP 345 ORPHANED DUPLICATE PASSAGES
  // ==========================================
  console.log('\n10. Cleaning up orphaned duplicate CMS passages...');
  const deleteResult = await prisma.cmsPassage.deleteMany({
    where: {
      sections: { none: {} },
      writingPrompts: { none: {} },
    },
  });
  console.log(`   Deleted ${deleteResult.count} orphaned passages with 0 sections.`);

  console.log('\n=== ALL FIXES APPLIED SUCCESSFULLY ===');
}

main()
  .catch((err) => {
    console.error('Fatal error applying fixes:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

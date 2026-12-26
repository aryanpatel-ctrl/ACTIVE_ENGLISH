import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('=== FIXING CAMBRIDGE 8 TEST 4: COLLECTING ANT SPECIMENS ===');

  const antPassage = await prisma.cmsPassage.findFirst({
    where: { title: 'Collecting Ant Specimens' },
  });

  if (!antPassage) {
    throw new Error('Collecting Ant Specimens passage not found');
  }

  const updatedAntBlocks = (antPassage.blocks || []).map((b) => {
    if (b.id === 'block-3-31-36') {
      return {
        ...b,
        config: {
          ...b.config,
          instruction: 'Classify the following statements according to the method of collecting ants, A-D.',
        },
      };
    }
    if (b.id === 'block-3-37-40') {
      return {
        ...b,
        config: {
          ...b.config,
          instruction: 'Label the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
          image_urls: [
            'https://res.cloudinary.com/ktpdjbid/image/upload/v1790187558/ielts_reading/diagrams/cam8-reading-test-4-q37.webp',
          ],
          templates: [
            '<p><img src="https://res.cloudinary.com/ktpdjbid/image/upload/v1790187558/ielts_reading/diagrams/cam8-reading-test-4-q37.webp"></p><p>37 {{q37}}</p><p>38 {{q38}}</p><p>39 {{q39}}</p><p>40 {{q40}}</p>',
          ],
        },
      };
    }
    return b;
  });

  await prisma.cmsPassage.update({
    where: { id: antPassage.id },
    data: { blocks: updatedAntBlocks },
  });
  console.log('Updated CmsPassage blocks for Collecting Ant Specimens');

  // Update Question records for Collecting Ant Specimens
  const antQ31 = await prisma.question.findUnique({
    where: { id: 'b17e25b4-dae6-4660-ad3a-919f58e92263' },
  });
  if (antQ31) {
    const p = antQ31.payload || {};
    await prisma.question.update({
      where: { id: antQ31.id },
      data: {
        payload: {
          ...p,
          prompt: 'Classify the following statements according to the method of collecting ants, A-D.',
          instructions: 'Classify the following statements according to the method of collecting ants, A-D.',
        },
      },
    });
    console.log('Updated question b17e25b4-dae6-4660-ad3a-919f58e92263 payload');
  }

  const antQ37 = await prisma.question.findUnique({
    where: { id: '0703fb09-b8e4-44e4-a1fb-8f1b81db80e9' },
  });
  if (antQ37) {
    const p = antQ37.payload || {};
    await prisma.question.update({
      where: { id: antQ37.id },
      data: {
        payload: {
          ...p,
          instructions: 'Label the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
          image_urls: [
            'https://res.cloudinary.com/ktpdjbid/image/upload/v1790187558/ielts_reading/diagrams/cam8-reading-test-4-q37.webp',
          ],
        },
      },
    });
    console.log('Updated question 0703fb09-b8e4-44e4-a1fb-8f1b81db80e9 payload');
  }

  console.log('\n=== FIXING OTHER DIAGRAM PASSAGES & INSTRUCTION RANGES ===');

  // 1. Mary Rose
  const maryRose = await prisma.cmsPassage.findFirst({
    where: { title: { contains: 'Mary Rose' } },
  });
  if (maryRose) {
    const updatedBlocks = (maryRose.blocks || []).map((b) => {
      if (b.id === 'block-1-5-8') {
        return {
          ...b,
          config: {
            ...b.config,
            instruction: 'Match each event with the correct year, A-G.',
            options: [
              { id: 'A', text: '1836' },
              { id: 'B', text: '1840' },
              { id: 'C', text: '1965' },
              { id: 'D', text: '1967' },
              { id: 'E', text: '1971' },
              { id: 'F', text: '1979' },
              { id: 'G', text: '1982' },
            ],
          },
        };
      }
      if (b.id === 'block-1-9-13') {
        return {
          ...b,
          config: {
            ...b.config,
            instruction: 'Label the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.\nWrite your answers in boxes on your answer sheet.\nRaising the hull of the Mary Rose: Stages one and two',
            image_urls: [
              'https://res.cloudinary.com/ktpdjbid/image/upload/v1790187547/ielts_reading/diagrams/cam11-reading-test-2-q9.webp',
            ],
            templates: [
              '<p><img src="https://res.cloudinary.com/ktpdjbid/image/upload/v1790187547/ielts_reading/diagrams/cam11-reading-test-2-q9.webp"></p><p>9 {{q9}}</p><p>10 {{q10}}</p><p>11 {{q11}}</p><p>12 {{q12}}</p><p>13 {{q13}}</p>',
            ],
          },
        };
      }
      return b;
    });
    await prisma.cmsPassage.update({
      where: { id: maryRose.id },
      data: { blocks: updatedBlocks },
    });
    console.log('Updated Mary Rose blocks');
  }

  // 2. Sync all other diagram questions into their passage blocks
  const diagramPassages = [
    {
      title: 'Tidal Power',
      blockId: 'block-2-23-26',
      instruction: 'Label the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187559/ielts_reading/diagrams/cam9-reading-test-3-q23.webp'],
    },
    {
      title: 'The Falkirk Wheel',
      blockId: 'block-2-20-26',
      instruction: 'Label the diagram below.\nChoose ONE WORD from the passage for each answer.\nWrite your answers in boxes on your answer sheet.\nHow a boat is lifted on the Falkirk Wheel',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187545/ielts_reading/diagrams/cam11-reading-test-1-q20.webp'],
    },
    {
      title: 'Sheet glass manufacture: the float process',
      blockId: 'block-1-6-8',
      instruction: 'Complete the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187557/ielts_reading/diagrams/cam8-reading-test-2-q6.webp'],
    },
    {
      title: 'MIGRATORY BEEKEEPING',
      blockId: 'block-2-20-23',
      instruction: 'Label the diagram below Choose ONE OR TWO WORDS from the Reading Passage for each answer Write your answers in boxes 20-23 on your answer sheet.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187541/ielts_reading/diagrams/cam1-reading-test-2-q20.webp'],
    },
    {
      title: 'SPOKEN CORPUS COMES TO LIFE',
      blockId: 'block-1-7-11',
      instruction: 'The diagram below illustrates the information provided in paragraphs B-F of Reading Passage 1 Complete the labels on the diagram with an appropriate word or words Use NO MORE THAN THREE WORDS for each space Write your answers',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187542/ielts_reading/diagrams/cam1-reading-test-3-q7.webp'],
    },
    {
      title: 'GLASS CAPTURING THE DANCE OF LIGHT',
      blockId: 'block-1-6-8',
      instruction: 'The diagram below shows the principle of Coming’s ribbon machine. Label the diagram by selecting NO MORE THAN THREE WORDS from the Reading Passage to fill each numbered space.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187544/ielts_reading/diagrams/cam1-reading-test-4-q6.webp'],
    },
    {
      title: 'AIRPORTS ON WATER',
      blockId: 'block-1-6-9',
      instruction: 'Complete the labels on Diagam B below.\nChoose your answers from the box below the diagram and write them in boxes 6 - 9 on your answer sheet.',
      images: [
        'https://res.cloudinary.com/ktpdjbid/image/upload/v1790187550/ielts_reading/diagrams/cam2-reading-test-1-q6-1.webp',
        'https://res.cloudinary.com/ktpdjbid/image/upload/v1790187551/ielts_reading/diagrams/cam2-reading-test-1-q6-2.webp',
      ],
    },
    {
      title: 'A Remarkable Beetle',
      blockId: 'block-1-6-8',
      instruction: 'Label the tunnels on the diagram below. Choose your labels from the box below the diagram.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187552/ielts_reading/diagrams/cam3-reading-test-2-q6.webp'],
    },
    {
      title: 'Visual Symbols and the Blind',
      blockId: 'block-3-30-32',
      instruction: 'Match each device or motion with the correct characteristic, A-E.',
      imageUrl: 'https://res.cloudinary.com/ktpdjbid/image/upload/v1790181843/ielts_reading/cam04-t1-q30-32-movement-diagrams.webp',
    },
    {
      title: 'ALTERNATIVE MEDICINE IN AUSTRALIA',
      blockId: 'block-2-24-26',
      instruction: 'Complete the vertical axis on the table below.\nChoose NO MORE THAN THREE WORDS from Reading Passage 2 for each answer.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187553/ielts_reading/diagrams/cam4-reading-test-2-q24.webp'],
    },
    {
      title: "What's so funny?",
      blockId: 'block-2-21-23',
      instruction: 'The diagram below shows the areas of the brain activated by jokes.\nLabel the diagram.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187555/ielts_reading/diagrams/cam5-reading-test-2-q21.webp'],
    },
    {
      title: 'A Chronicle of Timekeeping',
      blockId: 'block-1-9-13',
      instruction: 'Label the diagram below.\nChoose NO MORE THAN TWO WORDS from the passage for each answer.',
      images: ['https://res.cloudinary.com/ktpdjbid/image/upload/v1790187556/ielts_reading/diagrams/cam8-reading-test-1-q9.webp'],
    },
  ];

  for (const dp of diagramPassages) {
    const passage = await prisma.cmsPassage.findFirst({
      where: { title: { contains: dp.title } },
    });
    if (!passage) continue;

    const updatedBlocks = (passage.blocks || []).map((b) => {
      if (b.id === dp.blockId) {
        return {
          ...b,
          config: {
            ...b.config,
            instruction: dp.instruction,
            ...(dp.images ? { image_urls: dp.images } : {}),
            ...(dp.imageUrl ? { imageUrl: dp.imageUrl } : {}),
          },
        };
      }
      return b;
    });

    await prisma.cmsPassage.update({
      where: { id: passage.id },
      data: { blocks: updatedBlocks },
    });
    console.log(`Synced diagram block for ${passage.title} (${dp.blockId})`);
  }

  // 3. Fix range mismatches in MatchingTable instructions
  const rangeFixes = [
    {
      title: 'THE KEYLESS SOCIETY',
      blockId: 'block-3-34-40',
      instruction: 'Match each application or group with the correct biometric technology, A-F.',
    },
    {
      title: 'A Chronicle of Timekeeping',
      blockId: 'block-1-5-8',
      instruction: 'Match each statement with the correct nationality or civilisation, A-F.',
    },
    {
      title: 'What is a Port City?',
      blockId: 'block-3-31-34',
      instruction: 'Match each statement with the correct ports, A-H.',
    },
  ];

  for (const rf of rangeFixes) {
    const passage = await prisma.cmsPassage.findFirst({
      where: { title: { contains: rf.title } },
    });
    if (!passage) continue;

    const updatedBlocks = (passage.blocks || []).map((b) => {
      if (b.id === rf.blockId) {
        return {
          ...b,
          config: {
            ...b.config,
            instruction: rf.instruction,
          },
        };
      }
      return b;
    });

    await prisma.cmsPassage.update({
      where: { id: passage.id },
      data: { blocks: updatedBlocks },
    });
    console.log(`Fixed letter range in ${passage.title} (${rf.blockId}) -> ${rf.instruction}`);
  }

  console.log('All updates applied successfully!');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

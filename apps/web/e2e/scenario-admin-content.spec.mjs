import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { signIn } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenario 3, the administrator builds content: a Reading passage in the builder (written, saved,
 * left with unsaved changes, deleted), a Listening part and a Writing task, then three passages are
 * assembled into a paper and published, and the published paper's questions are protected.
 */
test.afterAll(async () => {
  await prisma.$disconnect();
});

test.beforeEach(async ({ page }) => {
  await signIn(page, 'admin');
});

test('Reading builder: write a passage with a True/False/Not Given block, save it, find it, delete it', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/admin/builder');
  await page.getByRole('button', { name: /add reading passage/i }).click();

  await page.getByPlaceholder(/Roman Aqueducts/i).fill('E2E Built Passage');
  const editor = page.locator('.ql-editor').first();
  await editor.click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('The aqueduct carried water for thirty miles.');

  await page.getByRole('button', { name: /add question block/i }).click();
  await page.getByRole('button', { name: /^True \/ False \/ Not Given/i }).click();
  await page.getByPlaceholder('Enter statement text here…').first().fill('The aqueduct was thirty miles long.');
  await page.getByRole('button', { name: 'FALSE', exact: true }).first().click();

  await page.getByRole('button', { name: /save passage/i }).click();
  await expect(page.getByText(/passage created successfully/i)).toBeVisible();

  const saved = await prisma.cmsPassage.findFirstOrThrow({ where: { title: 'E2E Built Passage' } });
  // The editor stores a non-breaking space between words; the exam turns it back into a space.
  expect(saved.htmlContent.replace(/&nbsp;/g, ' ')).toContain('thirty miles');
  const block = saved.blocks[0];
  expect(block.type).toBe('TrueFalseNotGiven');
  const question = block.config.questions[0];
  expect(question.statement).toBe('The aqueduct was thirty miles long.');
  expect(question.correctAnswer).toBe('FALSE');

  // Changing the title and going back asks first; staying keeps the editor, leaving goes to the list.
  await page.getByPlaceholder(/Roman Aqueducts/i).fill('E2E Built Passage (edited)');
  let asked = 0;
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => {
    asked += 1;
    void (asked === 1 ? dialog.dismiss() : dialog.accept());
  });
  await page.getByRole('button', { name: /back to passages/i }).click();
  await expect(page.getByPlaceholder(/Roman Aqueducts/i)).toBeVisible(); // stayed
  await page.getByRole('button', { name: /back to passages/i }).click();
  await expect(page.getByRole('button', { name: /add reading passage/i })).toBeVisible(); // left
  expect(asked).toBe(2);
  expect((await prisma.cmsPassage.findUniqueOrThrow({ where: { id: saved.id } })).title).toBe('E2E Built Passage'); // the unsaved edit was not kept

  // It is in the list, and can be searched and deleted.
  page.removeAllListeners('dialog');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByPlaceholder(/search/i).first().fill('E2E Built');
  const row = page.locator('tbody tr', { hasText: 'E2E Built Passage' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: /delete/i }).click();
  await expect(page.getByText(/passage deleted/i)).toBeVisible();
  expect(await prisma.cmsPassage.count({ where: { id: saved.id } })).toBe(0);
});

test('Listening builder: a part is created, listed and deleted', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/admin/listening-builder');
  await page.getByRole('button', { name: /add listening part/i }).click();
  await page.getByPlaceholder(/./).first().fill('E2E Built Listening Part');
  await page.getByRole('button', { name: /save listening part/i }).click();
  await expect(page.getByText(/listening part created successfully/i)).toBeVisible();
  const part = await prisma.cmsListeningPart.findFirstOrThrow({ where: { title: 'E2E Built Listening Part' } });
  await page.getByRole('button', { name: /back to listening parts/i }).click();
  const row = page.locator('tbody tr', { hasText: 'E2E Built Listening Part' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: /delete/i }).click();
  await expect(page.getByText(/listening part deleted/i)).toBeVisible();
  expect(await prisma.cmsListeningPart.count({ where: { id: part.id } })).toBe(0);
});

test('Writing builder: a task is refused until it is complete, then created, saved again without duplicating, listed and deleted', async ({ page }) => {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto('/admin/writing-builder');

  // Task 1 needs a prompt and a chart image. (The image upload goes to Cloudinary, which the tests do
  // not use, so a complete Task 1 is not built here; the refusals are checked.)
  await page.getByRole('button', { name: /add task 1/i }).click();
  await page.getByPlaceholder(/Electricity Production by Source/i).fill('E2E Task One Draft');
  await page.getByRole('button', { name: /save writing task/i }).click();
  await expect(page.getByText(/enter the task prompt/i)).toBeVisible();
  await page.locator('.ql-editor').first().click();
  await page.keyboard.type('The chart shows electricity production by source.');
  await page.getByRole('button', { name: /save writing task/i }).click();
  await expect(page.getByText(/needs a chart or diagram image/i)).toBeVisible();
  expect(await prisma.cmsWritingTask.count({ where: { title: 'E2E Task One Draft' } })).toBe(0);
  await page.getByRole('button', { name: /back to writing tasks/i }).click();

  // Task 2 (an essay) needs no image.
  await page.getByRole('button', { name: /add task 2/i }).click();
  await page.getByPlaceholder(/Remote Work vs Office Work/i).fill('E2E Built Task');
  await page.locator('.ql-editor').first().click();
  await page.keyboard.type('Some people think remote work is better. Discuss both views and give your opinion.');
  await page.getByRole('button', { name: /save writing task/i }).click();
  await expect(page.getByText(/writing task created successfully/i)).toBeVisible();
  const task = await prisma.cmsWritingTask.findFirstOrThrow({ where: { title: 'E2E Built Task' } });
  expect(task.taskType).toBe('task2');
  expect(task.minWordCount).toBe(250);

  // Saving again updates the same task; it does not create a second one.
  await page.getByRole('button', { name: /save writing task/i }).click();
  await expect(page.getByText(/writing task updated successfully/i)).toBeVisible();
  expect(await prisma.cmsWritingTask.count({ where: { title: 'E2E Built Task' } })).toBe(1);

  await page.getByRole('button', { name: /back to writing tasks/i }).click();
  const row = page.locator('tbody tr', { hasText: 'E2E Built Task' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: /delete/i }).click();
  await expect(page.getByText(/writing task deleted/i)).toBeVisible();
  expect(await prisma.cmsWritingTask.count({ where: { title: 'E2E Built Task' } })).toBe(0);
});

test('Assembler: three passages of 13, 13 and 14 questions are assembled into a Reading paper and published', async ({ page }) => {
  const mc = (from, count) => ({
    id: randomUUID(),
    type: 'MultipleChoice',
    config: {
      instruction: 'Choose the correct letter.',
      questions: Array.from({ length: count }, (_, i) => ({
        id: `q${from + i}`, number: from + i, prompt: `Question ${from + i}`,
        options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: `Option ${id}` })), correctAnswer: 'C',
      })),
    },
  });
  const make = (title, from, count) =>
    prisma.cmsPassage.create({ data: { title, htmlContent: `<p>${title} text.</p>`, blocks: [mc(from, count)], createdBy: null } });
  const [a, b, c] = [await make('E2E Assembly One', 1, 13), await make('E2E Assembly Two', 14, 13), await make('E2E Assembly Three', 27, 14)];

  await page.goto('/admin/assembler');
  await page.getByPlaceholder('Cambridge Academic Reading Practice Paper').fill('E2E Assembled Paper');
  const publish = page.getByRole('button', { name: /publish reading paper/i });
  await expect(publish).toBeDisabled();
  for (const title of ['E2E Assembly One', 'E2E Assembly Two']) {
    await page.locator('tbody tr', { hasText: title }).getByRole('button', { name: /assign slot/i }).click();
  }
  await expect(publish).toBeDisabled(); // two passages are not enough
  await page.locator('tbody tr', { hasText: 'E2E Assembly Three' }).getByRole('button', { name: /assign slot/i }).click();
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.getByText(/published .*E2E Assembled Paper.* with 40 questions/i)).toBeVisible();

  const paper = await prisma.paper.findFirstOrThrow({ where: { title: 'E2E Assembled Paper' }, include: { paperQuestions: true } });
  expect(paper.status).toBe('published');
  expect(paper.paperQuestions).toHaveLength(40);

  // The paper is in the library.
  await page.goto('/admin/papers');
  await expect(page.getByText('E2E Assembled Paper').first()).toBeVisible();

  // Its passages are now protected: a wording change is fine, adding a question is refused.
  const reading = await prisma.cmsPassage.findUniqueOrThrow({ where: { id: a.id } });
  await page.goto('/admin/builder');
  await page.getByPlaceholder(/search/i).first().fill('E2E Assembly One');
  await page.locator('tbody tr', { hasText: 'E2E Assembly One' }).getByRole('button', { name: /edit|open/i }).first().click();
  await page.getByRole('button', { name: /add question block/i }).click();
  await page.getByRole('button', { name: /^True \/ False \/ Not Given/i }).click();
  await page.getByRole('button', { name: /save passage/i }).click();
  await expect(page.getByText(/published paper/i)).toBeVisible();
  expect((await prisma.cmsPassage.findUniqueOrThrow({ where: { id: a.id } })).blocks).toEqual(reading.blocks);
  void b; void c;
});

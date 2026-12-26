import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { describe, expect, it } from 'vitest';
import {
  CmsListeningPartDto,
  CmsPassageDto,
  CmsPublishListeningPaperDto,
  CmsPublishPaperDto,
  CmsPublishWritingPaperDto,
  CmsWritingTaskDto,
} from '../src/cms/dto/cms.dto';

/** docs/IMPROVEMENT_PLAN.md 4.2: bounded, typed CMS input; a bad id is a 400, not a 500. */
const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
const run = (metatype: new () => unknown, value: unknown) => pipe.transform(value, { type: 'body', metatype, data: '' });
const ok = (m: new () => unknown, v: unknown) => expect(run(m, v)).resolves.toBeTruthy();
const bad = (m: new () => unknown, v: unknown) => expect(run(m, v)).rejects.toBeInstanceOf(BadRequestException);
const block = { id: 'b1', type: 'TrueFalseNotGiven', config: { questions: [] } };
const long = (n: number) => 'x'.repeat(n);

describe('passage', () => {
  const base = { title: 'Passage', htmlContent: '<p>x</p>', blocks: [block] };
  it('accepts a normal passage and an empty block list', async () => {
    await ok(CmsPassageDto, base);
    await ok(CmsPassageDto, { ...base, blocks: [] });
  });
  it('refuses oversized text and malformed or too many blocks', async () => {
    await bad(CmsPassageDto, { ...base, title: long(301) });
    await bad(CmsPassageDto, { ...base, htmlContent: long(300_001) });
    await bad(CmsPassageDto, { ...base, blocks: Array.from({ length: 201 }, (_, i) => ({ ...block, id: `b${i}` })) });
    await bad(CmsPassageDto, { ...base, blocks: [{ type: 'X', config: {} }] });
    await bad(CmsPassageDto, { ...base, blocks: [{ id: 'b', type: 'X', config: 'nope' }] });
    await bad(CmsPassageDto, { ...base, blocks: ['text'] });
  });
});

describe('listening part', () => {
  const base = { title: 'Part 1', audioUrl: 'https://res.cloudinary.com/x/video/upload/a.mp3', blocks: [block] };
  it('needs a real web URL for the audio', async () => {
    await ok(CmsListeningPartDto, base);
    await ok(CmsListeningPartDto, { ...base, audioUrl: '' }); // a draft saved before the audio is uploaded
    await bad(CmsListeningPartDto, { ...base, audioUrl: 'javascript:alert(1)' });
    await bad(CmsListeningPartDto, { ...base, audioUrl: 'not a url' });
    await bad(CmsListeningPartDto, { ...base, audioUrl: `https://x.com/${long(2100)}` });
  });
});

describe('publish', () => {
  it('paper: ids must be UUIDs', async () => {
    await ok(CmsPublishPaperDto, { title: 'Paper', passageIds: [randomUUID()] });
    await bad(CmsPublishPaperDto, { title: 'Paper', passageIds: ['not-a-uuid'] });
    await bad(CmsPublishPaperDto, { title: long(301), passageIds: [randomUUID()] });
  });
  it('listening paper: four UUID part ids', async () => {
    const ids = [1, 2, 3, 4].map(() => randomUUID());
    await ok(CmsPublishListeningPaperDto, { title: 'Listening paper', partIds: ids });
    await bad(CmsPublishListeningPaperDto, { title: 'Listening paper', partIds: [...ids.slice(0, 3), 'x'] });
  });
  it('writing paper: task ids must be UUIDs', async () => {
    await ok(CmsPublishWritingPaperDto, { title: 'Writing paper', task1Id: randomUUID(), task2Id: randomUUID() });
    await bad(CmsPublishWritingPaperDto, { title: 'Writing paper', task1Id: '1', task2Id: randomUUID() });
  });
});

describe('writing task', () => {
  const base = { title: 'T', taskType: 'task1', promptHtml: '<p>p</p>' };
  it('bounds the prompt and requires a web URL for the chart', async () => {
    await ok(CmsWritingTaskDto, { ...base, chartImageUrl: 'https://res.cloudinary.com/x/image/upload/c.png' });
    await bad(CmsWritingTaskDto, { ...base, chartImageUrl: 'javascript:alert(1)' });
    await bad(CmsWritingTaskDto, { ...base, promptHtml: long(100_001) });
    await bad(CmsWritingTaskDto, { ...base, minWordCount: 100_000 });
  });
});

import re

listening = open('apps/api/src/cms/cms.service.ts.listening').read()
writing = open('apps/api/src/cms/cms.service.ts.writing').read()

imports = """import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaperSkill, PaperStatus, Prisma, QuestionSkill, SectionType, WritingTaskType } from '@prisma/client';
import { cmsBlocksToQuestions, countCmsQuestions, type CmsBlock } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  CmsListeningPartDto,
  CmsPublishListeningPaperDto,
  CmsPassageDto,
  CmsPublishPaperDto,
  CmsPublishWritingPaperDto,
  CmsWritingTaskDto,
} from './dto/cms.dto';

function promptHasText(html: string): boolean {
  return String(html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\\s+/g, ' ')
    .trim().length > 0;
}

function blankToNull(value?: string | null) {
  const trimmed = String(value ?? '').trim();
  return trimmed ? trimmed : null;
}
"""

l_methods = listening.split('constructor(private readonly prisma: PrismaService) {}')[1]
l_methods = l_methods.strip()[:-1].strip() # remove trailing }

w_methods = writing.split('constructor(private readonly prisma: PrismaService) {}')[1]
w_methods = w_methods.strip()[:-1].strip()

# w_methods has reading AND writing.
# l_methods has reading AND listening.
# We can just extract listening from l_methods (from listListeningParts to publishListeningPaper inclusive).

idx1 = l_methods.find('  listListeningParts')
idx2 = l_methods.find('  listPassages')
listening_only = l_methods[idx1:idx2].strip()

body = f"""
@Injectable()
export class CmsService {{
  constructor(private readonly prisma: PrismaService) {{}}

{w_methods}

{listening_only}
}}
"""
open('apps/api/src/cms/cms.service.ts', 'w').write(imports + body)

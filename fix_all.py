import re

l_svc = open('apps/api/src/cms/cms.service.ts.listening').read()
w_svc = open('apps/api/src/cms/cms.service.ts.writing').read()

# get listening methods:
# listListeningParts to deleteListeningPart
p1 = l_svc.find('  listListeningParts()')
p2 = l_svc.find('  listPassages()')
listening_crud = l_svc[p1:p2].strip()

p3 = l_svc.find('  async publishListeningPaper(')
p4 = l_svc.rfind('}')
listening_pub = l_svc[p3:p4].strip()

# insert into writing service
w_svc = w_svc.rstrip()
if w_svc.endswith('}'):
    w_svc = w_svc[:-1]

combined = w_svc + "\n\n" + listening_crud + "\n\n" + listening_pub + "\n}\n"

# fix imports
combined = combined.replace('CmsPublishWritingPaperDto,', 'CmsListeningPartDto,\n  CmsPublishListeningPaperDto,\n  CmsPublishWritingPaperDto,')
open('apps/api/src/cms/cms.service.ts', 'w').write(combined)


l_ctrl = open('apps/api/src/cms/cms.controller.ts.listening', 'w')
import subprocess
subprocess.run(['git', 'checkout', 'HEAD~1', '--', 'apps/api/src/cms/cms.controller.ts'])
subprocess.run(['cp', 'apps/api/src/cms/cms.controller.ts', 'apps/api/src/cms/cms.controller.ts.listening'])
subprocess.run(['git', 'checkout', 'origin/main', '--', 'apps/api/src/cms/cms.controller.ts'])
subprocess.run(['cp', 'apps/api/src/cms/cms.controller.ts', 'apps/api/src/cms/cms.controller.ts.writing'])

l_c = open('apps/api/src/cms/cms.controller.ts.listening').read()
w_c = open('apps/api/src/cms/cms.controller.ts.writing').read()

p1 = l_c.find("  @Get('listening-parts')")
p2 = l_c.find("  @Post('papers')")
if p2 == -1 or p2 < p1:
    p2 = l_c.find("  @Get('passages')")
l_crud = l_c[p1:p2].strip()

p3 = l_c.find("  @Post('listening-papers')")
p4 = l_c.rfind('}')
l_pub = l_c[p3:p4].strip()

w_c = w_c.rstrip()
if w_c.endswith('}'):
    w_c = w_c[:-1]
    
combined_c = w_c + "\n\n" + l_crud + "\n\n" + l_pub + "\n}\n"
combined_c = combined_c.replace('CmsPublishWritingPaperDto,', 'CmsListeningPartDto,\n  CmsPublishListeningPaperDto,\n  CmsPublishWritingPaperDto,')
open('apps/api/src/cms/cms.controller.ts', 'w').write(combined_c)

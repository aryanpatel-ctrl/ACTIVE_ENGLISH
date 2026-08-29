import re
content = open('apps/api/src/cms/cms.controller.ts').read()

# Fix imports
content = re.sub(r'<<<<<<< HEAD\nimport { CmsListeningPartDto, CmsPassageDto, CmsPublishListeningPaperDto, CmsPublishPaperDto } from \'\./dto/cms\.dto\';\n=======\nimport { CloudinaryService } from \'\./cloudinary\.service\';\nimport {\n  CmsPassageDto,\n  CmsPublishPaperDto,\n  CmsPublishWritingPaperDto,\n  CmsWritingTaskDto,\n} from \'\./dto/cms\.dto\';\n>>>>>>> origin/main',
"""import { CloudinaryService } from './cloudinary.service';
import {
  CmsListeningPartDto,
  CmsPublishListeningPaperDto,
  CmsPassageDto,
  CmsPublishPaperDto,
  CmsPublishWritingPaperDto,
  CmsWritingTaskDto,
} from './dto/cms.dto';""", content)

# Fix methods (purely additive)
content = re.sub(r'<<<<<<< HEAD\n(.*?)\n=======\n(.*?)\n>>>>>>> origin/main', r'\1\n\2', content, flags=re.DOTALL)
open('apps/api/src/cms/cms.controller.ts', 'w').write(content)

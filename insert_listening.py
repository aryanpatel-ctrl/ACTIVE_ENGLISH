import re

l_text = open('apps/api/src/cms/cms.service.ts.listening').read()
w_text = open('apps/api/src/cms/cms.service.ts.writing').read()

# 1. Extract the Listening methods
# They start at "  listListeningParts" and go until the end of the class.
# The class ends with "\n}\n" or similar.
match = re.search(r'  listListeningParts\(\) \{.*', l_text, re.DOTALL)
if match:
    l_methods = match.group(0)
    # The last two characters are likely }\n or }\n} depending on how I matched.
    # We want exactly everything up to the final '}' of the class.
    # l_methods currently includes the final '}' of the class. Let's strip the last '}'
    l_methods = l_methods.rstrip()
    if l_methods.endswith('}'):
        l_methods = l_methods[:-1] # strip class closing brace
else:
    print("Failed to extract listening methods")
    exit(1)

# 2. Insert into writing text
# We need to insert it right before the last '}' of the w_text
w_text = w_text.rstrip()
if w_text.endswith('}'):
    w_text = w_text[:-1]
else:
    print("Failed to find end of writing class")
    exit(1)

combined_body = w_text + "\n" + l_methods + "\n}\n"

# 3. Fix imports in combined_body
# we need to ensure CmsListeningPartDto, CmsPublishListeningPaperDto are imported
# The import block is near the top
import_block_match = re.search(r'import \{(.*?)\} from \'./dto/cms.dto\';', combined_body, re.DOTALL)
if import_block_match:
    imports = import_block_match.group(1)
    if 'CmsListeningPartDto' not in imports:
        new_imports = imports + ",\n  CmsListeningPartDto,\n  CmsPublishListeningPaperDto"
        combined_body = combined_body.replace(imports, new_imports)

open('apps/api/src/cms/cms.service.ts', 'w').write(combined_body)

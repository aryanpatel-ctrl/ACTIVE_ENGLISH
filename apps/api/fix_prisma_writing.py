with open('prisma/schema.prisma', 'r') as f:
    schema = f.read()

target = """  cmsPassageId String?     @map("cms_passage_id") @db.Uuid
  cmsPassage   CmsPassage? @relation(fields: [cmsPassageId], references: [id], onDelete: SetNull)

  cmsListeningPartId String?           @map("cms_listening_part_id") @db.Uuid
  cmsListeningPart   CmsListeningPart? @relation(fields: [cmsListeningPartId], references: [id], onDelete: SetNull)"""

replace = """  cmsWritingTaskId  String?         @map("cms_writing_task_id") @db.Uuid
  cmsWritingTask    CmsWritingTask? @relation(fields: [cmsWritingTaskId], references: [id], onDelete: SetNull)"""

schema = schema.replace(target, replace)

with open('prisma/schema.prisma', 'w') as f:
    f.write(schema)
print("Fixed schema writing")

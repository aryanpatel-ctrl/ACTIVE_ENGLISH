import { cmsBlocksEnvelopeSchema } from '@ielts/shared';
import { registerDecorator, type ValidationOptions } from 'class-validator';

/** The value is a list of blocks of the right outer shape (see cmsBlocksEnvelopeSchema). */
export function IsCmsBlocks(options?: ValidationOptions) {
  return (target: object, propertyName: string) =>
    registerDecorator({
      name: 'isCmsBlocks',
      target: target.constructor,
      propertyName,
      options: { message: 'blocks must be a list of up to 200 blocks, each with an id, a type and a config object', ...options },
      validator: { validate: (value: unknown) => cmsBlocksEnvelopeSchema.safeParse(value).success },
    });
}

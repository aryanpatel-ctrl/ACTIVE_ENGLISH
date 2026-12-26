import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const INQUIRY_TYPES = ['Student', 'Classes', 'Consulting', 'Other'] as const;

export class ContactDto {
  @IsString() @MinLength(1) @MaxLength(100)
  name!: string;

  @IsString() @MinLength(1) @MaxLength(150)
  company!: string;

  @IsEmail() @MaxLength(254)
  email!: string;

  // Digits, spaces and the usual separators only.
  @IsString() @MaxLength(30) @Matches(/^[0-9+()\-.\s]{5,30}$/, { message: 'phone must be a phone number' })
  phone!: string;

  @IsIn(INQUIRY_TYPES)
  inquiryType!: (typeof INQUIRY_TYPES)[number];

  @IsString() @MinLength(2) @MaxLength(5000)
  message!: string;

  /** A hidden field real visitors never fill; a bot that fills every field is dropped. */
  @IsOptional() @IsString() @MaxLength(500)
  website?: string;
}

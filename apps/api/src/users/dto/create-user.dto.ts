import { IsEmail, IsIn, IsString, MinLength } from 'class-validator';
import { USER_ROLES } from '@ielts/shared';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  fullName!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsIn([USER_ROLES[1], USER_ROLES[2]])
  role!: 'faculty' | 'student';
}

import { describe, expect, it } from 'vitest';
import { parseStudentCsv } from '@/components/admin/users/user-utils';

/** The student CSV import: good rows come back clean; a bad row is named by its line in the file. */
describe('parseStudentCsv', () => {
  it('reads rows by header, in any column order, trimming spaces', () => {
    const rows = parseStudentCsv('email, fullName ,password\n a@x.test , Ann Lee , long-enough-1 \n');
    expect(rows).toEqual([{ email: 'a@x.test', fullName: 'Ann Lee', password: 'long-enough-1' }]);
  });

  it('accepts a "name" column as the full name', () => {
    expect(parseStudentCsv('name,email,password\nAnn Lee,a@x.test,long-enough-1')[0].fullName).toBe('Ann Lee');
  });

  it('names the line of a bad row (the header is line 1)', () => {
    expect(() => parseStudentCsv('fullName,email,password\nGood One,g@x.test,long-enough-1\nBad Row,not-an-email,long-enough-1')).toThrow(/Row 3: Enter a valid email/);
    expect(() => parseStudentCsv('fullName,email,password\nAnn Lee,a@x.test,short')).toThrow(/Row 2: Use at least 8 characters/);
    expect(() => parseStudentCsv('fullName,email,password\nA,a@x.test,long-enough-1')).toThrow(/Row 2: Enter the full name/);
  });

  it('refuses a file with only the header', () => {
    expect(() => parseStudentCsv('fullName,email,password\n')).toThrow(/no student rows/i);
  });
});

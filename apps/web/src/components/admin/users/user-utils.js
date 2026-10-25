import Papa from 'papaparse';
import { z } from 'zod';

/** The rules for one student or faculty account, shared by the Add form and the CSV import. */
export const userSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the full name'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
});

export function formatDate(value) {
  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

export function initials(name) {
  return String(name)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export function parseStudentCsv(text) {
  const parsed = Papa.parse(text.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
    transform: (value) => value.trim(),
  });
  if (parsed.errors.length) throw new Error(parsed.errors[0].message);

  const rows = parsed.data.map((row, index) => {
    const candidate = {
      email: row.email,
      fullName: row.fullName ?? row.name,
      password: row.password,
    };
    const result = userSchema.safeParse(candidate);
    if (!result.success) {
      throw new Error(`Row ${index + 2}: ${result.error.issues[0].message}`);
    }
    return result.data;
  });
  if (!rows.length) throw new Error('CSV has no student rows');
  return rows;
}

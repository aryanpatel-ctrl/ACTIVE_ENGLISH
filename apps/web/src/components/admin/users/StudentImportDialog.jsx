'use client';

import { useState } from 'react';
import { FileUp } from 'lucide-react';
import { bulkImportStudents } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { parseStudentCsv } from './user-utils';

export default function StudentImportDialog({ open, onOpenChange, onImported }) {
  // Only the header is pre-filled: a sample row with a password would create real accounts with that
  // known password if someone pressed Import without editing it.
  const [text, setText] = useState('fullName,email,password\n');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const rows = parseStudentCsv(text);
      const result = await bulkImportStudents(rows);
      const created = Array.isArray(result?.created) ? result.created.length : rows.length;
      const skipped = Array.isArray(result?.skipped) ? result.skipped : [];
      onOpenChange(false);
      onImported(
        `Imported ${created} student${created === 1 ? '' : 's'}.` +
          (skipped.length
            ? ` Skipped ${skipped.length} (${skipped.map((row) => `${row.email}: ${row.reason}`).join('; ')}).`
            : ''),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl rounded-2xl p-6 bg-white">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1f2328]">Import Students via CSV</DialogTitle>
          <DialogDescription className="text-xs text-[#71767d]">
            Paste CSV data with headers: <code className="rounded bg-[#f8f9fa] px-1.5 py-0.5 font-mono text-[#1f2328]">fullName, email, password</code>.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <textarea
            className="min-h-52 w-full resize-y rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3 font-mono text-xs text-[#1f2328] outline-none focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B]"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label="Student CSV data"
            placeholder={'fullName,email,password\nAarav Sharma,aarav@example.com,a-strong-password'}
          />
          <DialogFooter>
            <Button type="button" variant="secondary" className="rounded-xl" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className="rounded-xl bg-[#1f2328] hover:bg-[#C86D3B]">
              <FileUp className="size-4" /> {busy ? 'Importing…' : 'Validate & Import'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

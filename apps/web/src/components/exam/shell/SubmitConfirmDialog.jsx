'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * IELTS_SO submit confirm: answered count, warning, Go back / Submit now.
 */
export default function SubmitConfirmDialog({
  open = false,
  title = 'Submit this test?',
  answered = 0,
  total = 0,
  unanswered = 0,
  onCancel,
  onConfirm,
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel?.(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-2">
              {total > 0 ? (
                <p>
                  Answered: <strong className="text-foreground">{answered} / {total}</strong> questions
                </p>
              ) : (
                <p>Ready to submit this test?</p>
              )}
              {unanswered > 0 ? (
                <p>You have {unanswered} unanswered question(s).</p>
              ) : null}
              <p>You cannot change answers after submitting.</p>
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onCancel}>
            Go back
          </Button>
          <Button
            type="button"
            className="bg-[#d60000] text-white hover:bg-[#b00000]"
            onClick={onConfirm}
          >
            Submit now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createUser } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

const userSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the full name'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
});

export default function UserFormDialog({ open, onOpenChange, role, onCreated }) {
  const form = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await createUser({ ...values, role });
      form.reset();
      onOpenChange(false);
      onCreated(`Added ${values.fullName} as ${role}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create user');
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6 bg-white">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1f2328]">Add {role === 'student' ? 'Student' : 'Faculty Member'}</DialogTitle>
          <DialogDescription className="text-xs text-[#71767d]">
            Credentials can be changed by the user upon first login.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 pt-2 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-[#1f2328]">Full Name</label>
            <Input className="h-10 rounded-xl" {...form.register('fullName')} placeholder="Aarav Sharma" />
            {form.formState.errors.fullName && (
              <p className="text-rose-600 text-[11px]">{form.formState.errors.fullName.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-[#1f2328]">Email Address</label>
            <Input className="h-10 rounded-xl" type="email" {...form.register('email')} placeholder="student@ieltsedge.in" />
            {form.formState.errors.email && (
              <p className="text-rose-600 text-[11px]">{form.formState.errors.email.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-[#1f2328]">Temporary Password</label>
            <Input className="h-10 rounded-xl" type="password" {...form.register('password')} placeholder="Min. 8 characters" />
            {form.formState.errors.password && (
              <p className="text-rose-600 text-[11px]">{form.formState.errors.password.message}</p>
            )}
          </div>
          <DialogFooter className="pt-2">
            <Button type="button" variant="secondary" className="rounded-xl" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting} className="rounded-xl bg-[#1f2328] hover:bg-[#C86D3B]">
              {form.formState.isSubmitting ? 'Creating…' : `Add ${role}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

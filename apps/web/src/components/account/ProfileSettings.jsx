'use client';

import { useEffect, useState } from 'react';
import { changePassword, fetchMe, storeAuth, updateProfile } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

function initials(name) {
  return (
    String(name || '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || '?'
  );
}

function roleLabel(role) {
  if (!role) return '';
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}

export default function ProfileSettings() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    fetchMe()
      .then((me) => {
        setFullName(me.fullName ?? '');
        setEmail(me.email ?? '');
        setRole(me.role ?? '');
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load profile'));
  }, []);

  const passwordMismatch = Boolean(confirmPassword) && newPassword !== confirmPassword;
  const passwordTooShort = Boolean(newPassword) && newPassword.length < 8;

  const saveName = async (event) => {
    event.preventDefault();
    setSavingName(true);
    try {
      const user = await updateProfile({ fullName: fullName.trim() });
      storeAuth({ user });
      toast.success('Display name updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update name');
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('Use at least 8 characters');
      return;
    }
    setSavingPassword(true);
    try {
      const result = await changePassword({ currentPassword, newPassword });
      if (result.csrfToken) storeAuth({ csrfToken: result.csrfToken });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password changed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change password');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-foreground text-sm font-semibold text-white md:size-14">
          {initials(fullName)}
        </span>
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Profile</h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Update the name that students and faculty see, and change your password. Your email is
            set by the institute and cannot be changed here.
          </p>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
        <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl shadow-sm lg:min-h-[28rem]">
          <form className="flex h-full flex-1 flex-col" onSubmit={saveName}>
            <CardHeader className="min-h-[5.5rem]">
              <div>
                <h2 className="font-semibold">Display name</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Shown on results, reviews, and messages.
                </p>
              </div>
            </CardHeader>
            <CardContent className="grid flex-1 content-start gap-4">
              <label className="space-y-1.5 text-sm font-medium">
                <span>Full name</span>
                <Input
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                  autoComplete="name"
                />
              </label>
              <div className="space-y-1.5 text-sm font-medium">
                <span>Email</span>
                <Input
                  value={email}
                  readOnly
                  autoComplete="email"
                  className="bg-secondary text-muted-foreground"
                />
                <p className="text-xs font-normal text-muted-foreground">
                  Institute login{role ? ` · ${roleLabel(role)}` : ''} — not editable
                </p>
              </div>
            </CardContent>
            <div className="mt-auto border-t border-border px-5 py-4">
              <Button type="submit" disabled={savingName || !fullName.trim()}>
                {savingName ? 'Saving…' : 'Save name'}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl shadow-sm lg:min-h-[28rem]">
          <form className="flex h-full flex-1 flex-col" onSubmit={savePassword}>
            <CardHeader className="min-h-[5.5rem]">
              <div>
                <h2 className="font-semibold">Password</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  At least 8 characters. You stay signed in after changing it.
                </p>
              </div>
            </CardHeader>
            <CardContent className="grid flex-1 content-start gap-4">
              <label className="space-y-1.5 text-sm font-medium">
                <span>Current password</span>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  required
                  autoComplete="current-password"
                />
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>New password</span>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
                {passwordTooShort ? (
                  <p className="text-xs font-normal text-destructive">Use at least 8 characters.</p>
                ) : null}
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>Confirm new password</span>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
                {passwordMismatch ? (
                  <p className="text-xs font-normal text-destructive">Passwords do not match.</p>
                ) : null}
              </label>
            </CardContent>
            <div className="mt-auto border-t border-border px-5 py-4">
              <Button
                type="submit"
                disabled={savingPassword || passwordMismatch || passwordTooShort}
              >
                {savingPassword ? 'Updating…' : 'Change password'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}

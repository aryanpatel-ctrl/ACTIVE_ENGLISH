'use client';

import { useEffect, useState } from 'react';
import { changePassword, fetchMe, storeAuth, updateProfile } from '@/lib/auth-client';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { KeyRound, Lock, ShieldCheck, User } from 'lucide-react';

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
  if (!role) return 'Student';
  return role.toUpperCase();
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
      toast.success('Password changed successfully');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change password');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="border-b border-[#e5e7eb] pb-5">
        <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
          Profile Settings
        </h1>
        <p className="text-xs text-[#565b61] mt-0.5">
          Manage your account credentials, display name, and password security.
        </p>
      </div>

      {/* ── User Overview Banner ── */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
        <span className="grid size-12 place-items-center rounded-full bg-[#d73a49] text-base font-bold text-white shadow-2xs ring-4 ring-[#d73a49]/10">
          {initials(fullName)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-[#1f2328]">{fullName || 'Student'}</h2>
            <span className="rounded-md border border-[#e2e4e7] bg-[#f8f9fa] px-2 py-0.5 text-[10px] font-bold text-[#565b61]">
              {roleLabel(role)}
            </span>
          </div>
          <p className="text-xs text-[#565b61] mt-0.5">{email}</p>
        </div>
      </div>

      {/* ── Form Cards Grid ── */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Card 1: Account Info */}
        <div className="flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-5 shadow-2xs">
          <form onSubmit={saveName} className="flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center gap-2 pb-3 border-b border-[#f0f1f2]">
                <User className="size-4 text-[#565b61]" />
                <h3 className="text-sm font-semibold text-[#1f2328]">Account Information</h3>
              </div>

              <div className="mt-4 space-y-4">
                <div className="space-y-1.5 text-xs">
                  <label htmlFor="fullName" className="font-medium text-[#1f2328]">
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    autoComplete="name"
                    className="h-9 w-full rounded-lg border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#1f2328] focus:outline-none"
                  />
                  <p className="text-[11px] text-[#71767d]">
                    This name is shown on official test reports and mock reviews.
                  </p>
                </div>

                <div className="space-y-1.5 text-xs">
                  <label htmlFor="email" className="font-medium text-[#1f2328]">
                    Email Address
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    readOnly
                    autoComplete="email"
                    className="h-9 w-full rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] px-3 text-xs text-[#71767d] cursor-not-allowed"
                  />
                  <p className="text-[11px] text-[#71767d]">
                    Assigned by your institution — cannot be modified here.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-[#f0f1f2] pt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingName || !fullName.trim()}
                className="inline-flex h-8 items-center justify-center rounded-full border border-[#1f2328] bg-[#1f2328] px-4 text-xs font-medium text-white hover:bg-black disabled:opacity-50 transition-colors shadow-2xs"
              >
                {savingName ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>

        {/* Card 2: Security & Password */}
        <div className="flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-5 shadow-2xs">
          <form onSubmit={savePassword} className="flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center gap-2 pb-3 border-b border-[#f0f1f2]">
                <KeyRound className="size-4 text-[#565b61]" />
                <h3 className="text-sm font-semibold text-[#1f2328]">Security & Password</h3>
              </div>

              <div className="mt-4 space-y-3.5">
                <div className="space-y-1 text-xs">
                  <label htmlFor="currentPassword" className="font-medium text-[#1f2328]">
                    Current Password
                  </label>
                  <input
                    id="currentPassword"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className="h-9 w-full rounded-lg border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#1f2328] focus:outline-none"
                  />
                </div>

                <div className="space-y-1 text-xs">
                  <label htmlFor="newPassword" className="font-medium text-[#1f2328]">
                    New Password
                  </label>
                  <input
                    id="newPassword"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="h-9 w-full rounded-lg border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#1f2328] focus:outline-none"
                  />
                  {passwordTooShort && (
                    <p className="text-[11px] text-rose-600">Must be at least 8 characters.</p>
                  )}
                </div>

                <div className="space-y-1 text-xs">
                  <label htmlFor="confirmPassword" className="font-medium text-[#1f2328]">
                    Confirm New Password
                  </label>
                  <input
                    id="confirmPassword"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="h-9 w-full rounded-lg border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#1f2328] focus:outline-none"
                  />
                  {passwordMismatch && (
                    <p className="text-[11px] text-rose-600">Passwords do not match.</p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-[#f0f1f2] pt-4 flex justify-end">
              <button
                type="submit"
                disabled={savingPassword || passwordMismatch || passwordTooShort || !currentPassword}
                className="inline-flex h-8 items-center justify-center rounded-full border border-[#1f2328] bg-[#1f2328] px-4 text-xs font-medium text-white hover:bg-black disabled:opacity-50 transition-colors shadow-2xs"
              >
                {savingPassword ? 'Updating…' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

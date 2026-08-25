'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  CircleAlert,
  FileCheck2,
  Headphones,
  Loader2,
  LockKeyhole,
  Save,
  Search,
  UsersRound,
} from 'lucide-react';
import {
  createMockTest,
  getMockReadiness,
  getMockTest,
  launchMockTest,
  listPapers,
  listUsers,
  updateMockTest,
} from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const schema = z
  .object({
    title: z.string().trim().min(3, 'Enter a descriptive mock title'),
    instructions: z.string().trim().max(1000).optional(),
    readingPaperId: z.string().optional(),
    listeningPaperId: z.string().optional(),
    writingPaperId: z.string().optional(),
    scheduledLaunchAt: z.string().optional(),
    availableUntil: z.string().optional(),
    audienceMode: z.enum(['all', 'selected']),
  })
  .refine(
    (value) =>
      !value.scheduledLaunchAt ||
      !value.availableUntil ||
      new Date(value.availableUntil) > new Date(value.scheduledLaunchAt),
    { message: 'End time must be after the scheduled start', path: ['availableUntil'] },
  );

const slots = [
  { field: 'readingPaperId', skill: 'reading', label: 'Reading', icon: FileCheck2 },
  { field: 'listeningPaperId', skill: 'listening', label: 'Listening', icon: Headphones },
  { field: 'writingPaperId', skill: 'writing', label: 'Writing (Part 1 + 2)', icon: FileCheck2 },
];

function toLocalDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toPayload(values, studentIds) {
  return {
    ...values,
    readingPaperId: values.readingPaperId || null,
    listeningPaperId: values.listeningPaperId || null,
    writingPaperId: values.writingPaperId || null,
    scheduledLaunchAt: values.scheduledLaunchAt
      ? new Date(values.scheduledLaunchAt).toISOString()
      : null,
    availableUntil: values.availableUntil
      ? new Date(values.availableUntil).toISOString()
      : null,
    studentIds: values.audienceMode === 'selected' ? studentIds : undefined,
  };
}

export default function MockBuilder({ mockId }) {
  const router = useRouter();
  const [papers, setPapers] = useState([]);
  const [students, setStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [loading, setLoading] = useState(Boolean(mockId));
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [mockStatus, setMockStatus] = useState(mockId ? 'draft' : null);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      instructions: '',
      readingPaperId: '',
      listeningPaperId: '',
      writingPaperId: '',
      scheduledLaunchAt: '',
      availableUntil: '',
      audienceMode: 'all',
    },
  });

  const formValues = useWatch({ control: form.control });
  const audienceMode = formValues?.audienceMode ?? 'all';

  useEffect(() => {
    Promise.all([
      listPapers({ status: 'published', pageSize: 100 }),
      listUsers({ role: 'student', status: 'active', pageSize: 50 }),
    ])
      .then(([paperResult, userResult]) => {
        setPapers(Array.isArray(paperResult) ? paperResult : paperResult.items ?? []);
        setStudents(Array.isArray(userResult) ? userResult : userResult.items ?? []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load builder options'));
  }, []);

  useEffect(() => {
    if (!mockId) return;
    Promise.all([getMockTest(mockId), getMockReadiness(mockId)])
      .then(([mock, ready]) => {
        form.reset({
          title: mock.title ?? '',
          instructions: mock.instructions ?? '',
          readingPaperId: mock.readingPaperId ?? '',
          listeningPaperId: mock.listeningPaperId ?? '',
          writingPaperId: mock.writingPaperId ?? '',
          scheduledLaunchAt: toLocalDateTime(mock.scheduledLaunchAt),
          availableUntil: toLocalDateTime(mock.availableUntil),
          audienceMode: mock.audienceMode ?? (mock.assignments?.length ? 'selected' : 'all'),
        });
        setSelectedStudents(
          (mock.assignments ?? []).map((assignment) => assignment.studentId),
        );
        setMockStatus(mock.status ?? 'draft');
        setReadiness(ready);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load mock'))
      .finally(() => setLoading(false));
  }, [form, mockId]);

  useEffect(() => {
    if (audienceMode !== 'selected') return;
    const timer = setTimeout(() => {
      listUsers({
        role: 'student',
        status: 'active',
        search: studentSearch,
        pageSize: 50,
      })
        .then((result) => setStudents(Array.isArray(result) ? result : result.items ?? []))
        .catch(() => {});
    }, studentSearch ? 250 : 0);
    return () => clearTimeout(timer);
  }, [audienceMode, studentSearch]);

  const bySkill = useMemo(
    () =>
      Object.fromEntries(
        slots.map((slot) => [
          slot.skill,
          papers.filter((paper) => paper.skill === slot.skill && paper.status === 'published'),
        ]),
      ),
    [papers],
  );

  const submit = form.handleSubmit(async (values) => {
    setError('');
    setMessage('');
    if (values.audienceMode === 'selected' && !selectedStudents.length) {
      setError('Select at least one active student or choose all active students.');
      return;
    }
    try {
      const payload = toPayload(values, selectedStudents);
      const saved = mockId
        ? await updateMockTest(mockId, payload)
        : await createMockTest(payload);
      setMessage('Mock draft saved. Launch when Reading and Listening papers are ready.');
      const id = saved.id ?? mockId;
      if (!mockId && id) {
        router.replace(`/admin/mocks/${id}`);
      } else if (id) {
        setMockStatus(saved.status ?? mockStatus);
        setReadiness(await getMockReadiness(id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save mock');
    }
  });

  const canLaunch =
    Boolean(mockId) &&
    readiness?.ready &&
    (mockStatus === 'draft' || mockStatus === 'scheduled') &&
    !launching;

  const handleLaunch = async () => {
    if (!mockId || !canLaunch) return;
    setError('');
    setMessage('');
    setLaunching(true);
    try {
      const launched = await launchMockTest(mockId);
      setMockStatus(launched.status);
      setReadiness(await getMockReadiness(mockId));
      setMessage(
        launched.status === 'scheduled'
          ? 'Mock scheduled. Students can start when the window opens.'
          : 'Mock launched. Assigned students can start Reading and Listening now.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch mock');
    } finally {
      setLaunching(false);
    }
  };

  if (loading) {
    return <div className="grid min-h-[50vh] place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-3">
            <Link href="/admin/mocks"><ArrowLeft /> Mock tests</Link>
          </Button>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Mock assembly</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">{mockId ? 'Edit mock draft' : 'Create mock draft'}</h1>
          <p className="mt-2 text-sm text-muted-foreground">Attach Reading and Listening papers to launch. Writing is one combined paper (Part 1 + Part 2).</p>
        </div>
          <div className="flex flex-wrap items-center gap-2">
            {mockId && mockStatus ? (
              <Badge variant={mockStatus === 'live' ? 'success' : 'warning'}>
                Status: {mockStatus}
              </Badge>
            ) : null}
            {mockId ? (
              <Badge variant={readiness?.ready ? 'success' : 'warning'}>
                {readiness?.ready ? 'Ready to launch' : `${readiness?.blockers?.length ?? 0} launch blockers`}
              </Badge>
            ) : null}
            {mockId ? (
              <Button asChild variant="secondary" size="sm">
                <Link href={`/admin/mocks/${mockId}/results`}>View results</Link>
              </Button>
            ) : null}
          </div>
      </div>

      {message ? <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div> : null}
      {error ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}

      <form className="grid gap-5 xl:grid-cols-[1fr_340px]" onSubmit={submit}>
        <div className="space-y-5">
          <Card>
            <CardHeader><div><h2 className="font-semibold">Mock details</h2><p className="mt-1 text-sm text-muted-foreground">A clear title and optional instructions shown to assigned students.</p></div></CardHeader>
            <CardContent className="grid gap-4">
              <label className="space-y-1.5 text-sm font-medium">
                <span>Mock title</span>
                <Input placeholder="e.g. September Full Mock 01" {...form.register('title')} />
                {form.formState.errors.title ? <span className="block text-xs text-red-600">{form.formState.errors.title.message}</span> : null}
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                <span>Student instructions <span className="font-normal text-muted-foreground">(optional)</span></span>
                <textarea className="min-h-24 w-full rounded-md border border-input bg-white p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30" placeholder="Arrival time, permitted materials, or institute notes…" {...form.register('instructions')} />
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><div><h2 className="font-semibold">Paper composition</h2><p className="mt-1 text-sm text-muted-foreground">Reading and Listening are required to launch. Writing is one paper with both tasks inside.</p></div></CardHeader>
            <div className="divide-y divide-border">
              {slots.map((slot, index) => {
                const Icon = slot.icon;
                const options = bySkill[slot.skill] ?? [];
                const current = formValues?.[slot.field];
                const optional = slot.skill === 'writing';
                return (
                  <div key={slot.field} className="grid gap-4 p-5 md:grid-cols-[200px_1fr_auto] md:items-center">
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-lg bg-secondary text-sm font-bold">{index + 1}</span>
                      <span className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-muted-foreground" /> {slot.label}</span>
                    </div>
                    <select className="h-10 min-w-0 rounded-md border border-input bg-white px-3 text-sm disabled:bg-secondary disabled:text-muted-foreground" disabled={!options.length} {...form.register(slot.field)}>
                      <option value="">{options.length ? `Select ${slot.label} paper` : 'No published content available'}</option>
                      {options.map((paper) => <option key={paper.id} value={paper.id}>{paper.title}</option>)}
                    </select>
                    {current ? (
                      <Badge variant="success"><Check className="mr-1 size-3" /> Selected</Badge>
                    ) : optional ? (
                      <Badge variant="outline">Optional</Badge>
                    ) : (
                      <Badge variant="warning"><LockKeyhole className="mr-1 size-3" /> Required</Badge>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <CardHeader><div><h2 className="font-semibold">Audience</h2><p className="mt-1 text-sm text-muted-foreground">Assignments are synchronized safely while the mock is a draft.</p></div></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  ['all', 'All active students', 'Automatically include every active student.'],
                  ['selected', 'Selected students', 'Search and choose a specific audience.'],
                ].map(([value, title, copy]) => (
                  <label key={value} className={`flex cursor-pointer gap-3 rounded-lg border p-4 ${audienceMode === value ? 'border-primary bg-accent' : 'border-border'}`}>
                    <input type="radio" value={value} className="mt-1 accent-[var(--theme-red)]" {...form.register('audienceMode')} />
                    <span><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs leading-5 text-muted-foreground">{copy}</span></span>
                  </label>
                ))}
              </div>
              {audienceMode === 'selected' ? (
                <div className="rounded-lg border border-border">
                  <div className="relative border-b border-border p-3">
                    <Search className="absolute left-6 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input className="pl-9" placeholder="Search active students…" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} />
                  </div>
                  <div className="max-h-64 divide-y divide-border overflow-y-auto">
                    {students.map((student) => (
                      <label key={student.id} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-secondary/40">
                        <input
                          type="checkbox"
                          checked={selectedStudents.includes(student.id)}
                          onChange={(event) => setSelectedStudents((current) => event.target.checked ? [...new Set([...current, student.id])] : current.filter((id) => id !== student.id))}
                        />
                        <span className="min-w-0"><span className="block truncate text-sm font-semibold">{student.fullName}</span><span className="block truncate text-xs text-muted-foreground">{student.email}</span></span>
                      </label>
                    ))}
                  </div>
                  <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">{selectedStudents.length} selected</p>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader><div><h2 className="font-semibold">Availability</h2><p className="mt-1 text-sm text-muted-foreground">Use the institute&apos;s local time.</p></div></CardHeader>
            <CardContent className="space-y-4">
              <label className="block space-y-1.5 text-sm font-medium"><span>Scheduled start</span><Input type="datetime-local" {...form.register('scheduledLaunchAt')} /></label>
              <label className="block space-y-1.5 text-sm font-medium"><span>Available until</span><Input type="datetime-local" {...form.register('availableUntil')} />{form.formState.errors.availableUntil ? <span className="block text-xs text-red-600">{form.formState.errors.availableUntil.message}</span> : null}</label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><div><h2 className="font-semibold">Launch readiness</h2><p className="mt-1 text-sm text-muted-foreground">Server checks—not UI assumptions—control launch.</p></div></CardHeader>
            <CardContent className="space-y-3">
              {readiness?.blockers?.length ? readiness.blockers.map((blocker) => (
                <div key={`${blocker.code}-${blocker.slot ?? ''}`} className="flex gap-2 text-xs leading-5 text-amber-800"><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>{blocker.message}</span></div>
              )) : (
                <div className="flex gap-2 text-xs leading-5 text-muted-foreground"><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>Save the draft to run authoritative readiness checks.</span></div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-2">
            <Button type="submit" size="lg" disabled={form.formState.isSubmitting}><Save /> {form.formState.isSubmitting ? 'Saving…' : 'Save draft'}</Button>
            <Button
              type="button"
              size="lg"
              variant="secondary"
              disabled={!canLaunch}
              title={
                !mockId
                  ? 'Save the draft first'
                  : readiness?.ready
                    ? 'Launch for assigned students'
                    : 'Fix readiness blockers before launch'
              }
              onClick={handleLaunch}
            >
              <CalendarClock /> {launching ? 'Launching…' : mockStatus === 'live' ? 'Already live' : 'Schedule / launch'}
            </Button>
          </div>
          <p className="text-center text-xs leading-5 text-muted-foreground"><UsersRound className="mr-1 inline size-3.5" /> Launch requires Reading + Listening papers and at least one assigned student.</p>
        </aside>
      </form>
    </div>
  );
}

'use client';

import { useLatestRequest } from '@/hooks/useLatestRequest';
import { usePaperOptions } from '@/hooks/usePaperOptions';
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
  PenLine,
  BookOpen,
} from 'lucide-react';
import {
  createMockTest,
  getMockReadiness,
  getMockTest,
  getPaper,
  cancelMockTest,
  launchMockTest,
  listPapers,
  listUsers,
  updateMockTest,
} from '@/lib/auth-client';
import { toast } from 'sonner';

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
    writingMarking: z.enum(['faculty', 'ai']),
  })
  .refine(
    (value) =>
      !value.scheduledLaunchAt ||
      !value.availableUntil ||
      new Date(value.availableUntil) > new Date(value.scheduledLaunchAt),
    { message: 'End time must be after the scheduled start', path: ['availableUntil'] },
  );

const slots = [
  { field: 'readingPaperId', skill: 'reading', label: 'Reading Paper', icon: BookOpen },
  { field: 'listeningPaperId', skill: 'listening', label: 'Listening Paper', icon: Headphones },
  { field: 'writingPaperId', skill: 'writing', label: 'Writing Paper (Part 1 + 2)', icon: PenLine },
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

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export default function MockBuilder({ mockId }) {
  const router = useRouter();
  const [paperSearch, setPaperSearch] = useState({ reading: '', listening: '', writing: '' });
  const [students, setStudents] = useState([]);
  const [studentTotal, setStudentTotal] = useState(0);
  const [studentPage, setStudentPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [readiness, setReadiness] = useState(null);
  const [loading, setLoading] = useState(Boolean(mockId));
  const [launching, setLaunching] = useState(false);
  const [mockStatus, setMockStatus] = useState(mockId ? 'draft' : null);
  const [started, setStarted] = useState(false);
  const [hasAttempts, setHasAttempts] = useState(false);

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
      writingMarking: 'faculty',
    },
  });

  const formValues = useWatch({ control: form.control });
  const audienceMode = formValues?.audienceMode ?? 'all';
  // Once the start time has passed (or anyone has sat a paper) the server only accepts new
  // instructions and a later closing time, so the rest of the form is shown as fixed.
  const frozen = Boolean(
    mockId &&
      mockStatus !== 'draft' &&
      (mockStatus === 'live' || mockStatus === 'completed' || mockStatus === 'cancelled' || hasAttempts || started),
  );

  const readingOptions = usePaperOptions('reading', paperSearch.reading, formValues?.readingPaperId);
  const listeningOptions = usePaperOptions('listening', paperSearch.listening, formValues?.listeningPaperId);
  const writingOptions = usePaperOptions('writing', paperSearch.writing, formValues?.writingPaperId);
  const bySkill = { reading: readingOptions, listening: listeningOptions, writing: writingOptions };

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
          writingMarking: mock.writingMarking ?? 'faculty',
        });
        setStarted(Boolean(mock.scheduledLaunchAt && new Date(mock.scheduledLaunchAt).getTime() <= Date.now()));
        setHasAttempts(Boolean(mock._count?.testAttempts));
        setSelectedStudents(
          (mock.assignments ?? []).map((assignment) => assignment.studentId),
        );
        setMockStatus(mock.status ?? 'draft');
        setReadiness(ready);
      })
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : 'Could not load mock'),
      )
      .finally(() => setLoading(false));
  }, [form, mockId]);

  const beginStudentRequest = useLatestRequest();
  useEffect(() => {
    if (audienceMode !== 'selected') return;
    const timer = setTimeout(() => {
      const request = beginStudentRequest();
      listUsers({
        role: 'student',
        status: 'active',
        search: studentSearch,
        pageSize: 50,
      })
        .then((result) => {
          if (!request.isCurrent()) return;
          const items = Array.isArray(result) ? result : result.items ?? [];
          setStudents(items);
          setStudentTotal(Array.isArray(result) ? items.length : result.total ?? items.length);
          setStudentPage(1);
        })
        .catch(() => {});
    }, studentSearch ? 250 : 0);
    return () => clearTimeout(timer);
  }, [audienceMode, beginStudentRequest, studentSearch]);

  async function loadMoreStudents() {
    setLoadingMore(true);
    try {
      const result = await listUsers({
        role: 'student',
        status: 'active',
        search: studentSearch,
        pageSize: 50,
        page: studentPage + 1,
      });
      const items = Array.isArray(result) ? result : result.items ?? [];
      setStudents((curr) => {
        const known = new Set(curr.map((student) => student.id));
        return [...curr, ...items.filter((student) => !known.has(student.id))];
      });
      setStudentPage((page) => page + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load more students');
    } finally {
      setLoadingMore(false);
    }
  }

  const submit = form.handleSubmit(async (values) => {
    if (values.audienceMode === 'selected' && !selectedStudents.length) {
      toast.error('Select at least one active student or choose all active students.');
      return;
    }
    try {
      // A mock that has started only accepts new instructions and a later closing time.
      const payload = frozen
        ? {
            instructions: values.instructions,
            availableUntil: values.availableUntil
              ? new Date(values.availableUntil).toISOString()
              : undefined,
          }
        : toPayload(values, selectedStudents);
      const saved = mockId
        ? await updateMockTest(mockId, payload)
        : await createMockTest(payload);
      toast.success('Mock draft saved successfully');
      const id = saved.id ?? mockId;
      if (!mockId && id) {
        router.replace(`/admin/mocks/${id}`);
      } else if (id) {
        setMockStatus(saved.status ?? mockStatus);
        setReadiness(await getMockReadiness(id));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save mock');
    }
  });

  const canLaunch =
    Boolean(mockId) &&
    readiness?.ready &&
    (mockStatus === 'draft' || mockStatus === 'scheduled') &&
    !launching;

  const handleLaunch = async () => {
    if (!mockId || !canLaunch) return;
    setLaunching(true);
    try {
      const launched = await launchMockTest(mockId);
      setMockStatus(launched.status);
      setReadiness(await getMockReadiness(mockId));
      toast.success(
        launched.status === 'scheduled'
          ? 'Mock scheduled. Students can start when the window opens.'
          : 'Mock launched. Assigned students can start Reading, Listening, and Writing now.',
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not launch mock');
    } finally {
      setLaunching(false);
    }
  };

  const canCancel = Boolean(mockId) && (mockStatus === 'scheduled' || mockStatus === 'live');
  const handleCancel = async () => {
    if (!canCancel) return;
    if (
      !window.confirm(
        'Cancel this mock? Students will no longer see it, anything they have already sat is not released, and this cannot be undone.',
      )
    ) {
      return;
    }
    try {
      const cancelled = await cancelMockTest(mockId);
      setMockStatus(cancelled.status);
      setReadiness(await getMockReadiness(mockId));
      toast.success('Mock cancelled.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel the mock');
    }
  };

  if (loading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Loader2 className="size-6 animate-spin text-[#C86D3B]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <Link
            href="/admin/mocks"
            className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0969da] hover:underline"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to Mock Tests</span>
          </Link>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/20 bg-[#FAF7F2] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2 block">
            <span>◆</span>
            <span>Mock Test Composer</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            {mockId ? 'Edit Mock Test' : 'New Mock Test Session'}
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            Assemble published Reading, Listening, and Writing papers into a timed IELTS examination with proctored anti-cheat integrity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mockId && mockStatus && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                mockStatus === 'live'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              Status: {mockStatus.toUpperCase()}
            </span>
          )}
          {mockId && (
            <Link
              href={`/admin/mocks/${mockId}/results`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
            >
              <span>View Analytics & Results</span>
            </Link>
          )}
        </div>
      </div>

      <form className="grid gap-6 xl:grid-cols-[1fr_360px]" onSubmit={submit}>
        <div className="space-y-6">
          {/* Mock Details Card */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-[#1f2328] flex items-center gap-2">
              <FileCheck2 className="size-4 text-[#C86D3B]" />
              <span>1. Mock Session Details</span>
            </h2>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1f2328]">
                Mock Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. September Cambridge Full Mock 01"
                className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                disabled={frozen}
                {...form.register('title')}
              />
              {form.formState.errors.title && (
                <span className="text-[11px] text-rose-600">
                  {form.formState.errors.title.message}
                </span>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1f2328]">
                Candidate Instructions <span className="text-[#71767d]">(Optional)</span>
              </label>
              <textarea
                rows={3}
                placeholder="Permitted materials, session rules, or center notes…"
                className="w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] p-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none resize-y"
                {...form.register('instructions')}
              />
            </div>
          </div>

          {frozen ? (
            <div
              data-testid="mock-frozen"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
            >
              This mock has started, so its papers, students and start time are fixed. You can still
              change the instructions and move the closing time later. To change anything else,
              use &ldquo;Cancel this mock&rdquo; (on the right) and create a new one.
            </div>
          ) : null}

          <fieldset disabled={frozen} className="m-0 min-w-0 space-y-6 border-0 p-0">
          {/* Paper Composition Card */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-[#1f2328] flex items-center gap-2">
              <FileCheck2 className="size-4 text-[#C86D3B]" />
              <span>2. Paper Composition (Reading + Listening + Writing)</span>
            </h2>
            <p className="text-xs text-[#71767d]">
              Attach published test papers for each skill module.
            </p>

            <div className="divide-y divide-[#f0f1f2]">
              {slots.map((slot, index) => {
                const Icon = slot.icon;
                const { items: options, total: optionTotal } = bySkill[slot.skill];
                const searching = paperSearch[slot.skill];
                const current = formValues?.[slot.field];

                return (
                  <div
                    key={slot.field}
                    className="grid gap-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[180px_1fr_auto] md:items-center"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-7 place-items-center rounded-full bg-[#1f2328] text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      <Icon className="size-4 text-[#C86D3B]" />
                      <span className="text-xs font-bold text-[#1f2328]">{slot.label}</span>
                    </div>

                    <div className="space-y-1.5">
                      <input
                        className="h-8 w-full rounded-lg border border-[#e5e7eb] bg-white px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                        placeholder={`Search ${slot.skill} papers by title…`}
                        aria-label={`Search ${slot.label}`}
                        value={paperSearch[slot.skill]}
                        onChange={(e) =>
                          setPaperSearch((curr) => ({ ...curr, [slot.skill]: e.target.value }))
                        }
                      />
                      <select
                        className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none disabled:opacity-50"
                        disabled={!options.length}
                        aria-label={slot.label}
                        {...form.register(slot.field)}
                      >
                        <option value="">
                          {options.length ? `Select published ${slot.label}…` : 'No published papers found'}
                        </option>
                        {options.map((paper) => (
                          <option key={paper.id} value={paper.id}>
                            {paper.title} ({paper.questionCount || 40} Qs)
                          </option>
                        ))}
                      </select>
                      {optionTotal > options.length ? (
                        <p className="text-[11px] text-[#71767d]">
                          Showing {options.length} of {optionTotal} papers. Type in the box to narrow the list.
                        </p>
                      ) : searching && !options.length ? (
                        <p className="text-[11px] text-[#71767d]">No paper matches that search.</p>
                      ) : null}
                    </div>

                    <div>
                      {current ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-bold">
                          <Check className="size-3" />
                          <span>Attached</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-[10.5px] font-bold">
                          <LockKeyhole className="size-3" />
                          <span>Required</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Student Audience Card */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-4">
            <h2 className="text-sm font-bold text-[#1f2328] flex items-center gap-2">
              <UsersRound className="size-4 text-[#C86D3B]" />
              <span>3. Assigned Student Audience</span>
            </h2>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                ['all', 'All Active Students', 'Automatically enroll all active students.'],
                ['selected', 'Selected Student Cohort', 'Search and select specific candidates.'],
              ].map(([value, title, copy]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-all ${
                    audienceMode === value
                      ? 'border-[#C86D3B] bg-[#FAF7F2] shadow-2xs'
                      : 'border-[#e5e7eb] hover:bg-[#fafafa]'
                  }`}
                >
                  <input
                    type="radio"
                    value={value}
                    className="mt-0.5 accent-[#C86D3B]"
                    {...form.register('audienceMode')}
                  />
                  <div>
                    <span className="block text-xs font-bold text-[#1f2328]">{title}</span>
                    <span className="mt-0.5 block text-[11px] text-[#71767d]">{copy}</span>
                  </div>
                </label>
              ))}
            </div>

            {audienceMode === 'selected' && (
              <div className="rounded-xl border border-[#e5e7eb] overflow-hidden bg-white">
                <div className="relative border-b border-[#f0f1f2] p-3">
                  <Search className="absolute left-6 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
                  <input
                    className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] pl-9 pr-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                    placeholder="Search students by name or email…"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                </div>
                <div className="max-h-64 divide-y divide-[#f0f1f2] overflow-y-auto">
                  {students.map((student) => {
                    const isChecked = selectedStudents.includes(student.id);
                    return (
                      <label
                        key={student.id}
                        className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-[#fafafa] transition-colors"
                      >
                        <input
                          type="checkbox"
                          className="accent-[#C86D3B]"
                          checked={isChecked}
                          onChange={(e) =>
                            setSelectedStudents((curr) =>
                              e.target.checked
                                ? [...new Set([...curr, student.id])]
                                : curr.filter((id) => id !== student.id),
                            )
                          }
                        />
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white">
                          {initials(student.fullName)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-[#1f2328]">
                            {student.fullName}
                          </p>
                          <p className="truncate text-[11px] text-[#71767d]">
                            {student.email}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
                <div className="border-t border-[#f0f1f2] px-4 py-2.5 text-xs text-[#71767d] bg-[#fafafa] font-semibold">
                  {selectedStudents.length} candidate(s) selected
                </div>
                {students.length < studentTotal ? (
                  <div className="border-t border-[#f0f1f2] px-4 py-2.5 text-center">
                    <button
                      type="button"
                      className="text-xs font-semibold text-[#C86D3B] hover:underline disabled:opacity-50"
                      disabled={loadingMore}
                      onClick={loadMoreStudents}
                    >
                      {loadingMore ? 'Loading…' : `Show more (${students.length} of ${studentTotal} shown)`}
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Who gives the Writing band */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-3">
            <h2 className="text-sm font-bold text-[#1f2328]">Writing marking</h2>
            <p className="text-xs text-[#71767d]">
              Students see no result until every paper is marked, then get one email with their bands.
              Reading and Listening are marked automatically from the answer key.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ['faculty', 'Faculty mark it', 'The result is released after a teacher has scored every Writing task.'],
                ['ai', 'AI marks it', 'The result is released when the AI evaluation finishes. The band is labelled AI-assessed, and a teacher can still overwrite it later.'],
              ].map(([value, title, text]) => (
                <label
                  key={value}
                  className={`cursor-pointer rounded-xl border p-3 text-xs ${
                    (formValues?.writingMarking ?? 'faculty') === value
                      ? 'border-[#1f2328] bg-[#fafafa]'
                      : 'border-[#e5e7eb]'
                  }`}
                >
                  <input type="radio" value={value} className="mr-2" {...form.register('writingMarking')} />
                  <span className="font-semibold text-[#1f2328]">{title}</span>
                  <span className="mt-1 block text-[#71767d]">{text}</span>
                </label>
              ))}
            </div>
          </div>
          </fieldset>
        </div>

        {/* ── Sidebar: Timing & Launch Readiness ── */}
        <div className="space-y-6">
          {/* Availability Schedule Card */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-2xs space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1f2328] flex items-center gap-2">
              <CalendarClock className="size-4 text-[#C86D3B]" />
              <span>Session Schedule</span>
            </h2>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1f2328]">Scheduled Start</label>
              <input
                type="datetime-local"
                className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                disabled={frozen}
                {...form.register('scheduledLaunchAt')}
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#1f2328]">Available Until</label>
              <input
                type="datetime-local"
                className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                {...form.register('availableUntil')}
              />
              {form.formState.errors.availableUntil && (
                <span className="text-[11px] text-rose-600">
                  {form.formState.errors.availableUntil.message}
                </span>
              )}
            </div>
          </div>

          {/* Launch Readiness Checklist Card */}
          <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-2xs space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1f2328]">
              Launch Checklist
            </h2>
            {readiness?.blockers?.length ? (
              <div className="space-y-2">
                {readiness.blockers.map((blocker) => (
                  <div
                    key={`${blocker.code}-${blocker.slot ?? ''}`}
                    className="flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-800 border border-amber-200"
                  >
                    <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                    <span>{blocker.message}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800 border border-emerald-200 font-semibold">
                <Check className="size-4 text-emerald-600 shrink-0" />
                <span>Authoritative server checks passed. Ready to launch.</span>
              </div>
            )}
          </div>

          {/* Submit Actions */}
          <div className="space-y-2.5">
            <button
              type="submit"
              disabled={form.formState.isSubmitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors disabled:opacity-50"
            >
              <Save className="size-3.5" />
              <span>{form.formState.isSubmitting ? 'Saving…' : 'Save Mock Draft'}</span>
            </button>

            <button
              type="button"
              disabled={!canLaunch}
              onClick={handleLaunch}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#d8dce0] bg-white px-4 py-2.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#FAF7F2] hover:border-[#C86D3B] transition-colors disabled:opacity-40"
            >
              <CalendarClock className="size-3.5 text-[#C86D3B]" />
              <span>
                {launching
                  ? 'Launching…'
                  : mockStatus === 'live'
                    ? 'Already Live'
                    : 'Schedule / Launch Mock'}
              </span>
            </button>

            {canCancel ? (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-xs font-semibold text-rose-700 shadow-2xs hover:bg-rose-50 transition-colors"
              >
                <span>Cancel this mock</span>
              </button>
            ) : null}
            {mockStatus === 'cancelled' ? (
              <p data-testid="mock-cancelled" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                This mock was cancelled. Students no longer see it.
              </p>
            ) : null}
          </div>
        </div>
      </form>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { countCmsQuestions } from '@ielts/shared';
import { listCmsPassages, publishCmsPaper } from '@/lib/auth-client';
import {
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  CircleAlert,
  Plus,
  Search,
  X,
  Layers,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';

export default function PaperAssembler() {
  const [passages, setPassages] = useState([]);
  const [selected, setSelected] = useState([]);
  const [paperTitle, setPaperTitle] = useState('Cambridge Academic Reading Practice Paper');
  // Students filter practice material by source first, then by the volume
  // within it — Cambridge, then Cambridge 4. Both live on the paper because
  // that is the unit a student picks and the unit that has one source.
  const [source, setSource] = useState('Cambridge');
  const [sourceVolume, setSourceVolume] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listCmsPassages()
      .then((data) => setPassages(Array.isArray(data) ? data : []))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load passages'));
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return passages;
    return passages.filter((p) => String(p.title || '').toLowerCase().includes(q));
  }, [passages, searchQuery]);

  const selectedCount = useMemo(
    () =>
      selected.reduce((acc, id) => {
        const passage = passages.find((p) => p.id === id);
        return acc + countCmsQuestions(passage?.blocks || []);
      }, 0),
    [selected, passages],
  );

  const isReadyToPublish = selectedCount >= 39 && selectedCount <= 40 && selected.length === 3;

  const toggle = (id) => {
    if (selected.includes(id)) {
      setSelected((prev) => prev.filter((row) => row !== id));
      return;
    }
    if (selected.length >= 3) {
      toast.error('You can only select 3 passages for a standard IELTS paper.');
      return;
    }
    setSelected((prev) => [...prev, id]);
  };

  const removeSlot = (slotIndex) => {
    setSelected((prev) => prev.filter((_, i) => i !== slotIndex));
  };

  const publish = async () => {
    if (!selected.length) {
      toast.error('Select 3 passages.');
      return;
    }
    if (selectedCount < 39 || selectedCount > 40) {
      toast.error(`A paper must have 39 or 40 questions. You currently have ${selectedCount}.`);
      return;
    }
    setSaving(true);
    try {
      const volume = sourceVolume.trim();
      const result = await publishCmsPaper({
        title: paperTitle.trim() || 'Cambridge Academic Reading Practice Paper',
        passageIds: selected,
        ...(source.trim() ? { source: source.trim() } : {}),
        ...(volume ? { sourceVolume: Number(volume) } : {}),
      });
      toast.success(`Published “${result.title}” with ${result.questionCount} questions.`);
      setSelected([]);
      setPaperTitle('Cambridge Academic Reading Practice Paper');
      setSourceVolume('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not publish paper');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/20 bg-[#FAF7F2] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2">
            <span>◆</span>
            <span>Reading Test Assembler</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Assemble Reading Paper
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            Assemble 3 passages in sequence (Part 1, Part 2, Part 3). Standard IELTS format requires 39 or 40 total questions.
          </p>
        </div>

        <button
          type="button"
          onClick={publish}
          disabled={saving || !isReadyToPublish}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors disabled:opacity-40"
        >
          <BookOpenCheck className="size-3.5" />
          <span>{saving ? 'Publishing…' : 'Publish Reading Paper'}</span>
        </button>
      </div>

      {/* ── 3-Part Visual Stepper Tray ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#f0f1f2] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-[#C86D3B]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1f2328]">
              Test Paper Composition (3 Parts Required)
            </h2>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-xs font-bold ${
              isReadyToPublish
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {isReadyToPublish ? (
              <CheckCircle2 className="size-3.5 text-emerald-600" />
            ) : (
              <CircleAlert className="size-3.5 text-amber-600" />
            )}
            <span>
              {selected.length}/3 Parts · {selectedCount}/40 Questions{' '}
              {isReadyToPublish ? '— Ready' : '— Incomplete'}
            </span>
          </div>
        </div>

        {/* 3 Slot Cards */}
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((slotIndex) => {
            const passageId = selected[slotIndex];
            const passage = passages.find((p) => p.id === passageId);
            const qCount = passage ? countCmsQuestions(passage.blocks || []) : 0;

            return (
              <div
                key={slotIndex}
                className={`relative rounded-2xl border p-4 transition-all ${
                  passage
                    ? 'border-[#C86D3B] bg-[#FAF7F2] shadow-2xs'
                    : 'border-dashed border-[#d8dce0] bg-[#fafafa]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
                        passage ? 'bg-[#1f2328] text-white' : 'bg-[#e5e7eb] text-[#71767d]'
                      }`}
                    >
                      {slotIndex + 1}
                    </span>
                    <span className="text-xs font-bold text-[#1f2328]">
                      Part {slotIndex + 1}
                    </span>
                  </div>

                  {passage && (
                    <button
                      type="button"
                      onClick={() => removeSlot(slotIndex)}
                      className="text-[#71767d] hover:text-rose-600 p-0.5 rounded-md"
                      title="Remove Slot"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <div className="mt-3 min-h-[40px]">
                  {passage ? (
                    <div>
                      <p className="font-bold text-xs text-[#1f2328] line-clamp-1">
                        {passage.title}
                      </p>
                      <p className="mt-1 text-[11px] font-semibold text-[#71767d]">
                        {qCount} questions · {passage.blocks?.length || 0} blocks
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-[#71767d] italic">
                      Empty slot. Click a passage from the library below to assign.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Paper Title input */}
        <div className="pt-2">
          <label className="text-xs font-semibold text-[#1f2328] mb-1 block">
            Paper Title
          </label>
          <input
            type="text"
            value={paperTitle}
            onChange={(e) => setPaperTitle(e.target.value)}
            placeholder="Cambridge Academic Reading Practice Paper"
            className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
          />
        </div>

        {/* Source and volume — what students filter practice papers by */}
        <div className="grid gap-3 pt-2 sm:grid-cols-[2fr_1fr]">
          <div>
            <label htmlFor="paper-source" className="text-xs font-semibold text-[#1f2328] mb-1 block">
              Source
            </label>
            <input
              id="paper-source"
              type="text"
              list="paper-source-options"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Cambridge"
              className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            />
            <datalist id="paper-source-options">
              <option value="Cambridge" />
              <option value="Practice Test Plus" />
              <option value="Road to IELTS" />
            </datalist>
          </div>
          <div>
            <label htmlFor="paper-source-volume" className="text-xs font-semibold text-[#1f2328] mb-1 block">
              Volume
            </label>
            <input
              id="paper-source-volume"
              type="number"
              min="1"
              value={sourceVolume}
              onChange={(e) => setSourceVolume(e.target.value)}
              placeholder="e.g. 15"
              className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* ── Passage Selection Library ── */}
      <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="border-b border-[#f0f1f2] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search library passages…"
              className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] pl-9 pr-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            />
          </div>

          <span className="text-xs text-[#71767d]">
            Click any passage row to assign or remove.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="border-b border-[#f0f1f2] bg-[#f8f9fa] text-[10.5px] font-bold uppercase tracking-wider text-[#71767d]">
              <tr>
                <th className="w-24 px-5 py-3.5">Assigned Part</th>
                <th className="px-5 py-3.5">Passage Title</th>
                <th className="px-5 py-3.5">Questions</th>
                <th className="px-5 py-3.5">Blocks</th>
                <th className="px-5 py-3.5">Created Date</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f2]">
              {filtered.length ? (
                filtered.map((p) => {
                  const index = selected.indexOf(p.id);
                  const isSelected = index !== -1;
                  const qCount = countCmsQuestions(p.blocks || []);

                  return (
                    <tr
                      key={p.id}
                      onClick={() => toggle(p.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#FAF7F2] hover:bg-[#FAF7F2]/80'
                          : 'hover:bg-[#f8f9fa]/70'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        {isSelected ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#1f2328] px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-2xs">
                            <span>Part {index + 1}</span>
                          </span>
                        ) : (
                          <span className="grid size-6 place-items-center rounded-full border border-[#d8dce0] text-xs font-semibold text-[#71767d]">
                            +
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-[#1f2328]">
                        <div className="flex items-center gap-2">
                          <BookOpen className="size-3.5 text-[#565b61]" />
                          <span>{p.title}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d] font-semibold">
                        {qCount} questions
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {p.blocks?.length || 0} blocks
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(p.id);
                          }}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                            isSelected
                              ? 'border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                              : 'border border-[#d8dce0] bg-white text-[#1f2328] hover:bg-[#f8f9fa]'
                          }`}
                        >
                          {isSelected ? 'Remove' : 'Assign Slot'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-[#71767d]">
                    <BookOpen className="mx-auto mb-3 size-8 text-[#71767d]" />
                    <p className="font-bold text-[#1f2328]">No passages found</p>
                    <p className="mt-1 text-xs">Create reading passages in the Reading Builder first.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { countCmsQuestions } from '@ielts/shared';
import { listCmsPassages, publishCmsPaper } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';

export default function PaperAssembler() {
  const [passages, setPassages] = useState([]);
  const [selected, setSelected] = useState([]);
  const [paperTitle, setPaperTitle] = useState('New 40-Question Practice Test');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listCmsPassages()
      .then((data) => setPassages(Array.isArray(data) ? data : []))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load passages'));
  }, []);

  const selectedCount = useMemo(
    () =>
      selected.reduce((acc, id) => {
        const passage = passages.find((p) => p.id === id);
        return acc + countCmsQuestions(passage?.blocks || []);
      }, 0),
    [selected, passages],
  );

  const toggle = (id) => {
    if (selected.includes(id)) {
      setSelected((prev) => prev.filter((row) => row !== id));
      return;
    }
    if (selected.length >= 3) {
      toast.error('You can only select up to 3 passages for a standard IELTS paper.');
      return;
    }
    setSelected((prev) => [...prev, id]);
  };

  const publish = async () => {
    if (!selected.length) {
      toast.error('Select at least one passage.');
      return;
    }
    if (selectedCount < 39 || selectedCount > 40) {
      toast.error(`A paper must have 39 or 40 questions. You currently have ${selectedCount}.`);
      return;
    }
    setSaving(true);
    try {
      const result = await publishCmsPaper({
        title: paperTitle.trim() || 'New 40-Question Practice Test',
        passageIds: selected,
      });
      toast.success(`Published “${result.title}” with ${result.questionCount} questions.`);
      setSelected([]);
      setPaperTitle('New 40-Question Practice Test');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not publish paper');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Exams</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Paper assembler</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Select up to three builder passages in Part 1–3 order. Publish creates a live reading
            paper students can sit immediately.
          </p>
        </div>
        <Button type="button" onClick={publish} disabled={saving || !selected.length}>
          {saving ? 'Publishing…' : 'Publish full paper'}
        </Button>
      </div>

      <Card className="p-6">
        <label className="mb-1.5 block text-sm font-medium">Test paper title</label>
        <Input className="mb-8 text-lg" value={paperTitle} onChange={(e) => setPaperTitle(e.target.value)} />

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold">Available passages (select 3)</h2>
          <span className="rounded-full bg-accent px-3 py-1 text-sm font-bold text-accent-foreground">
            Selected questions: {selectedCount} / 40
          </span>
        </div>

        {passages.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-muted-foreground">
            No passages built yet. Go to Reading builder to create some.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {passages.map((p) => {
              const isSelected = selected.includes(p.id);
              const index = selected.indexOf(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggle(p.id)}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    isSelected
                      ? 'border-primary bg-accent ring-2 ring-primary/20'
                      : 'border-border hover:border-primary/40 hover:bg-secondary/40'
                  }`}
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h3 className="truncate font-bold" title={p.title}>
                      {p.title}
                    </h3>
                    {isSelected ? (
                      <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-white">
                        {index + 1}
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {countCmsQuestions(p.blocks || [])} questions
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 p-6">
          <h3 className="mb-2 font-bold text-amber-900">How this works</h3>
          <p className="text-sm leading-6 text-amber-800">
            Publish joins passages in the order you selected (1, 2, 3), re-numbers questions across
            the paper, and writes a published reading paper. It then appears in Paper library and in
            student Reading practice.
          </p>
        </div>
      </Card>
    </div>
  );
}

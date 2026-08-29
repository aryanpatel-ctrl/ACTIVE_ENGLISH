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
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Reading</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Assembler</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Select up to three passages in Part 1–3 order. A published paper must have 39 or 40
            questions.
          </p>
        </div>
        <Button type="button" onClick={publish} disabled={saving || !selected.length}>
          {saving ? 'Publishing…' : 'Publish paper'}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Paper title
            </label>
            <Input
              value={paperTitle}
              onChange={(e) => setPaperTitle(e.target.value)}
              placeholder="New 40-Question Practice Test"
            />
          </div>
          <div className="lg:w-72">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Search
            </label>
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search passages…"
            />
          </div>
          <span className="rounded-full bg-accent px-3 py-2 text-sm font-bold text-accent-foreground lg:mb-0.5">
            {selectedCount} / 40 questions
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-16 px-4 py-3">Part</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Questions</th>
                <th className="px-4 py-3">Blocks</th>
                <th className="px-4 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length ? (
                filtered.map((p) => {
                  const index = selected.indexOf(p.id);
                  const isSelected = index !== -1;
                  return (
                    <tr
                      key={p.id}
                      className={`cursor-pointer ${isSelected ? 'bg-accent/70' : 'hover:bg-secondary/35'}`}
                      onClick={() => toggle(p.id)}
                    >
                      <td className="px-4 py-3">
                        {isSelected ? (
                          <span className="grid size-7 place-items-center rounded-full bg-primary text-xs font-bold text-white">
                            {index + 1}
                          </span>
                        ) : (
                          <span className="grid size-7 place-items-center rounded-full border border-border text-xs text-muted-foreground">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">{p.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {countCmsQuestions(p.blocks || [])}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{p.blocks?.length || 0}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="5" className="px-6 py-16 text-center text-muted-foreground">
                    {searchQuery
                      ? 'No passages match your search.'
                      : 'No passages yet. Create some in Reading builder first.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
          Click a row to assign Part 1, then 2, then 3. Click again to remove it.
        </div>
      </Card>
    </div>
  );
}

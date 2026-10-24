'use client';

import { useLatestRequest } from '@/hooks/useLatestRequest';
import { useEffect, useMemo, useState } from 'react';
import { getPaper, listPapers } from '@/lib/auth-client';
import { toast } from 'sonner';

const PAPER_PAGE_SIZE = 100;

// Published papers of one skill. The list is searched on the server and capped
// at PAPER_PAGE_SIZE, so the caller shows how many matched; a paper that is
// already attached is fetched by id so it stays selectable even when it is
// outside the shown page.
export function usePaperOptions(skill, search, selectedId) {
  const [result, setResult] = useState({ items: [], total: 0 });
  const [attached, setAttached] = useState(null);
  const begin = useLatestRequest();

  useEffect(() => {
    const timer = setTimeout(() => {
      const request = begin();
      listPapers({
        status: 'published',
        skill,
        search: search || undefined,
        pageSize: PAPER_PAGE_SIZE,
      })
        .then((value) => {
          if (!request.isCurrent()) return;
          const items = Array.isArray(value) ? value : value.items ?? [];
          setResult({ items, total: Array.isArray(value) ? items.length : value.total ?? items.length });
        })
        .catch((err) =>
          toast.error(err instanceof Error ? err.message : 'Could not load papers'),
        );
    }, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [begin, search, skill]);

  useEffect(() => {
    if (!selectedId || result.items.some((paper) => paper.id === selectedId)) return;
    let cancelled = false;
    getPaper(selectedId)
      .then((paper) => {
        if (!cancelled) setAttached(paper);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [result.items, selectedId]);

  return useMemo(() => {
    const items = [...result.items];
    if (selectedId && attached?.id === selectedId && !items.some((paper) => paper.id === selectedId)) {
      items.unshift(attached);
    }
    return { items, total: result.total };
  }, [attached, result, selectedId]);
}

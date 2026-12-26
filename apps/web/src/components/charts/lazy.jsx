'use client';

import dynamic from 'next/dynamic';

// The chart library is only downloaded when one of these is rendered.
const loading = () => <div className="h-full w-full animate-pulse rounded-md bg-[#f0f1f2]" aria-hidden="true" />;
const lazy = (name) =>
  dynamic(() => import('./charts').then((m) => m[name]), { ssr: false, loading });

export const SkillAveragesChart = lazy('SkillAveragesChart');
export const BandTrendChart = lazy('BandTrendChart');
export const CountBarChart = lazy('CountBarChart');
export const MockSkillChart = lazy('MockSkillChart');

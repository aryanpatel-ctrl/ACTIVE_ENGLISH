'use client';

// Every recharts chart in the app lives here so the library (large) is fetched
// only when a chart is about to be shown. Import these through `next/dynamic`
// (see charts/lazy.js), never directly from a page.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

// 'results' is the dark chart on the results page; 'dashboard' the blue chart
// with the Band 7.5 target line.
const THEMES = {
  results: {
    accent: '#1f2328',
    tick: '#71767d',
    tooltipBorder: '#e5e7eb',
    tooltipWeight: 500,
    lineWidth: 2,
    target: false,
    cursorLine: '#d8dce0',
  },
  dashboard: {
    accent: '#1967d2',
    tick: '#5f6368',
    tooltipBorder: '#dadce0',
    tooltipWeight: 600,
    lineWidth: 2.2,
    target: true,
    cursorLine: '#dadce0',
  },
};

const MARGIN = { top: 8, right: 8, left: -18, bottom: 0 };

function tooltipStyle(theme) {
  return {
    borderRadius: '8px',
    border: `1px solid ${theme.tooltipBorder}`,
    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
    color: '#1f2328',
    fontSize: '12px',
    fontWeight: theme.tooltipWeight,
  };
}

export function SkillAveragesChart({ data, variant = 'results' }) {
  const theme = THEMES[variant] ?? THEMES.results;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={MARGIN}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f1f2" />
        <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={11} tick={{ fill: theme.tick }} />
        <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} tick={{ fill: theme.tick }} />
        <Tooltip
          formatter={(value, _name, item) =>
            item?.payload?.hasData
              ? [Number(value).toFixed(1), 'Average Band']
              : ['—', 'Average Band']
          }
          cursor={{ fill: '#f8f9fa' }}
          contentStyle={tooltipStyle(theme)}
        />
        {theme.target ? <ReferenceLine y={7.5} stroke={theme.accent} strokeDasharray="3 3" /> : null}
        <Bar dataKey="average" fill={theme.accent} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function BandTrendChart({ data, variant = 'results' }) {
  const theme = THEMES[variant] ?? THEMES.results;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={MARGIN}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f1f2" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={10} tick={{ fill: theme.tick }} />
        <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} tick={{ fill: theme.tick }} />
        <Tooltip
          formatter={(value) => [Number(value).toFixed(1), 'Band Score']}
          cursor={{ stroke: theme.cursorLine }}
          contentStyle={tooltipStyle(theme)}
        />
        {theme.target ? <ReferenceLine y={7.5} stroke={theme.accent} strokeDasharray="3 3" /> : null}
        <Line
          type="monotone"
          dataKey="band"
          stroke={theme.accent}
          strokeWidth={theme.lineWidth}
          dot={{ r: 3, fill: theme.accent, strokeWidth: 0 }}
          activeDot={{ r: 4.5, fill: theme.accent, stroke: '#fff', strokeWidth: 2 }}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}

const MOCK_MARGIN = { top: 8, right: 8, left: -16, bottom: 0 };

// Admin mock results: a bar per category with a count (students).
export function CountBarChart({ data, xKey }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={MOCK_MARGIN}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey={xKey} axisLine={false} tickLine={false} fontSize={xKey === 'band' ? 10 : 11} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} fontSize={10} />
        <Tooltip cursor={{ fill: 'var(--secondary)' }} />
        <Bar dataKey="count" name="Students" fill="var(--primary)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function MockSkillChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={MOCK_MARGIN}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={11} />
        <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} />
        <Tooltip
          formatter={(value, _name, item) =>
            item?.payload?.hasData ? [Number(value).toFixed(1), 'Average'] : ['—', 'Average']
          }
          cursor={{ fill: 'var(--secondary)' }}
        />
        <Bar dataKey="average" name="Average" fill="var(--primary)" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

'use client';

import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Gift } from 'lucide-react';
import './StudentCalendar.css';

const CALENDAR_DATE = new Date();
const CALENDAR_YEAR = CALENDAR_DATE.getFullYear();
const CALENDAR_MONTH = CALENDAR_DATE.getMonth();
const CALENDAR_TODAY = CALENDAR_DATE.getDate();
const CALENDAR_COMPLETED_DAYS = Math.max(0, CALENDAR_TODAY - 2);

const getCalendarData = (year, month) => {
  const isCurrentMonth = year === CALENDAR_YEAR && month === CALENDAR_MONTH;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  const cells = [];
  for (let i = 0; i < firstDay; i++) {
    cells.push(null);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const visibleDays = isCurrentMonth ? CALENDAR_TODAY : daysInMonth;
    const state =
      day > visibleDays
        ? 'upcoming'
        : day === CALENDAR_TODAY && isCurrentMonth
          ? 'today'
          : day === 17
            ? 'missed'
            : 'complete';
    cells.push({ day, state });
  }

  return {
    label: new Intl.DateTimeFormat('en-US', { month: 'long' }).format(new Date(year, month, 1)),
    cells,
    isCurrentMonth,
    daysInMonth,
    completedDays: isCurrentMonth ? CALENDAR_COMPLETED_DAYS : daysInMonth - 1,
    longestStreak: isCurrentMonth ? 6 : 14,
  };
};

export default function StudentCalendar() {
  const [calendarCursor, setCalendarCursor] = useState(
    new Date(CALENDAR_YEAR, CALENDAR_MONTH, 1)
  );
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);

  const calendar = getCalendarData(calendarCursor.getFullYear(), calendarCursor.getMonth());

  const moveCalendar = (offset) => {
    setCalendarCursor(
      (current) => new Date(current.getFullYear(), current.getMonth() + offset, 1)
    );
  };

  const availableMonths = [0, 1, 2].map(
    (monthsAgo) => new Date(CALENDAR_YEAR, CALENDAR_MONTH - monthsAgo, 1)
  );

  return (
    <div className="student-streak-side">
      <div className="student-calendar-header">
        <button
          type="button"
          className="student-calendar-nav"
          onClick={() => moveCalendar(-1)}
          aria-label="Previous month"
          title="Previous month"
        >
          <ChevronLeft size={16} strokeWidth={2.5} />
        </button>
        <div className="student-calendar-month-picker">
          <button
            type="button"
            className="student-calendar-month"
            onClick={() => setMonthPickerOpen((open) => !open)}
            aria-expanded={monthPickerOpen}
            aria-haspopup="listbox"
          >
            <strong>{calendar.label}</strong>
            {monthPickerOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          {monthPickerOpen ? (
            <div
              className="student-calendar-month-options"
              role="listbox"
              aria-label="Select practice month"
            >
              {availableMonths.map((month) => {
                const isSelected =
                  month.getFullYear() === calendarCursor.getFullYear() &&
                  month.getMonth() === calendarCursor.getMonth();
                return (
                  <button
                    key={month.toISOString()}
                    type="button"
                    className={isSelected ? 'is-selected' : undefined}
                    onClick={() => {
                      setCalendarCursor(month);
                      setMonthPickerOpen(false);
                    }}
                    role="option"
                    aria-selected={isSelected}
                  >
                    {new Intl.DateTimeFormat('en-US', {
                      month: 'long',
                      year: 'numeric',
                    }).format(month)}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <button
          type="button"
          className="student-calendar-nav"
          onClick={() => moveCalendar(1)}
          disabled={calendar.isCurrentMonth}
          aria-label="Next month"
          title="Next month"
        >
          <ChevronRight size={16} strokeWidth={2.5} />
        </button>
      </div>
      
      <div className="student-calendar-weekdays" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      
      <div className="student-activity-grid" aria-label={`${calendar.label} practice activity`}>
        {calendar.cells.map((cell, index) =>
          cell ? (
            <span
              key={cell.day}
              className={`student-activity-day is-${cell.state}`}
              title={`${calendar.label} ${cell.day}`}
            >
              {cell.day}
            </span>
          ) : (
            <span
              key={`empty-${index}`}
              className="student-activity-day is-empty"
              aria-hidden="true"
            />
          )
        )}
      </div>
      
      <div className="student-calendar-meta">
        <span>
          {calendar.completedDays} / {calendar.daysInMonth} days active
        </span>
        <span>Best: {calendar.longestStreak} days</span>
      </div>
      
      <div className="student-reward">
        <span className="student-reward-icon">
          <Gift size={16} strokeWidth={2.5} />
        </span>
        <div>
          <strong>Monthly reward</strong>
          <p>
            Finish the month with your latest overall score and earn{' '}
            <b>+15 days</b> subscription.
          </p>
        </div>
      </div>
    </div>
  );
}

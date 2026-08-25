'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  TAB_DURATION,
  adminRailIcons,
  previewCommands,
  previewTabs,
  students,
  tabOrder,
} from '@/data/admin-preview';
import { cn } from '@/lib/cn';
import AddStudentView from './AddStudentView';
import AnalyticsView from './AnalyticsView';
import MockBuilderView from './MockBuilderView';
import StudentsView from './StudentsView';
import styles from './ProductPreview.module.css';

export default function ProductPreview() {
  const [activeView, setActiveView] = useState('students');
  const [selectedStudent, setSelectedStudent] = useState(students[0]);
  const [contentVisible, setContentVisible] = useState(true);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const activeCommand = useMemo(() => previewCommands[activeView], [activeView]);
  const timerRef = useRef(null);
  const frameRef = useRef(null);
  const startTimeRef = useRef(0);

  const goToTab = useCallback((view) => {
    setContentVisible(false);
    setTimeout(() => {
      setActiveView(view);
      setContentVisible(true);
      setProgress(0);
      startTimeRef.current = Date.now();
    }, 280);
  }, []);

  const advance = useCallback(() => {
    setActiveView((prev) => {
      const nextIndex = (tabOrder.indexOf(prev) + 1) % tabOrder.length;
      const next = tabOrder[nextIndex];
      setContentVisible(false);
      setTimeout(() => {
        setActiveView(next);
        setContentVisible(true);
        setProgress(0);
        startTimeRef.current = Date.now();
      }, 280);
      return prev;
    });
  }, []);

  useEffect(() => {
    if (paused) {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      return;
    }
    startTimeRef.current = Date.now() - progress * TAB_DURATION;
    const tick = () => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min(elapsed / TAB_DURATION, 1);
      setProgress(pct);
      if (pct < 1) {
        frameRef.current = requestAnimationFrame(tick);
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [paused, activeView, progress]);

  useEffect(() => {
    if (paused) return undefined;
    timerRef.current = setTimeout(advance, TAB_DURATION);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [advance, paused, activeView]);

  return (
    <section
      id="product"
      className={cn(styles.productVisual, 'container')}
      aria-label="IELTS OS admin platform preview"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={styles.commandBar}>
        <div className={styles.commandBarCopy}>
          <strong
            className={cn(
              styles.commandText,
              contentVisible ? styles.isVisible : cn(styles.isLeave, styles.isHidden),
            )}
          >
            {activeCommand}
          </strong>
        </div>
        <span className={styles.commandCta} aria-hidden="true">
          →
        </span>
      </div>

      <div className={styles.adminPreviewStack}>
        <div className={cn(styles.adminSheet, styles.sheetOne)} />
        <div className={cn(styles.adminSheet, styles.sheetTwo)} />
        <div className={styles.adminConsole}>
          <aside className={styles.adminRail} aria-label="Admin modules">
            {adminRailIcons.map((icon, index) => (
              <span key={icon} className={index === 1 ? styles.isActive : undefined}>
                {icon}
              </span>
            ))}
          </aside>
          <div className={styles.adminScreenPreview}>
            <header className={styles.adminScreenTop}>
              <div>
                <span className={styles.miniLabel}>Institute Admin</span>
                <h2>Student Performance OS</h2>
              </div>
              <div className={styles.adminTopActions}>
                <button type="button">Notifications</button>
                <span className={styles.adminUserDot}>IP</span>
              </div>
            </header>

            <div className={styles.adminTabs} role="tablist" aria-label="Admin preview sections">
              {previewTabs.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeView === tab.id}
                  className={activeView === tab.id ? styles.isActive : undefined}
                  onClick={() => {
                    setPaused(true);
                    goToTab(tab.id);
                    setTimeout(() => setPaused(false), TAB_DURATION + 500);
                  }}
                >
                  {tab.label}
                  {activeView === tab.id ? (
                    <span
                      className={styles.tabProgressBar}
                      style={{ transform: `scaleX(${progress})` }}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              ))}
            </div>

            <div
              className={cn(
                styles.adminWorkspace,
                activeView !== 'students' && styles.isAlt,
                contentVisible ? styles.pvContentIn : styles.pvContentOut,
              )}
            >
              {activeView === 'students' ? (
                <StudentsView selected={selectedStudent} onSelect={setSelectedStudent} />
              ) : null}
              {activeView === 'add' ? <AddStudentView /> : null}
              {activeView === 'analytics' ? <AnalyticsView /> : null}
              {activeView === 'mock' ? <MockBuilderView /> : null}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

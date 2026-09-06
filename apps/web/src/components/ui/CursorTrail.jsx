'use client';

import { useEffect, useMemo, useRef } from 'react';

export default function CursorTrail() {
  const dotsRef = useRef([]);
  const dotsConfig = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => {
        const ratio = i / 4;
        return {
          size: Math.round(12 - 8 * ratio),
          opacity: 0.6 * (1 - ratio) + 0.1,
        };
      }),
    [],
  );

  useEffect(() => {
    if (
      !window.matchMedia('(pointer: fine)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;

    let initX = window.innerWidth / 2;
    let initY = window.innerHeight / 2;
    let positions = Array.from({ length: 5 }, () => ({ x: initX, y: initY }));
    let animFrame = null;
    let timeoutId = null;

    dotsRef.current.forEach((dot) => {
      if (dot) dot.style.opacity = '0';
    });

    const render = () => {
      for (let i = 0; i < positions.length; i++) {
        const pos = positions[i];
        const dot = dotsRef.current[i];
        if (dot) {
          dot.style.transform = `translate(${pos.x}px, ${pos.y}px) translate(-50%, -50%)`;
        }
      }
      animFrame = null;
    };

    const hide = () => {
      dotsRef.current.forEach((dot) => {
        if (dot) dot.style.opacity = '0';
      });
    };

    const handleMouseMove = (e) => {
      positions.unshift({ x: e.clientX, y: e.clientY });
      positions.pop();

      if (animFrame === null) {
        animFrame = window.requestAnimationFrame(render);
      }

      dotsRef.current.forEach((dot, idx) => {
        if (dot) dot.style.opacity = String(dotsConfig[idx].opacity);
      });

      if (timeoutId !== null) clearTimeout(timeoutId);
      timeoutId = setTimeout(hide, 150);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (animFrame !== null) window.cancelAnimationFrame(animFrame);
      if (timeoutId !== null) clearTimeout(timeoutId);
    };
  }, [dotsConfig]);

  return (
    <div className="cursor-trail pointer-events-none fixed inset-0 z-[9999]" aria-hidden="true">
      {dotsConfig.map((config, index) => (
        <div
          key={index}
          ref={(el) => {
            dotsRef.current[index] = el;
          }}
          className="cursor-trail-dot fixed rounded-full bg-[#e75532] will-change-transform transition-opacity duration-150 ease-out pointer-events-none"
          style={{
            width: config.size,
            height: config.size,
            opacity: 0,
          }}
        />
      ))}
    </div>
  );
}

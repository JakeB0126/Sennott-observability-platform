import { useEffect, useRef, useState } from 'react';
import styles from '../Explore.module.css';

// SVG strings are produced only by our escaped renderers from bundled report
// fixtures. No remote markup or user-supplied HTML is accepted.
export function ReportChart({ renderChart, label, compact = false }) {
  const container = useRef(null);
  const [width, setWidth] = useState(compact ? 520 : 1064);
  const [tip, setTip] = useState(null);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(compact ? 400 : 520, Math.round(entry.contentRect.width))));
    observer.observe(container.current); return () => observer.disconnect();
  }, [compact]);
  const rendered = renderChart(width).replace('tabindex="-1"', 'tabindex="0"');
  const svgWidth = rendered.match(/viewBox="0 0 ([\d.]+) /)?.[1];
  const markup = svgWidth ? rendered.replace('<svg ', `<svg style="width:${svgWidth}px" `) : rendered;
  function showTip(event) {
    const mark = event.target.closest('[data-tip]');
    if (mark) setTip({ markup, text: mark.dataset.tip });
  }
  function navigate(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const marks = [...container.current.querySelectorAll('[data-tip]')];
    const index = marks.indexOf(event.target); if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? marks.length - 1 : Math.max(0, Math.min(marks.length - 1, index + (event.key === 'ArrowRight' ? 1 : -1)));
    marks[index].tabIndex = -1; marks[next].tabIndex = 0; marks[next].focus();
  }
  return <div ref={container} className={`${styles.chartContainer} ${compact ? styles.compactChart : ''}`}>
    <div className={styles.chartScroll} role="region" aria-label={label} tabIndex={0} onMouseOver={showTip} onFocus={showTip} onKeyDown={navigate} dangerouslySetInnerHTML={{ __html: markup }} />
    <p className={styles.chartHint}>Hover or focus for values; use ← → between observations. Scroll horizontally when needed.</p>
    {tip?.markup === markup && <p className={styles.chartReadout} role="status">{tip.text}</p>}
  </div>;
}

import { useEffect, useId, useRef } from 'react';
import styles from './LiveIssues.module.css';

export function Severity({value}) {
  return <span className={`${styles.badge} ${value === 'High' ? styles.high : styles.review}`}>{value}</span>;
}

export function Fact({label, children}) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

export function DetailDrawer({title, badge, closeLabel, close, children}) {
  const titleId = useId();
  const dialog = useRef(null);
  useEffect(() => {
    const panel = dialog.current;
    const phone = window.matchMedia('(max-width: 760px)');
    function open() {
      panel.close();
      if (phone.matches) panel.showModal(); else panel.show();
      panel.querySelector('button').focus({preventScroll:true});
    }
    open();
    phone.addEventListener('change', open);
    function escape(event) {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
    }
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      phone.removeEventListener('change', open);
      panel.close();
    };
  }, [close]);

  return <dialog ref={dialog} className={styles.panel} aria-labelledby={titleId}
    onCancel={event => {event.preventDefault(); close();}}>
    <header className={styles.panelHead}>
      <div>{badge}<h2 id={titleId}>{title}</h2></div>
      <button className={styles.close} onClick={close} aria-label={closeLabel}>×</button>
    </header>
    {children}
  </dialog>;
}

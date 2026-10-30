import styles from './StatePanel.module.css';

export function StatePanel({ eyebrow, title, description, children, role = 'status' }) {
  return (
    <div className={styles.panel} role={role}>
      {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
      <h3>{title}</h3>
      <p className={styles.description}>{description}</p>
      {children}
    </div>
  );
}

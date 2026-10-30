import chevron from '../../assets/chevron.svg';
import styles from './Controls.module.css';

export function FilterSelect({ id, label, value, onChange, options, disabled, allOption = true, prefix = true, visibleLabel = false }) {
  return (
    <div className={styles.select}>
      <label className={visibleLabel ? styles.visibleLabel : 'sr-only'} htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={onChange} disabled={disabled}>
        {allOption && <option value="all">{label}: All</option>}
        {options.map(option => <option key={option.value} value={option.value} disabled={option.disabled}>{prefix ? `${label}: ` : ''}{option.label}</option>)}
      </select>
      <span className={styles.chevronSlot} aria-hidden="true"><img src={chevron} alt="" /></span>
    </div>
  );
}

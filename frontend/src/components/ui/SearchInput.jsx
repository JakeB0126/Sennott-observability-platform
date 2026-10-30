import searchIcon from '../../assets/search.svg';
import styles from './Controls.module.css';

export function SearchInput({ id, label, value, onChange, disabled }) {
  return (
    <div className={styles.search}>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <span className={styles.iconSlot} aria-hidden="true"><img src={searchIcon} alt="" /></span>
      <input id={id} type="search" placeholder={label} value={value} onChange={onChange} disabled={disabled} autoComplete="off" />
    </div>
  );
}

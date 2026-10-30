import { useRef, useState } from 'react';
import { FilterSelect } from '../../components/ui/FilterSelect.jsx';
import { Button } from '../../components/ui/Button.jsx';
import chevron from '../../assets/chevron.svg';
import styles from './Explore.module.css';

export function ExploreSelect({ label, ...props }) {
  return <FilterSelect {...props} id={`explore-${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`} label={label} visibleLabel allOption={false} prefix={false} />;
}
export function SensorPicker({ sensors, eligible, selected, onChange, browse = true }) {
  const [search, setSearch] = useState('');
  const details = useRef(null);
  const close = () => { details.current.open = false; details.current.querySelector('summary').focus(); };
  const step = delta => { const i = Math.max(0, eligible.indexOf(selected[0])); onChange([eligible[(i + delta + eligible.length) % eligible.length]]); };
  const visible = Object.entries(sensors).filter(([id, s]) => `${id} ${s.name}`.toLowerCase().includes(search.toLowerCase()));
  return <div className={styles.picker}><span className={styles.label}>Room / sensor</span><details ref={details} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close();}}}>
    <summary>{selected.length === 1 ? sensors[selected[0]].name : `${selected.length} selected sensors`}<img src={chevron} alt="" /></summary>
    <div className={styles.pickerPanel}>
      <label htmlFor="explore-sensor-search">Search room or sensor</label><input id="explore-sensor-search" type="search" value={search} onChange={e => setSearch(e.target.value)} />
      <div className={styles.sensorOptions}>{visible.map(([id, s]) => <label key={id}>
        <input type="checkbox" checked={selected.includes(id)} disabled={!eligible.includes(id)} onChange={e => onChange(e.target.checked ? [...selected, id] : selected.filter(v => v !== id))} />
        <span>{s.name}{!eligible.includes(id) && <small>Not in this period’s source cohort</small>}</span>
      </label>)}</div>
      {!visible.length && <p>No matching sensors.</p>}
      <div className={styles.pickerActions}><Button onClick={() => onChange([])}>Clear selection</Button><Button onClick={close}>Done</Button></div>
      {browse&&eligible.length>0&&<><p className={styles.secondary}>Browse one sensor at a time</p><div className={styles.pickerActions}><Button onClick={()=>step(-1)}>Previous sensor</Button><Button onClick={()=>step(1)}>Next sensor</Button></div></>}
    </div>
  </details></div>;
}
export function Coverage({ title, children, warning = false }) {
  return <aside className={`${styles.coverage} ${warning ? styles.warning : ''}`}><strong>{title}</strong><div>{children}</div></aside>;
}
export function MethodDisclosure({ title = 'Coverage and calculation details', children }) {
  return <details className={styles.methods}><summary>{title}<span aria-hidden="true">+</span></summary><div>{children}</div></details>;
}
export function ChartCard({ title, subtitle, children }) {
  return <article className={styles.card}><h3>{title}</h3>{subtitle && <p className={styles.secondary}>{subtitle}</p>}{children}</article>;
}

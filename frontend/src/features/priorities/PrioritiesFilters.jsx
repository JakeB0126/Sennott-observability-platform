import { SearchInput } from '../../components/ui/SearchInput.jsx';
import { FilterSelect } from '../../components/ui/FilterSelect.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { hasFilters, priorityOptions, issueTypeOptions } from './prioritiesModel.js';
import styles from './Priorities.module.css';

export function PrioritiesFilters({ filters, onChange, onClear, disabled }) {
  const change = key => event => onChange({ ...filters, [key]: event.target.value });
  return (
    <div className={`${styles.filters} ${hasFilters(filters) ? styles.filtered : ''}`} role="search" aria-label="Filter review queue">
      <div className={styles.searchField}>
        <SearchInput id="room-search" label="Search by room or sensor" value={filters.search} onChange={change('search')} disabled={disabled} />
      </div>
      <div className={styles.priorityField}>
        <FilterSelect id="priority-filter" label="Priority" value={filters.priority} onChange={change('priority')} options={priorityOptions} disabled={disabled} />
      </div>
      <div className={styles.typeField}>
        <FilterSelect id="type-filter" label="Issue type" value={filters.type} onChange={change('type')} options={issueTypeOptions} disabled={disabled} />
      </div>
      {hasFilters(filters) && <Button onClick={onClear} disabled={disabled}>Clear filters</Button>}
    </div>
  );
}

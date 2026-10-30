export const priorityOptions = [
  { value: 'review-soon', label: 'Review Soon', tone: 'attention' },
  { value: 'review', label: 'Review', tone: 'review' },
  { value: 'monitor', label: 'Monitor', tone: 'neutral' },
];

export const issueTypeOptions = [
  { value: 'temperature', label: 'Temperature' },
  { value: 'humidity', label: 'Humidity' },
  { value: 'availability', label: 'Data availability' },
  { value: 'evidence', label: 'Evidence' },
];

export const defaultFilters = Object.freeze({ search: '', priority: 'all', type: 'all' });

export function hasFilters(filters) {
  return filters.search !== '' || filters.priority !== 'all' || filters.type !== 'all';
}

export function selectPriorities(records, filters, direction = 'highest-first') {
  const query = filters.search.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
  return records.filter(record => (
    (!query || record.room.toLowerCase().includes(query) || record.sensorId.toLowerCase().includes(query))
    && (filters.priority === 'all' || record.priority === filters.priority)
    && (filters.type === 'all' || record.type === filters.type)
  )).sort((a, b) => (
    (a.priorityOrder - b.priorityOrder) * (direction === 'highest-first' ? 1 : -1)
    || a.queueOrder - b.queueOrder
  ));
}

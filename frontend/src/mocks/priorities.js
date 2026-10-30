/** Fictional Figma fixtures, never live findings or a production API contract.
 * Priority, order, freshness and observed duration are supplied, not detected here.
 * Keep this snapshot's clock fixed so "2 min ago" remains honest in a static demo.
 */
export const snapshot = Object.freeze({
  asOf: '2026-10-22T10:42:00-04:00',
  lastSuccessfulRefreshAt: '2026-10-22T10:40:00-04:00',
  timeZone: 'America/New_York',
});

export const priorities = Object.freeze([
  {
    id: 'example-a-humidity', queueOrder: 1, priority: 'review-soon', priorityOrder: 1,
    type: 'humidity', title: 'Check elevated humidity', nextCheck: 'Compare recent readings',
    room: 'Example room A', sensorId: 'DEMO-01', connectionStatus: 'Online',
    temperatureF: 72.8, relativeHumidity: 64, primaryMetric: 'humidity', readingState: 'fresh',
    observedAt: '2026-10-22T10:40:00-04:00',
    duration: { label: '1 h 20 min', context: '9:20–10:40 AM' },
  },
  {
    id: 'example-b-temperature', queueOrder: 2, priority: 'review-soon', priorityOrder: 1,
    type: 'temperature', title: 'Review warm readings', nextCheck: 'Verify room conditions',
    room: 'Example room B', sensorId: 'DEMO-02', connectionStatus: 'Online',
    temperatureF: 78.2, relativeHumidity: 48, primaryMetric: 'temperature', readingState: 'fresh',
    observedAt: '2026-10-22T10:40:00-04:00',
    duration: { label: '1 h', context: '9:40–10:40 AM' },
  },
  {
    id: 'example-c-temperature', queueOrder: 3, priority: 'review', priorityOrder: 2,
    type: 'temperature', title: 'Review cool readings', nextCheck: 'Verify room conditions',
    room: 'Example room C', sensorId: 'DEMO-03', connectionStatus: 'Online',
    temperatureF: 68.4, relativeHumidity: 46, primaryMetric: 'temperature', readingState: 'fresh',
    observedAt: '2026-10-22T10:40:00-04:00',
    duration: { label: '40 min', context: '10:00–10:40 AM' },
  },
  {
    id: 'example-d-humidity', queueOrder: 4, priority: 'review', priorityOrder: 2,
    type: 'humidity', title: 'Check elevated humidity', nextCheck: 'Compare recent readings',
    room: 'Example room D', sensorId: 'DEMO-04', connectionStatus: 'Online',
    temperatureF: 73.1, relativeHumidity: 62, primaryMetric: 'humidity', readingState: 'fresh',
    observedAt: '2026-10-22T10:40:00-04:00',
    duration: { label: '1 h 10 min', context: '9:30–10:40 AM' },
  },
  {
    id: 'example-e-connection', queueOrder: 5, priority: 'review', priorityOrder: 2,
    type: 'availability', title: 'Check sensor connection', nextCheck: 'Verify connection',
    room: 'Example room E', sensorId: 'DEMO-05', connectionStatus: 'Offline',
    temperatureF: null, relativeHumidity: null, primaryMetric: 'temperature', readingState: 'missing',
    observedAt: null,
    duration: { label: 'Unknown', context: 'History unavailable' },
  },
  {
    id: 'example-f-delivery', queueOrder: 6, priority: 'monitor', priorityOrder: 3,
    type: 'availability', title: 'Check delayed readings', nextCheck: 'Verify data delivery',
    room: 'Example room F', sensorId: 'DEMO-06', connectionStatus: 'Online',
    temperatureF: 75.6, relativeHumidity: 51, primaryMetric: 'temperature', readingState: 'stale',
    observedAt: '2026-10-22T09:50:00-04:00',
    duration: { label: 'Unknown', context: 'Gap since 9:50 AM' },
  },
  {
    id: 'example-g-history', queueOrder: 7, priority: 'monitor', priorityOrder: 3,
    type: 'evidence', title: 'Gather more history', nextCheck: 'Too early to assess',
    room: 'Example room G', sensorId: 'DEMO-07', connectionStatus: 'Online',
    temperatureF: 75.2, relativeHumidity: 50, primaryMetric: 'temperature', readingState: 'fresh',
    observedAt: '2026-10-22T10:40:00-04:00',
    duration: { label: 'Not established', context: '10 min of history' },
  },
].map(record => Object.freeze({ ...record, duration: Object.freeze(record.duration) })));

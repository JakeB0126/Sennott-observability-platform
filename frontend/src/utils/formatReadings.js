export function formatTime(timestamp, timeZone = 'America/New_York') {
  if (!timestamp) return null;
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(timestamp));
}

export function formatMeasurement(value, metric) {
  if (value == null) return '—';
  return metric === 'temperature' ? `${value.toFixed(1)} °F` : `${value}% RH`;
}

export function readingLabels(record) {
  if (record.readingState === 'missing') return { primary: '—', secondary: 'No current reading' };
  const humidityFirst = record.primaryMetric === 'humidity';
  const primary = formatMeasurement(humidityFirst ? record.relativeHumidity : record.temperatureF, record.primaryMetric);
  const secondary = formatMeasurement(humidityFirst ? record.temperatureF : record.relativeHumidity, humidityFirst ? 'temperature' : 'humidity');
  const stale = record.readingState === 'stale';
  return { primary: primary + (stale ? ' (last)' : ''), secondary: secondary + (stale ? ' · not current' : '') };
}

export function freshnessLabels(record, asOf) {
  if (!record.observedAt) return { label: 'Timestamp unavailable', context: 'No reading received' };
  const minutes = Math.max(0, Math.floor((new Date(asOf) - new Date(record.observedAt)) / 60000));
  return {
    label: `${record.readingState === 'stale' ? 'Stale · ' : ''}${minutes} min ago`,
    context: formatTime(record.observedAt),
  };
}

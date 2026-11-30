import { useState } from 'react';
import geometry from './geometry.json';
import styles from './floorMap.module.css';

export function readingState(sensor) {
  if (sensor?.temperature == null) return 'Unavailable';
  return sensor.state === 'stale' ? 'Stale' : 'Recorded';
}

export function displayedSensor(room, id) {
  return room?.sensors.find(s => s.sensor_id === id) ?? room?.sensors[0];
}

export function FloorPlan({ rooms, choices, selected, openRoom, ready }) {
  const [zoom, setZoom] = useState(1);
  const [focusRoom, setFocusRoom] = useState(geometry.rooms[0].id);

  function keyDown(event, shape) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openRoom(shape.id, event.currentTarget);
      return;
    }
    const direction = {ArrowRight:[1,0], ArrowLeft:[-1,0], ArrowDown:[0,1], ArrowUp:[0,-1]}[event.key];
    if (!direction) return;
    event.preventDefault();
    let nearest, distance = Infinity;
    for (const candidate of geometry.rooms) {
      const dx = candidate.label[0] - shape.label[0], dy = candidate.label[1] - shape.label[1];
      const along = dx * direction[0] + dy * direction[1];
      const across = Math.abs(dx * direction[1] - dy * direction[0]);
      const score = along + 3 * across;
      if (along > 0 && along >= across && score < distance) {
        nearest = candidate;
        distance = score;
      }
    }
    if (nearest) document.getElementById('shape-' + nearest.id)?.focus();
  }

  return <section className={styles.mapCard} aria-label="Sixth-floor plan">
    <div className={styles.mapBar}><h2>Floor 6</h2>
      <div className={styles.zoom}><button aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>−</button>
        <output aria-label="Map zoom">{zoom * 100}%</output>
        <button aria-label="Zoom in" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>+</button></div>
    </div>
    <div className={styles.viewport}>
      <svg viewBox="216 41 722 705" style={{'--zoom': zoom}} aria-label="Sennott Square sixth-floor rooms" role="group">
        <polygon points={geometry.outline} className={styles.outline} />
        {geometry.rooms.map(shape => {
          const room = rooms.get(shape.id);
          const multi = room?.sensors.length > 1;
          const sensor = displayedSensor(room, choices[shape.id]);
          const state = readingState(sensor);
          const temp = ready && sensor?.temperature != null;
          // Multi-sensor rooms show a count until a specific series is chosen.
          const subtitle = multi && !choices[shape.id] ? room.sensors.length + ' sensors' :
            temp ? Math.round(sensor.temperature) + '°' + (state === 'Stale' ? '*' : '') : '';
          const showSub = shape.temp && !!subtitle;
          const [x,y] = shape.label;
          const description = !ready ? 'Readings unavailable' : (multi && !choices[shape.id] ? subtitle :
            temp ? sensor.temperature + ' °F, ' + state + ', sensor #' + sensor.sensor_id : 'Temperature unavailable');
          return <g id={'shape-' + shape.id} key={shape.id} role="button" tabIndex={focusRoom === shape.id ? 0 : -1}
            aria-label={'Room ' + shape.id + ', ' + description} aria-pressed={selected === shape.id}
            className={styles.shape} data-state={!ready ? 'Pending' : multi && !choices[shape.id] ? 'Multiple' : state} data-selected={selected === shape.id}
            onFocus={() => setFocusRoom(shape.id)} onKeyDown={e => keyDown(e, shape)}
            onClick={e => openRoom(shape.id, e.currentTarget)}>
            <title>{'Room ' + shape.id + ' · ' + description}</title>
            {shape.points ? <polygon points={shape.points}/> : <rect x={x-17} y={y-8} width="34" height="16" rx="4" />}
            <text x={x} y={y + (showSub ? -2 : 3)} fontSize={shape.font * 1.17}>{shape.id}</text>
            {showSub && <text x={x} y={y+9} className={styles.temp}>{subtitle}</text>}
          </g>;
        })}
      </svg>
    </div>
    <div className={styles.legend}><span><i/>Recorded · range unclassified</span><span><b>*</b> Stale reading</span><span><i className={styles.gray}/>Temperature unavailable</span></div>
    <p className={styles.policy}>Temperature ranges and near-limit rules await approval. Values are shown in °F.</p>
  </section>;
}

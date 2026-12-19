import { STATUS_LABEL } from '@fieldops/business-logic';
import { TASK_STATUSES, type Task } from '@fieldops/shared-types';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { STATUS_COLOR } from './ui';

const BENGALURU: L.LatLngTuple = [12.9716, 77.5946];

interface Props {
  tasks: Task[];
  onSelect: (task: Task) => void;
  /** If given, marker labels also say who each task is assigned to. Must be a stable function. */
  userName?: (id: string | null) => string;
}

/** All tasks on a map. Leaflet owns its DOM, so effects sync it with React's props. */
export function TaskMap({ tasks, onSelect, userName }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const hasFittedRef = useRef(false);
  // Latest callback without re-creating markers on every render.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const map = L.map(containerRef.current!, { scrollWheelZoom: false }).setView(BENGALURU, 11);
    // Wheel zoom only after clicking the map, so scrolling the dashboard past it doesn't get stuck.
    map.on('focus', () => map.scrollWheelZoom.enable());
    map.on('blur', () => map.scrollWheelZoom.disable());
    // OSM's public tiles are for light use only; production apps use a commercial provider or their own tile server.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current!);
    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const markers = markersRef.current;
    if (!map || !markers) return;
    markers.clearLayers();

    for (const task of tasks) {
      // An element, not a string: Leaflet would render a string as HTML.
      const label = document.createElement('div');
      label.className = 'map-label';
      label.textContent = `${task.title} · ${STATUS_LABEL[task.status]}`;
      if (userName) label.textContent += `\nAssignee: ${userName(task.assigneeId)}`;
      L.circleMarker([task.location.latitude, task.location.longitude], {
        radius: 9,
        color: '#ffffff',
        weight: 2,
        fillColor: STATUS_COLOR[task.status],
        fillOpacity: 0.95,
      })
        .bindTooltip(label)
        .on('click', () => onSelectRef.current(task))
        .addTo(markers);
    }

    // Fit to the tasks once, not on every refresh (that would fight the user's panning).
    if (!hasFittedRef.current && tasks.length > 0) {
      const bounds = L.latLngBounds(tasks.map((t) => [t.location.latitude, t.location.longitude] as L.LatLngTuple));
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
      hasFittedRef.current = true;
    }
  }, [tasks, userName]);

  return (
    <>
      <div ref={containerRef} className="task-map" />
      <div className="map-legend small">
        {TASK_STATUSES.map((s) => (
          <span key={s}>
            <i style={{ background: STATUS_COLOR[s] }} />
            {STATUS_LABEL[s]}
          </span>
        ))}
      </div>
    </>
  );
}

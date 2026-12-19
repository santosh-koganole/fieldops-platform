import { STATUS_LABEL } from '@fieldops/business-logic';
import type { Task, TaskStatus } from '@fieldops/shared-types';
import * as L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { DeviceLocation } from '../services/device';

export const STATUS_HEX: Record<TaskStatus, string> = {
  pending: '#f59e0b',
  in_progress: '#3b82f6',
  completed: '#22c55e',
  cancelled: '#9ca3af',
};

const BENGALURU: L.LatLngTuple = [12.9716, 77.5946];
const ME_PANE = 'me';

interface Props {
  tasks: Task[];
  me: DeviceLocation | null;
  selectedId: string | null;
  onSelect: (task: Task) => void;
  /** Increment to fly to the current location. */
  recenterKey: number;
  /** If given, marker labels also say who each task is assigned to. Must be a stable function. */
  assigneeName?: (task: Task) => string;
}

/**
 * Leaflet is imperative (it owns its DOM), React is declarative.
 * Bridge: create the map once in an effect, keep it in a ref, and sync layers when props change.
 * React never renders inside the map container.
 */
export function TaskMap({ tasks, me, selectedId, onSelect, recenterKey, assigneeName }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const taskLayerRef = useRef<L.LayerGroup | null>(null);
  const meLayerRef = useRef<L.LayerGroup | null>(null);
  const hasFittedRef = useRef(false);
  // Latest callback without re-creating markers on every render.
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // 1. Create the map once.
  useEffect(() => {
    const map = L.map(containerRef.current!, { zoomControl: true }).setView(BENGALURU, 11);
    // OSM's public tiles are for light use only; production apps use a commercial provider or their own tile server.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    // Own pane above overlayPane (z 400) so task markers redrawn later never cover "me".
    map.createPane(ME_PANE).style.zIndex = '450';
    taskLayerRef.current = L.layerGroup().addTo(map);
    meLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Ionic animates pages in, so the container's size changes after mount; Leaflet must be told.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(containerRef.current!);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // 2. Sync task markers.
  useEffect(() => {
    const map = mapRef.current;
    const layer = taskLayerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();

    for (const task of tasks) {
      const selected = task.id === selectedId;
      // An element, not a string: Leaflet would render a string as HTML.
      const label = document.createElement('div');
      label.className = 'map-label';
      label.textContent = `${task.title} · ${STATUS_LABEL[task.status]}`;
      if (assigneeName) label.textContent += `\nAssignee: ${assigneeName(task)}`;
      L.circleMarker([task.location.latitude, task.location.longitude], {
        radius: selected ? 12 : 9,
        color: selected ? '#111827' : '#ffffff',
        weight: selected ? 3 : 2,
        fillColor: STATUS_HEX[task.status],
        fillOpacity: 0.95,
      })
        .bindTooltip(label)
        .on('click', () => onSelectRef.current(task))
        .addTo(layer);
    }

    // Fit to the tasks once, not on every refresh (that would fight the user's panning).
    if (!hasFittedRef.current && tasks.length > 0) {
      const bounds = L.latLngBounds(tasks.map((t) => [t.location.latitude, t.location.longitude] as L.LatLngTuple));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      hasFittedRef.current = true;
    }
  }, [tasks, selectedId, assigneeName]);

  // 3. Sync "my location".
  useEffect(() => {
    const layer = meLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!me) return;
    const position: L.LatLngTuple = [me.latitude, me.longitude];
    L.circle(position, { pane: ME_PANE, radius: me.accuracy, color: '#2563eb', weight: 1, fillOpacity: 0.1, interactive: false }).addTo(layer);
    L.circleMarker(position, { pane: ME_PANE, radius: 7, color: '#ffffff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
      .bindTooltip('You are here')
      .addTo(layer);
  }, [me]);

  // 4. Pan to me when the parent asks (it bumps recenterKey), without exposing the Leaflet instance.
  useEffect(() => {
    if (recenterKey > 0 && me) mapRef.current?.flyTo([me.latitude, me.longitude], 15);
    // Deliberately only depends on the request, not on every GPS update.
  }, [recenterKey]);

  return <div ref={containerRef} className="task-map" />;
}

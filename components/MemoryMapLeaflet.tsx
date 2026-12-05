'use client';

import React, { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';
import type { BookPlaceMarker } from '@/lib/freeEditorialTools';

interface MemoryMapLeafletProps {
  markers: BookPlaceMarker[];
  selectedIndex: number;
  onSelectMarker: (index: number) => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default function MemoryMapLeaflet({
  markers,
  selectedIndex,
  onSelectMarker,
}: MemoryMapLeafletProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<import('leaflet').Map | null>(null);
  const markerRefs = useRef<import('leaflet').Marker[]>([]);
  const onSelectRef = useRef(onSelectMarker);

  useEffect(() => {
    onSelectRef.current = onSelectMarker;
  }, [onSelectMarker]);

  useEffect(() => {
    let cancelled = false;

    const setupMap = async () => {
      if (!containerRef.current || markers.length === 0) return;
      const L = (await import('leaflet')).default;
      if (cancelled || !containerRef.current) return;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markerRefs.current = [];

      const first = markers[selectedIndex] ?? markers[0];
      const map = L.map(containerRef.current, {
        center: [first.lat, first.lon],
        zoom: markers.length === 1 ? 12 : 6,
        scrollWheelZoom: false,
      });

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 18,
      }).addTo(map);

      const bounds = L.latLngBounds([]);

      markers.forEach((m, idx) => {
        const isActive = idx === selectedIndex;
        const icon = L.divIcon({
          className: 'custom-book-map-pin',
          html: `<div style="display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:9999px;background:${
            isActive ? '#CC785C' : '#181715'
          };color:#FAF9F5;font-size:12px;font-weight:700;border:2px solid #FAF9F5;box-shadow:0 3px 10px rgba(0,0,0,0.28);">${
            idx + 1
          }</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
          popupAnchor: [0, -14],
        });

        const leafletMarker = L.marker([m.lat, m.lon], { icon }).addTo(map);
        leafletMarker.bindPopup(
          `<div style="font-family:system-ui,sans-serif;max-width:220px;">
            <strong style="font-size:14px;color:#141413;">${escapeHtml(m.label)}</strong>
            <p style="margin:4px 0 0;font-size:12px;color:#6C6A64;line-height:1.4;">${escapeHtml(
              m.displayName
            )}</p>
          </div>`
        );
        leafletMarker.on('click', () => {
          onSelectRef.current(idx);
        });
        markerRefs.current.push(leafletMarker);
        bounds.extend([m.lat, m.lon]);
      });

      if (markers.length > 1 && bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
      } else {
        map.setView([first.lat, first.lon], 12);
      }

      if (markerRefs.current[selectedIndex]) {
        markerRefs.current[selectedIndex].openPopup();
      }

      mapInstanceRef.current = map;
    };

    void setupMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      markerRefs.current = [];
    };
  }, [markers, selectedIndex]);

  return (
    <div
      ref={containerRef}
      aria-label="Mappa interattiva dei luoghi del libro"
      className="relative z-0 h-[270px] w-full overflow-hidden rounded-xl border border-[#E6DFD8] bg-[#F5F0E8]"
    />
  );
}

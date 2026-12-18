'use client';

import { useEffect, useRef, useState } from 'react';
import type { Icon, Map as LeafletMap, Marker as LeafletMarker } from 'leaflet';

export type GeoPoint = {
  type: 'Point';
  coordinates: [number, number];
};

type AddressMapPickerProps = {
  cityKey: string;
  centerLatitude?: number;
  centerLongitude?: number;
  fallbackLatitude?: number;
  fallbackLongitude?: number;
  zoom: number;
  zoomAnimation?: boolean;
  location?: GeoPoint;
  disabled?: boolean;
  onChange: (location: GeoPoint) => void;
};

const IRAN_CENTER: [number, number] = [32.4279, 53.6880];

export default function AddressMapPicker({
  cityKey,
  centerLatitude,
  centerLongitude,
  fallbackLatitude,
  fallbackLongitude,
  zoom,
  zoomAnimation = true,
  location,
  disabled = false,
  onChange,
}: AddressMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<LeafletMarker | null>(null);
  const markerIconRef = useRef<Icon | null>(null);
  const onChangeRef = useRef(onChange);
  const disabledRef = useRef(disabled);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { disabledRef.current = disabled; }, [disabled]);

  useEffect(() => {
    let cancelled = false;
    async function initializeMap() {
      const L = await import('leaflet');
      if (cancelled || !containerRef.current || mapRef.current) return;
      markerIconRef.current = L.icon({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41],
      });
      const map = L.map(containerRef.current, {
        center: IRAN_CENTER,
        zoom: 5,
        zoomAnimation,
        zoomControl: true,
        scrollWheelZoom: true,
      });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      map.on('click', event => {
        if (disabledRef.current) return;
        onChangeRef.current({ type: 'Point', coordinates: [event.latlng.lng, event.latlng.lat] });
      });
      mapRef.current = map;
      setMapReady(true);
      requestAnimationFrame(() => map.invalidateSize());
    }
    void initializeMap();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
      markerIconRef.current = null;
    };
  }, [zoomAnimation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    const cityCenterAvailable = Number.isFinite(centerLatitude) && Number.isFinite(centerLongitude);
    const provinceCenterAvailable = Number.isFinite(fallbackLatitude) && Number.isFinite(fallbackLongitude);
    const target: [number, number] = cityCenterAvailable
      ? [centerLatitude as number, centerLongitude as number]
      : provinceCenterAvailable
        ? [fallbackLatitude as number, fallbackLongitude as number]
        : IRAN_CENTER;
    map.setView(target, cityCenterAvailable ? zoom : provinceCenterAvailable ? Math.min(zoom, 9) : 5, { animate: true });
    requestAnimationFrame(() => map.invalidateSize());
  }, [mapReady, cityKey, centerLatitude, centerLongitude, fallbackLatitude, fallbackLongitude, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    if (!location || location.type !== 'Point' || location.coordinates.length !== 2) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const [longitude, latitude] = location.coordinates;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    map.setView([latitude, longitude], Math.max(map.getZoom(), 15), { animate: true });
    if (!markerRef.current) {
      void import('leaflet').then(L => {
        if (!mapRef.current || markerRef.current || !markerIconRef.current) return;
        const marker = L.marker([latitude, longitude], {
          icon: markerIconRef.current,
          draggable: !disabledRef.current,
          autoPan: true,
        }).addTo(mapRef.current);
        marker.on('dragend', () => {
          if (disabledRef.current || !markerRef.current) return;
          const point = markerRef.current.getLatLng();
          onChangeRef.current({ type: 'Point', coordinates: [point.lng, point.lat] });
        });
        markerRef.current = marker;
      });
    } else {
      markerRef.current.setLatLng([latitude, longitude]);
      if (disabled) markerRef.current.dragging?.disable();
      else markerRef.current.dragging?.enable();
    }
  }, [mapReady, location, disabled]);

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    if (disabled) {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
      map.doubleClickZoom.disable();
      map.touchZoom.disable();
      map.boxZoom.disable();
      map.keyboard.disable();
      markerRef.current?.dragging?.disable();
    } else {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      map.touchZoom.enable();
      map.boxZoom.enable();
      map.keyboard.enable();
      markerRef.current?.dragging?.enable();
    }
  }, [mapReady, disabled]);

  const selected = location?.type === 'Point' && location.coordinates.length === 2;
  const coordinateText = selected ? location.coordinates.map(value => value.toFixed(6)).join(' , ') : '';

  return (
    <div className="qualification-map-picker" dir="rtl">
      <div className="qualification-map-canvas" ref={containerRef}/>
      <div className="qualification-map-footer">
        {selected ? (
          <span className="qualification-map-selected">موقعیت انتخاب‌شده: <b dir="ltr">{coordinateText}</b></span>
        ) : (
          <span className="qualification-map-required">برای ثبت نشانی، نقطه دقیق را روی نقشه انتخاب کنید.</span>
        )}
        {!disabled && <small>برای انتخاب روی نقشه کلیک کنید یا نشانگر را جابه‌جا کنید.</small>}
      </div>
    </div>
  );
}

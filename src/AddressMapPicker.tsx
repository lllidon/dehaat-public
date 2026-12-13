import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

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
  location?: GeoPoint;
  disabled?: boolean;
  onChange: (location: GeoPoint) => void;
  language: 'fa' | 'en';
};

const IRAN_CENTER: L.LatLngExpression = [32.4279, 53.6880];
const markerIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

export default function AddressMapPicker({
  cityKey,
  centerLatitude,
  centerLongitude,
  fallbackLatitude,
  fallbackLongitude,
  zoom,
  location,
  disabled = false,
  onChange,
  language,
}: AddressMapPickerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  const disabledRef = useRef(disabled);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => { disabledRef.current = disabled; }, [disabled]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: IRAN_CENTER,
      zoom: 5,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    map.on('click', event => {
      if (disabledRef.current) return;
      onChangeRef.current({
        type: 'Point',
        coordinates: [event.latlng.lng, event.latlng.lat],
      });
    });
    mapRef.current = map;
    requestAnimationFrame(() => map.invalidateSize());
    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const cityCenterAvailable = Number.isFinite(centerLatitude) && Number.isFinite(centerLongitude);
    const provinceCenterAvailable = Number.isFinite(fallbackLatitude) && Number.isFinite(fallbackLongitude);
    const target: L.LatLngExpression = cityCenterAvailable
      ? [centerLatitude as number, centerLongitude as number]
      : provinceCenterAvailable
        ? [fallbackLatitude as number, fallbackLongitude as number]
        : IRAN_CENTER;
    map.setView(target, cityCenterAvailable ? zoom : provinceCenterAvailable ? Math.min(zoom, 9) : 5, { animate: true });
    requestAnimationFrame(() => map.invalidateSize());
  }, [cityKey, centerLatitude, centerLongitude, fallbackLatitude, fallbackLongitude, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!location || location.type !== 'Point' || location.coordinates.length !== 2) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }
    const [longitude, latitude] = location.coordinates;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    map.setView([latitude, longitude], Math.max(map.getZoom(), 15), { animate: true });
    if (!markerRef.current) {
      markerRef.current = L.marker([latitude, longitude], {
        icon: markerIcon,
        draggable: !disabled,
        autoPan: true,
      }).addTo(map);
      markerRef.current.on('dragend', () => {
        if (disabledRef.current || !markerRef.current) return;
        const point = markerRef.current.getLatLng();
        onChangeRef.current({ type: 'Point', coordinates: [point.lng, point.lat] });
      });
    } else {
      markerRef.current.setLatLng([latitude, longitude]);
      if (disabled) markerRef.current.dragging?.disable();
      else markerRef.current.dragging?.enable();
    }
  }, [location, disabled]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (disabled) {
      map.dragging.disable();
      map.scrollWheelZoom.disable();
      map.doubleClickZoom.disable();
      map.touchZoom.disable();
      map.boxZoom.disable();
      map.keyboard.disable();
    } else {
      map.dragging.enable();
      map.scrollWheelZoom.enable();
      map.doubleClickZoom.enable();
      map.touchZoom.enable();
      map.boxZoom.enable();
      map.keyboard.enable();
    }
  }, [disabled]);

  const selected = location?.type === 'Point' && location.coordinates.length === 2;
  const coordinateText = selected
    ? location.coordinates.map(value => value.toFixed(6)).join(' , ')
    : '';

  return (
    <div className="customer-map-picker" dir={language === 'fa' ? 'rtl' : 'ltr'}>
      <div className="customer-map-canvas" ref={containerRef} />
      <div className="customer-map-footer">
        {selected ? (
          <span className="customer-map-selected">{language === 'fa' ? 'موقعیت انتخاب‌شده' : 'Selected location'}: <b dir="ltr">{coordinateText}</b></span>
        ) : (
          <span className="customer-map-required">{language === 'fa' ? 'برای ثبت نشانی، نقطه دقیق را روی نقشه انتخاب کنید.' : 'Select the exact point on the map to save this address.'}</span>
        )}
        {!disabled && <small>{language === 'fa' ? 'برای انتخاب کلیک کنید یا نشانگر را جابه‌جا کنید.' : 'Click the map or drag the marker to choose a point.'}</small>}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, MapPin, RefreshCw, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import { BANGLADESH_CENTER, resolveEntityCoordinates } from "../../../shared/bangladeshCoordinates.js";

const pickerPinIcon = L.divIcon({
  className: "localsphere-picker-pin",
  html: `<div style="position:relative;width:40px;height:50px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 6px 10px rgba(15,23,42,0.34));">
    <svg width="38" height="48" viewBox="0 0 38 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="19" cy="44" rx="8" ry="3" fill="rgba(15,23,42,0.22)"/>
      <path d="M19 2C9.611 2 2 9.611 2 19c0 10.67 13.792 23.43 16.082 25.492a1.38 1.38 0 0 0 1.836 0C22.208 42.43 36 29.67 36 19 36 9.611 28.389 2 19 2Z" fill="#163127" stroke="#d2f36b" stroke-width="2.5"/>
      <circle cx="19" cy="18.5" r="7.5" fill="#d2f36b"/>
      <circle cx="19" cy="18.5" r="3.2" fill="#163127"/>
    </svg>
  </div>`,
  iconSize: [40, 50],
  iconAnchor: [20, 45],
});

function MapClickAndCenter({ center, zoomTarget, onPick }) {
  const map = useMap();

  useEffect(() => {
    map.setView(center, zoomTarget || map.getZoom(), { animate: true });
  }, [map, center, zoomTarget]);

  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng);
    },
  });

  return null;
}

export default function LocationPickerMap({
  value = {},
  pinMode = "auto",
  geocoding = false,
  onSelectCoordinates,
  onSyncToTyped,
}) {
  const [detecting, setDetecting] = useState(false);

  const savedCoords = useMemo(() => {
    const coords = value.location?.coordinates;
    if (Array.isArray(coords) && coords.length === 2 && (coords[0] || coords[1])) {
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
    }
    return null;
  }, [value.location]);

  const fallbackCenter = useMemo(() => {
    const resolved = resolveEntityCoordinates(
      { district: value.district, subDistrict: value.subDistrict, area: value.area },
      { withJitter: false }
    );
    return resolved ? [resolved.lat, resolved.lng] : BANGLADESH_CENTER;
  }, [value.district, value.subDistrict, value.area]);

  const markerPosition = savedCoords ? [savedCoords.lat, savedCoords.lng] : fallbackCenter;
  const zoomTarget = savedCoords ? (value.address || value.area ? 15 : 13) : value.subDistrict ? 13 : value.district ? 11 : 7;

  function emitCoordinates(lat, lng) {
    onSelectCoordinates?.({
      type: "Point",
      coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
    });
  }

  function handleDetectGps() {
    if (!navigator.geolocation) {
      toast.error("GPS geolocation is not supported in this browser");
      return;
    }
    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        emitCoordinates(coords.latitude, coords.longitude);
        setDetecting(false);
        toast.success("Pinned your exact GPS coordinates");
      },
      () => {
        setDetecting(false);
        toast.error("Unable to access GPS. Click directly on the map instead.");
      },
      { timeout: 8000, maximumAge: 30_000 }
    );
  }

  function handleClearPin() {
    onSelectCoordinates?.({ type: "Point", coordinates: [0, 0] });
  }

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-cream/60 px-2.5 py-2 sm:px-3.5 sm:py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] sm:gap-2 sm:text-xs">
          <MapPin size={14} className="shrink-0 text-emerald-700" />
          <span className="font-bold text-forest leading-snug">
            {geocoding
              ? "Locating typed address on map..."
              : pinMode === "manual"
                ? "Custom pinned location (click or drag to adjust)"
                : "Auto-pinned to your written location"}
          </span>
          {savedCoords && (
            <span className="max-w-full truncate rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              {savedCoords.lat.toFixed(4)}° N, {savedCoords.lng.toFixed(4)}° E
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pinMode === "manual" && onSyncToTyped && (
            <button
              type="button"
              onClick={onSyncToTyped}
              className="btn btn-xs rounded-full border border-forest/20 bg-white text-forest hover:bg-forest hover:text-white"
              title="Move pin back to match written address"
            >
              <RefreshCw size={11} />
              <span>Pin to Address</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDetectGps}
            disabled={detecting}
            className="btn btn-xs rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
          >
            <Crosshair size={12} />
            <span>{detecting ? "Detecting..." : "Use My GPS"}</span>
          </button>
          {savedCoords && pinMode === "manual" && (
            <button
              type="button"
              onClick={handleClearPin}
              className="btn btn-xs btn-ghost rounded-full text-slate-500 hover:text-rose-600"
              title="Clear custom GPS pin"
            >
              <RotateCcw size={11} /> Clear
            </button>
          )}
        </div>
      </div>

      <div className="relative z-0">
        <MapContainer center={markerPosition} zoom={zoomTarget} attributionControl={false} className="h-52 w-full sm:h-60">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapClickAndCenter center={markerPosition} zoomTarget={zoomTarget} onPick={emitCoordinates} />
          <Marker
            position={markerPosition}
            icon={pickerPinIcon}
            draggable
            eventHandlers={{
              dragend(e) {
                const pos = e.target.getLatLng();
                emitCoordinates(pos.lat, pos.lng);
              },
            }}
          />
        </MapContainer>
      </div>
    </div>
  );
}

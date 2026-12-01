import { useEffect, useMemo, useState } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, MapPin, RefreshCw, RotateCcw } from "lucide-react";
import toast from "react-hot-toast";
import { BANGLADESH_CENTER, resolveEntityCoordinates } from "../../../shared/bangladeshCoordinates.js";

const pickerPinIcon = L.divIcon({
  className: "localsphere-picker-pin",
  html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9999px;background:#1b3d30;border:3px solid #d2f36b;box-shadow:0 6px 14px rgba(0,0,0,0.35);font-size:15px;">📍</div>`,
  iconSize: [32, 32],
  iconAnchor: [16, 16],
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
    <div className="overflow-hidden rounded-2xl border border-forest/15 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-cream/60 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <MapPin size={14} className="text-emerald-700" />
          <span className="font-bold text-forest">
            {geocoding
              ? "Locating typed address on map..."
              : pinMode === "manual"
                ? "Custom pinned location (click or drag to adjust)"
                : "Auto-pinned to your written location"}
          </span>
          {savedCoords && (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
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
        <MapContainer center={markerPosition} zoom={zoomTarget} attributionControl={false} className="h-60 w-full">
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

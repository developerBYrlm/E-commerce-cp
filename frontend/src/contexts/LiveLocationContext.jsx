import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { useAuth } from "./AuthContext";

const LiveLocationContext = createContext(null);

function formatGeolocationError(err) {
  if (!err) return "Unable to detect your device location.";
  if (err.code === 1) {
    return "Location permission was denied. Please enable Location access for this site in your browser settings and turn ON Device Location.";
  }
  if (err.code === 2) {
    return "Device location (GPS) appears to be turned off or unavailable. Please turn on Device Location / Location Services and try again.";
  }
  if (err.code === 3) {
    return "Location request timed out. Make sure Device Location is turned ON and retry.";
  }
  return err.message || "Unable to read your device GPS location.";
}

export function LiveLocationProvider({ children }) {
  const { user } = useAuth();
  const isCustomer = user?.role === "customer";
  const [liveCoords, setLiveCoords] = useState(null);
  const [permissionState, setPermissionState] = useState(() =>
    typeof navigator !== "undefined" && "geolocation" in navigator ? "unknown" : "unsupported"
  );
  const [isWatching, setIsWatching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const watchIdRef = useRef(null);

  const stopLiveLocation = useCallback((clearCoords = false) => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsWatching(false);
    setLoading(false);
    if (clearCoords) {
      setLiveCoords(null);
      setError("");
    }
  }, []);

  // Only keep live tracking active for authenticated customer accounts
  useEffect(() => {
    if (!isCustomer) {
      stopLiveLocation(true);
      return undefined;
    }

    let permStatus = null;
    let active = true;

    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((status) => {
          if (!active) return;
          permStatus = status;
          setPermissionState(status.state);
          status.onchange = () => {
            if (!active) return;
            setPermissionState(status.state);
            if (status.state === "denied") {
              stopLiveLocation(false);
              setError("Location permission denied in browser settings.");
            }
          };
        })
        .catch(() => {});
    }

    return () => {
      active = false;
      if (permStatus) permStatus.onchange = null;
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isCustomer, stopLiveLocation]);

  const enableLiveLocation = useCallback(
    ({ watch = true, silent = false } = {}) => {
      if (!isCustomer) return;
      if (!navigator.geolocation) {
        const msg = "Your browser does not support Device GPS Location.";
        setPermissionState("unsupported");
        setError(msg);
        if (!silent) toast.error(msg);
        return;
      }

      setLoading(true);
      setError("");

      const handleSuccess = ({ coords }) => {
        setLiveCoords({
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
          accuracy: coords.accuracy || 0,
          updatedAt: Date.now(),
        });
        setPermissionState("granted");
        setError("");
        setLoading(false);
      };

      const handleError = (err) => {
        const msg = formatGeolocationError(err);
        if (err?.code === 1) setPermissionState("denied");
        setError(msg);
        setLoading(false);
        if (!silent) toast.error(msg);
      };

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handleSuccess(pos);
          if (!silent) toast.success("Live location enabled!");

          if (watch) {
            if (watchIdRef.current !== null) {
              navigator.geolocation.clearWatch(watchIdRef.current);
            }
            watchIdRef.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
              enableHighAccuracy: true,
              timeout: 15_000,
              maximumAge: 10_000,
            });
            setIsWatching(true);
          }
        },
        handleError,
        { enableHighAccuracy: true, timeout: 12_000, maximumAge: 10_000 }
      );
    },
    [isCustomer]
  );

  return (
    <LiveLocationContext.Provider
      value={{
        isCustomer,
        liveCoords,
        permissionState,
        isWatching,
        loading,
        error,
        enableLiveLocation,
        stopLiveLocation,
      }}
    >
      {children}
    </LiveLocationContext.Provider>
  );
}

export function useLiveLocation() {
  const ctx = useContext(LiveLocationContext);
  if (!ctx) throw new Error("useLiveLocation must be used inside LiveLocationProvider");
  return ctx;
}

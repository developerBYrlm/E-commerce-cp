import geography from "bangladesh-districts-upazilas";
import {
  isValidDistrictName,
  isValidSubDistrictName,
  getAllDistricts,
  getSubDistrictsByDistrict,
  getSuggestedAreas,
  getAllDivisions,
  getDistrictsByDivision,
} from "../../shared/bangladeshAdministrativeData.js";

export function isValidBangladeshLocation({ district, subDistrict, area } = {}) {
  if (typeof district !== "string" || typeof subDistrict !== "string") return false;
  const distTrimmed = district.trim();
  const subTrimmed = subDistrict.trim();

  // Check comprehensive administrative dataset (64 districts, 495 upazilas + metropolitan and additional thanas)
  const isValidInAdminData =
    isValidDistrictName(distTrimmed) && isValidSubDistrictName(distTrimmed, subTrimmed);

  // Fallback to geography package for any alternate spellings
  let isValidInGeography = false;
  if (!isValidInAdminData && geography.isValidDistrict(distTrimmed) && geography.isValidUpazila(subTrimmed)) {
    const upazila = geography.getUpazilaByName(subTrimmed);
    if (upazila?.district?.toLowerCase() === distTrimmed.toLowerCase()) {
      isValidInGeography = true;
    }
  }

  if (!isValidInAdminData && !isValidInGeography) return false;

  return typeof area === "string" && area.trim().length > 0 && area.trim().length <= 100;
}

export function getLocationFields(body) {
  return ["district", "subDistrict", "area", "address", "extendedAddress"]
    .filter((key) => body[key] !== undefined)
    .map((key) => [key, body[key]]);
}

export function normalizeGeoPoint(locationInput) {
  if (!locationInput || typeof locationInput !== "object") return null;
  let lng;
  let lat;
  if (Array.isArray(locationInput.coordinates) && locationInput.coordinates.length === 2) {
    lng = Number(locationInput.coordinates[0]);
    lat = Number(locationInput.coordinates[1]);
  } else if (locationInput.lng !== undefined && locationInput.lat !== undefined) {
    lng = Number(locationInput.lng);
    lat = Number(locationInput.lat);
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return null;
  }
  return {
    type: "Point",
    coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
  };
}

export {
  getAllDistricts,
  getSubDistrictsByDistrict,
  getSuggestedAreas,
  getAllDivisions,
  getDistrictsByDivision,
  isValidDistrictName,
  isValidSubDistrictName,
};

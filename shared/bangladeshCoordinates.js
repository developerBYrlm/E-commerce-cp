/**
 * Bangladesh District, Upazila, Thana & Popular Area Geo-Coordinates
 * Coordinates stored as [latitude, longitude] for Leaflet map rendering,
 * plus helpers to resolve exact GeoJSON [lng, lat] or fallback locality coordinates.
 */

export const BANGLADESH_CENTER = [23.8103, 90.4125];

export const DISTRICT_COORDINATES = {
  // Dhaka Division (13)
  Dhaka: [23.8103, 90.4125],
  Gazipur: [23.9999, 90.4203],
  Narayanganj: [23.6238, 90.5],
  Narsingdi: [23.9322, 90.7154],
  Manikganj: [23.8617, 90.0003],
  Munshiganj: [23.5422, 90.5305],
  Tangail: [24.2513, 89.9167],
  Kishoreganj: [24.4331, 90.7866],
  Faridpur: [23.6071, 89.8429],
  Gopalganj: [23.0051, 89.8266],
  Madaripur: [23.1641, 90.1897],
  Rajbari: [23.7574, 89.6445],
  Shariatpur: [23.2423, 90.4348],

  // Chattogram Division (11)
  Chattogram: [22.3569, 91.7832],
  "Cox's Bazar": [21.4272, 92.0058],
  Rangamati: [22.7324, 92.2985],
  Bandarban: [22.1953, 92.2184],
  Khagrachhari: [23.1193, 91.9847],
  Cumilla: [23.4607, 91.1809],
  Chandpur: [23.2333, 90.6713],
  Brahmanbaria: [23.9571, 91.1119],
  Noakhali: [22.8696, 91.0994],
  Lakshmipur: [22.9447, 90.8282],
  Feni: [23.0159, 91.3976],

  // Rajshahi Division (8)
  Rajshahi: [24.3745, 88.6042],
  Bogura: [24.8481, 89.373],
  Pabna: [24.0063, 89.2493],
  Sirajganj: [24.4534, 89.7007],
  Natore: [24.4206, 89.0003],
  Naogaon: [24.7936, 88.9318],
  Chapainawabganj: [24.5965, 88.2775],
  Joypurhat: [25.0968, 89.0227],

  // Khulna Division (10)
  Khulna: [22.8456, 89.5403],
  Jashore: [23.1634, 89.2182],
  Satkhira: [22.7185, 89.0705],
  Bagerhat: [22.6516, 89.7859],
  Kushtia: [23.9013, 89.1205],
  Jhenaidah: [23.5448, 89.1539],
  Chuadanga: [23.6402, 88.8418],
  Magura: [23.4873, 89.4199],
  Narail: [23.1725, 89.5127],
  Meherpur: [23.7622, 88.6318],

  // Barishal Division (6)
  Barishal: [22.701, 90.3535],
  Patuakhali: [22.3596, 90.3299],
  Bhola: [22.6859, 90.6482],
  Pirojpur: [22.5841, 89.972],
  Barguna: [22.0953, 90.1121],
  Jhalokati: [22.6406, 90.1987],

  // Sylhet Division (4)
  Sylhet: [24.8949, 91.8687],
  Sunamganj: [25.0658, 91.395],
  Moulvibazar: [24.4829, 91.7774],
  Habiganj: [24.3749, 91.4155],

  // Rangpur Division (8)
  Rangpur: [25.7439, 89.2752],
  Dinajpur: [25.6217, 88.6354],
  Kurigram: [25.8054, 89.6362],
  Gaibandha: [25.3288, 89.5281],
  Nilphamari: [25.9318, 88.856],
  Lalmonirhat: [25.9923, 89.2847],
  Panchagarh: [26.3411, 88.5542],
  Thakurgaon: [26.0337, 88.4617],

  // Mymensingh Division (4)
  Mymensingh: [24.7471, 90.4203],
  Jamalpur: [24.9375, 89.9378],
  Netrokona: [24.8709, 90.7279],
  Sherpur: [25.0205, 90.0153],
};

// Detailed Sub-Districts, Thanas & Popular Neighborhood Coordinates
export const LOCALITY_COORDINATES = {
  // Dhaka City & District Upazilas / Thanas
  mirpur: [23.8042, 90.3667],
  "mirpur 10": [23.8069, 90.3687],
  "mirpur 1": [23.7956, 90.3537],
  "mirpur 2": [23.8053, 90.3563],
  "mirpur 11": [23.8191, 90.3654],
  "mirpur 12": [23.8283, 90.3641],
  pallabi: [23.8261, 90.3665],
  kafrul: [23.7975, 90.3811],
  kazipara: [23.7977, 90.3733],
  "কাজীপাড়া": [23.7977, 90.3733],
  shewrapara: [23.7916, 90.3746],
  agargaon: [23.7782, 90.38],
  banani: [23.7937, 90.4066],
  "banani dohs": [23.7985, 90.3982],
  gulshan: [23.7925, 90.4078],
  "gulshan 1": [23.7808, 90.4167],
  "gulshan 2": [23.795, 90.4143],
  baridhara: [23.8037, 90.4239],
  bashundhara: [23.8191, 90.4526],
  "bashundhora shoping complex": [23.7509, 90.391],
  "bashundhara r/a": [23.8191, 90.4526],
  badda: [23.7806, 90.4266],
  "middle badda": [23.7788, 90.4264],
  "north badda": [23.7867, 90.4258],
  "south badda": [23.7712, 90.4272],
  bhatara: [23.7979, 90.4292],
  jamuna: [23.8135, 90.4241],
  uttara: [23.8759, 90.3795],
  "uttara east": [23.8726, 90.4004],
  "uttara west": [23.8738, 90.388],
  "uttara sector 4": [23.8648, 90.4017],
  "uttara sector 7": [23.8712, 90.3941],
  uttarkhan: [23.8744, 90.4337],
  dakshinkhan: [23.8548, 90.4263],
  ashkona: [23.8511, 90.4126],
  airport: [23.8434, 90.4029],
  khilkhet: [23.8295, 90.42],
  kuril: [23.8203, 90.4209],
  cantonment: [23.8142, 90.3958],
  "ecb chattar": [23.8208, 90.3895],
  dhanmondi: [23.7461, 90.3742],
  "dhanmondi 27": [23.7517, 90.3714],
  kalabagan: [23.7478, 90.3802],
  "new market": [23.733, 90.3837],
  shahbagh: [23.7389, 90.3956],
  ramna: [23.7405, 90.4025],
  farmgate: [23.7561, 90.3872],
  "karwan bazar": [23.7516, 90.3935],
  "kawran bazar": [23.7516, 90.3935],
  tejgaon: [23.7634, 90.3929],
  mohammadpur: [23.7654, 90.3584],
  adabor: [23.7707, 90.3563],
  lalmatia: [23.7573, 90.3694],
  hazaribagh: [23.7364, 90.3638],
  motijheel: [23.733, 90.4172],
  paltan: [23.7359, 90.4106],
  khilgaon: [23.7525, 90.4264],
  rampura: [23.7615, 90.4207],
  banasree: [23.7619, 90.435],
  malibagh: [23.7484, 90.412],
  jatrabari: [23.7104, 90.4349],
  wari: [23.718, 90.4167],
  lalbagh: [23.7189, 90.3881],
  chawkbazar: [23.7155, 90.3951],
  kotwali: [23.7082, 90.4098],
  sutrapur: [23.7024, 90.4148],
  demra: [23.7279, 90.4936],
  dhamrai: [23.9143, 90.2121],
  dohar: [23.5979, 90.1304],
  keraniganj: [23.6948, 90.3347],
  nawabganj: [23.6716, 90.1743],
  savar: [23.8583, 90.2667],
  ashulia: [23.8965, 90.3204],

  // Other Major Cities / Areas
  "tongi west": [23.8979, 90.3987],
  "tongi east": [23.8962, 90.4109],
  "charag ali": [23.903, 90.3992],
  halishahar: [22.327, 91.7785],
  "char fasson": [22.1869, 90.7614],
  ajmiriganj: [24.5529, 91.2471],
  "shayestaganj junction": [24.2736, 91.454],
  alikadam: [21.6552, 92.3095],
  meghla: [22.1868, 92.1924],
  adamdighi: [24.8289, 89.0359],
  panchlaish: [22.3627, 91.8323],
  patenga: [22.2449, 91.7897],
  agrabad: [22.3264, 91.8117],
  "zindabazar": [24.896, 91.8698],
  amberkhana: [24.9048, 91.8685],
  boalia: [24.3712, 88.5979],
  motihar: [24.3652, 88.6345],
  sonadanga: [22.8256, 89.5413],
  khalishpur: [22.8606, 89.5382],
};

const LOWERCASE_DISTRICTS = Object.fromEntries(
  Object.entries(DISTRICT_COORDINATES).map(([name, coords]) => [name.toLowerCase(), { name, coords }])
);

function hashSeed(input) {
  const str = String(input || "localsphere");
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Resolve display [lat, lng] coordinates for any entity:
 * Shop, Product (via shop), Service (via shop), FeedPost (via shop), or User.
 *
 * Returns null only if neither exact GPS coordinates nor any district/area matches.
 */
export function resolveEntityCoordinates(entity, options = {}) {
  if (!entity || typeof entity !== "object") return null;

  const { withJitter = false } = options;
  const shop = entity.shop && typeof entity.shop === "object" ? entity.shop : entity;

  // 1. Check exact GeoJSON coordinates ([lng, lat]) on entity or parent shop
  const rawCoords =
    (Array.isArray(entity.location?.coordinates) &&
      entity.location.coordinates.length === 2 &&
      (entity.location.coordinates[0] || entity.location.coordinates[1]) &&
      entity.location.coordinates) ||
    (Array.isArray(shop.location?.coordinates) &&
      shop.location.coordinates.length === 2 &&
      (shop.location.coordinates[0] || shop.location.coordinates[1]) &&
      shop.location.coordinates);

  if (rawCoords) {
    const lng = Number(rawCoords[0]);
    const lat = Number(rawCoords[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
      return {
        lat,
        lng,
        isExact: true,
        label: [shop.area || entity.area, shop.subDistrict || entity.subDistrict, shop.district || entity.district]
          .filter(Boolean)
          .join(", ") || "Pinned GPS location",
      };
    }
  }

  // 2. Match locality text (area -> subDistrict -> district)
  const area = String(shop.area || entity.area || "").trim();
  const subDistrict = String(shop.subDistrict || entity.subDistrict || shop.address?.region || "").trim();
  const district = String(shop.district || entity.district || shop.address?.city || "").trim();

  let base = null;
  let matchedBy = "";

  const candidates = [area.toLowerCase(), subDistrict.toLowerCase()];
  for (const cand of candidates) {
    if (!cand) continue;
    if (LOCALITY_COORDINATES[cand]) {
      base = LOCALITY_COORDINATES[cand];
      matchedBy = cand;
      break;
    }
    // Partial match against known locality keys
    for (const [key, coords] of Object.entries(LOCALITY_COORDINATES)) {
      if (cand.includes(key) || key.includes(cand)) {
        base = coords;
        matchedBy = key;
        break;
      }
    }
    if (base) break;
  }

  if (!base && district) {
    const distMatch = LOWERCASE_DISTRICTS[district.toLowerCase()];
    if (distMatch) {
      base = distMatch.coords;
      matchedBy = distMatch.name;
    }
  }

  if (!base) return null;

  if (!withJitter) {
    return {
      lat: base[0],
      lng: base[1],
      isExact: false,
      label: [area, subDistrict, district].filter(Boolean).join(", ") || matchedBy,
    };
  }

  // Deterministic ~120m–450m offset so items/shops in the same area don't stack invisibly
  const seed = hashSeed(entity._id || shop._id || entity.name || shop.name);
  const angle = ((seed % 360) * Math.PI) / 180;
  const radiusDeg = 0.0014 + ((seed >> 9) % 100) * 0.00003;

  return {
    lat: Number((base[0] + Math.sin(angle) * radiusDeg).toFixed(6)),
    lng: Number((base[1] + Math.cos(angle) * radiusDeg).toFixed(6)),
    isExact: false,
    label: [area, subDistrict, district].filter(Boolean).join(", ") || matchedBy,
  };
}

/**
 * Haversine distance in km between { lat, lng } points.
 */
export function computeDistanceKm(pointA, pointB) {
  if (!pointA || !pointB) return null;
  const lat1 = Number(pointA.lat);
  const lng1 = Number(pointA.lng);
  const lat2 = Number(pointB.lat);
  const lng2 = Number(pointB.lng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 6371 * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Synthetic Karachi locations. Coordinates are GeoJSON order: [longitude, latitude].
 * Distances are a fixed lookup for the mock. They are not a geospatial algorithm.
 * Member 1 replaces this with MongoDB $geoNear.
 */
export const CITIES = ['Karachi', 'Hyderabad', 'Lahore', 'Islamabad', 'Rawalpindi']

export const KARACHI_AREAS = [
  { name: 'Clifton', coordinates: [67.03, 24.813] },
  { name: 'DHA Phase 6', coordinates: [67.068, 24.801] },
  { name: 'Saddar', coordinates: [67.027, 24.861] },
  { name: 'PECHS', coordinates: [67.068, 24.876] },
  { name: 'Gulshan-e-Iqbal', coordinates: [67.092, 24.922] },
  { name: 'North Nazimabad', coordinates: [67.042, 24.942] },
  { name: 'Korangi', coordinates: [67.14, 24.834] },
  { name: 'Malir', coordinates: [67.196, 24.893] },
  { name: 'Landhi', coordinates: [67.205, 24.851] },
  { name: 'Liaquatabad', coordinates: [67.045, 24.9] },
]

const OTHER_CITY_AREAS = {
  Hyderabad: { name: 'Latifabad', coordinates: [68.357, 25.38] },
  Lahore: { name: 'Gulberg', coordinates: [74.348, 31.52] },
  Islamabad: { name: 'F-7', coordinates: [73.06, 33.721] },
  Rawalpindi: { name: 'Saddar Rawalpindi', coordinates: [73.048, 33.595] },
}

export const AREA_DISTANCE_KM = {
  'Clifton|DHA Phase 6': 3.2,
  'Clifton|Gulshan-e-Iqbal': 16.5,
  'Clifton|Korangi': 14.8,
  'Clifton|Landhi': 18.6,
  'Clifton|Liaquatabad': 12.7,
  'Clifton|Malir': 22.4,
  'Clifton|North Nazimabad': 18.2,
  'Clifton|PECHS': 8.1,
  'Clifton|Saddar': 6.4,
  'DHA Phase 6|Gulshan-e-Iqbal': 18.1,
  'DHA Phase 6|Korangi': 12.2,
  'DHA Phase 6|Landhi': 16.4,
  'DHA Phase 6|Liaquatabad': 14.9,
  'DHA Phase 6|Malir': 20.1,
  'DHA Phase 6|North Nazimabad': 20.4,
  'DHA Phase 6|PECHS': 9.4,
  'DHA Phase 6|Saddar': 8.8,
  'Gulshan-e-Iqbal|Korangi': 16.4,
  'Gulshan-e-Iqbal|Landhi': 15.9,
  'Gulshan-e-Iqbal|Liaquatabad': 8.9,
  'Gulshan-e-Iqbal|Malir': 12.8,
  'Gulshan-e-Iqbal|North Nazimabad': 6.2,
  'Gulshan-e-Iqbal|PECHS': 8.4,
  'Gulshan-e-Iqbal|Saddar': 11.2,
  'Korangi|Landhi': 4.8,
  'Korangi|Liaquatabad': 13.6,
  'Korangi|Malir': 9.4,
  'Korangi|North Nazimabad': 19.5,
  'Korangi|PECHS': 11.8,
  'Korangi|Saddar': 13.5,
  'Landhi|Liaquatabad': 15.4,
  'Landhi|Malir': 7.2,
  'Landhi|North Nazimabad': 18.8,
  'Landhi|PECHS': 13.4,
  'Landhi|Saddar': 16.1,
  'Liaquatabad|Malir': 16.8,
  'Liaquatabad|North Nazimabad': 7.1,
  'Liaquatabad|PECHS': 5.8,
  'Liaquatabad|Saddar': 7.4,
  'Malir|North Nazimabad': 16.2,
  'Malir|PECHS': 15.2,
  'Malir|Saddar': 18.7,
  'North Nazimabad|PECHS': 10.6,
  'North Nazimabad|Saddar': 12.8,
  'PECHS|Saddar': 4.6,
}

export function areasForCity(city) {
  if (city === 'Karachi') return KARACHI_AREAS
  if (OTHER_CITY_AREAS[city]) return [OTHER_CITY_AREAS[city]]
  return []
}

export function locationForArea(city, areaName) {
  const area = areasForCity(city).find((item) => item.name === areaName)
  if (!area) return null
  return { type: 'Point', coordinates: [...area.coordinates] }
}

export function predefinedDistanceKm(from, to) {
  if (!from?.area || !to?.area) return null
  if (from.city && to.city && from.city !== to.city) return null
  if (from.area === to.area) return 1.6
  const key = [from.area, to.area].sort((a, b) => a.localeCompare(b)).join('|')
  return Object.prototype.hasOwnProperty.call(AREA_DISTANCE_KM, key) ? AREA_DISTANCE_KM[key] : null
}

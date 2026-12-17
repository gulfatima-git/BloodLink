import { createHash } from 'node:crypto';
import { COORDINATE_BOUNDS, isGeoPointPair } from '../shared/validation-rules.js';

/** Broad sanity bounds for the Pakistan demo dataset. */
export const PAKISTAN_BOUNDS = Object.freeze({
  minLng: 60,
  maxLng: 78,
  minLat: 23,
  maxLat: 38,
});

export const DONOR_LOCATION_PRECISION = 2;

/** Validate a numeric [longitude, latitude] pair, optionally against a local box. */
export function isValidCoordinates(coordinates, bounds) {
  if (bounds !== undefined) {
    const { minLng, maxLng, minLat, maxLat } = bounds ?? {};
    if (
      !isGeoPointPair([minLng, minLat]) ||
      !isGeoPointPair([maxLng, maxLat]) ||
      minLng > maxLng ||
      minLat > maxLat
    ) {
      throw new RangeError('Invalid coordinate bounding box');
    }
  }

  if (!isGeoPointPair(coordinates)) return false;
  if (bounds === undefined) return true;
  const [lng, lat] = coordinates;
  return (
    lng >= bounds.minLng && lng <= bounds.maxLng && lat >= bounds.minLat && lat <= bounds.maxLat
  );
}

/** Construct a new GeoJSON Point without coercing strings or flipping axes. */
export function toPoint(lng, lat, bounds) {
  const coordinates = [lng, lat];
  if (!isValidCoordinates(coordinates, bounds)) {
    throw new RangeError('Coordinates must be [longitude, latitude] within the configured bounds');
  }
  return { type: 'Point', coordinates };
}

function validateDistance(value) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError('Distance must be finite and non-negative');
  }
  return value;
}

export function kmToMeters(km) {
  return validateDistance(validateDistance(km) * 1000);
}

export function metersToKm(meters) {
  return validateDistance(meters) / 1000;
}

/** Round to an area-level point. Optional jitter depends only on the rounded cell. */
export function approximateLocation(
  point,
  precision = DONOR_LOCATION_PRECISION,
  { jitter = false } = {},
) {
  if (point?.type !== 'Point' || !isValidCoordinates(point.coordinates)) {
    throw new RangeError('Expected a valid GeoJSON Point');
  }
  if (!Number.isInteger(precision) || precision < 0 || precision > 6) {
    throw new RangeError('Location precision must be an integer from 0 to 6');
  }

  const rounded = point.coordinates.map((value) => Number(value.toFixed(precision)) || 0);
  if (!jitter) return toPoint(...rounded);

  const hash = createHash('sha256')
    .update(JSON.stringify([precision, rounded]))
    .digest();
  const cellSize = 10 ** -precision;
  const coords = rounded.map((value, index) => {
    const fraction = hash.readUInt32BE(index * 4) / 2 ** 32;
    const offset = (fraction - 0.5) * cellSize * 0.5;
    const { minimum, maximum } = COORDINATE_BOUNDS[index];
    const shifted = Math.max(minimum, Math.min(maximum, value + offset));
    return Number(shifted.toFixed(precision + 2)) || 0;
  });
  return toPoint(...coords);
}

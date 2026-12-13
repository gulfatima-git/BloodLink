import { expect, test } from '@jest/globals';
import { Types } from 'mongoose';
import { BloodRequest, Donor, Hospital } from '../src/models/index.js';
import {
  approximateLocation,
  isValidCoordinates,
  kmToMeters,
  metersToKm,
  PAKISTAN_BOUNDS,
  toPoint,
} from '../src/utils/geo.js';

const cities = [
  ['Karachi', 67.0011, 24.8607],
  ['Lahore', 74.3587, 31.5204],
  ['Islamabad', 73.0479, 33.6844],
];

test.each(cities)('%s has a valid point in [longitude, latitude] order', (_city, lng, lat) => {
  expect(isValidCoordinates([lng, lat], PAKISTAN_BOUNDS)).toBe(true);
  expect(toPoint(lng, lat, PAKISTAN_BOUNDS)).toEqual({
    type: 'Point',
    coordinates: [lng, lat],
  });
});

test('flags transposed Karachi and Islamabad coordinates using the demo bounding box', () => {
  expect(isValidCoordinates([24.86, 67])).toBe(true);
  expect(isValidCoordinates([24.86, 67], PAKISTAN_BOUNDS)).toBe(false);
  expect(isValidCoordinates([33.7, 73], PAKISTAN_BOUNDS)).toBe(false);
  expect(() => toPoint(24.86, 67, PAKISTAN_BOUNDS)).toThrow(RangeError);
});

test('checks global limits, values, dimensions and custom regional bounds', () => {
  expect(isValidCoordinates([180, 90])).toBe(true);
  for (const value of [
    [33.7, 91],
    [181, 24],
    [67],
    [67, 24, 0],
    ['67', 24],
    [Infinity, 24],
    null,
  ]) {
    expect(isValidCoordinates(value)).toBe(false);
  }
  const karachi = { minLng: 66.9, maxLng: 67.2, minLat: 24.7, maxLat: 25.1 };
  expect(isValidCoordinates([67.0011, 24.8607], karachi)).toBe(true);
  expect(isValidCoordinates([74.3587, 31.5204], karachi)).toBe(false);
  expect(() => isValidCoordinates([67, 24], { ...karachi, maxLat: 23 })).toThrow(RangeError);
});

test('converts distances without rounding and rejects invalid values', () => {
  expect(kmToMeters(1.25)).toBe(1250);
  expect(metersToKm(1250)).toBe(1.25);
  expect(kmToMeters(0)).toBe(0);
  expect(() => kmToMeters(-1)).toThrow(RangeError);
  expect(() => kmToMeters(Number.MAX_VALUE)).toThrow(RangeError);
  expect(() => metersToKm('1000')).toThrow(RangeError);
});

test('rounds to a fresh area-level point and rejects invalid input', () => {
  const karachi = toPoint(67.0011, 24.8607);
  expect(approximateLocation(karachi)).toEqual(toPoint(67, 24.86));
  expect(approximateLocation(karachi, 1)).toEqual(toPoint(67, 24.9));
  expect(karachi.coordinates).toEqual([67.0011, 24.8607]);
  expect(() => approximateLocation(karachi, 2.5)).toThrow(RangeError);
  expect(() => approximateLocation({ ...karachi, type: 'LineString' })).toThrow(RangeError);
});

test('jitter stays within the rounded cell and does not depend on exact input', () => {
  const first = toPoint(67.0011, 24.8607);
  const sameCell = toPoint(66.999, 24.861);
  const jittered = approximateLocation(first, 2, { jitter: true });
  expect(jittered).toEqual(approximateLocation(first, 2, { jitter: true }));
  expect(jittered).toEqual(approximateLocation(sameCell, 2, { jitter: true }));
  expect(approximateLocation(jittered)).toEqual(approximateLocation(first));
  expect(
    isValidCoordinates(approximateLocation(toPoint(180, -90), 2, { jitter: true }).coordinates),
  ).toBe(true);
});

test('all three location fields share the Point subschema and donor JSON omits the point', () => {
  const pointSchema = Donor.schema.path('location').schema;
  expect(Hospital.schema.path('location').schema).toBe(pointSchema);
  expect(BloodRequest.schema.path('location').schema).toBe(pointSchema);
  const donor = new Donor({
    userId: new Types.ObjectId(),
    city: 'Karachi',
    bloodGroup: 'O+',
    locationVisible: true,
    location: approximateLocation(toPoint(67.0011, 24.8607)),
  });
  expect(donor.location.coordinates).toEqual([67, 24.86]);
  expect(donor.toJSON()).not.toHaveProperty('location');
});

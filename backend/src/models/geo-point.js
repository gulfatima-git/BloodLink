import mongoose, { Schema } from 'mongoose';
import { isGeoPointPair } from '../shared/validation-rules.js';

export const pointSchema = new Schema(
  {
    /** GeoJSON geometry type. */
    type: { type: String, enum: ['Point'], required: true },
    /** Longitude first, latitude second, both in decimal degrees. */
    coordinates: {
      type: [Number],
      default: undefined,
      required: true,
      set(coordinates) {
        if (coordinates == null || isGeoPointPair(coordinates)) return coordinates;
        throw new mongoose.Error.CastError(
          'GeoJSON [longitude, latitude]',
          coordinates,
          'coordinates',
        );
      },
      validate: {
        validator: isGeoPointPair,
        message: 'Coordinates must be [longitude, latitude] within valid ranges',
      },
    },
  },
  { _id: false, id: false },
);

import { BloodRequest, Donor, Hospital, User } from '../models/index.js';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
  unprocessable,
} from '../utils/app-error.js';
import { isValidCoordinates, kmToMeters } from '../utils/geo.js';
import { toPublicDonorSummary } from '../utils/serializers.js';
import { matchingQuerySchema } from '../validators/matching.js';

const DISTRIBUTION_BAND_KM = 5;

function inactiveReason(request) {
  if (request.hidden) return 'hidden';
  if (['expired', 'cancelled', 'fulfilled', 'draft'].includes(request.status)) {
    return request.status;
  }
  if (!['open', 'matched'].includes(request.status)) return 'inactive';
  if (!(request.expiresAt instanceof Date) || !(request.expiresAt.getTime() > Date.now())) {
    return 'expired';
  }
  return null;
}

/**
 * Return a page of potential donor matches for an authenticated hospital owner or admin.
 * caller is supplied by server-side authentication, never by client input.
 */
export async function findMatchesForRequest(requestId, { caller, ...query } = {}) {
  if (!caller) throw unauthorized();
  if (caller.accountStatus !== 'active' || !['hospital', 'admin'].includes(caller.role)) {
    throw forbidden();
  }
  if (typeof requestId !== 'string' || !/^[a-f\d]{24}$/i.test(requestId)) {
    throw badRequest('Invalid identifier');
  }
  const parsed = matchingQuerySchema.safeParse(query);
  if (!parsed.success) {
    throw unprocessable(
      'Request validation failed',
      parsed.error.issues.map(({ path, message }) => ({
        path: path.join('.'),
        message,
      })),
    );
  }
  const { radiusKm, limit, page } = parsed.data;
  const request = await BloodRequest.findById(requestId)
    .select('hospitalId status expiresAt location bloodGroup hidden')
    .lean();
  if (!request) throw notFound('Blood request not found');
  if (caller.role === 'hospital') {
    const hospital = await Hospital.findOne({
      _id: request.hospitalId,
      staffUserIds: caller.id,
    })
      .select('approvalStatus')
      .lean();
    if (!hospital) throw forbidden('Only the owning approved hospital can view these matches');
    if (hospital.approvalStatus !== 'approved') throw forbidden('Hospital approval required');
  }
  const reason = inactiveReason(request);
  if (reason) {
    throw Object.assign(conflict('Blood request is not active for matching'), { reason });
  }
  if (request.location?.type !== 'Point' || !isValidCoordinates(request.location.coordinates)) {
    throw unprocessable('Blood request needs a valid location for matching');
  }

  const options = {
    location: request.location,
    bloodGroup: request.bloodGroup,
    radiusKm,
    limit,
    page,
    includeDistribution: caller.role === 'admin',
  };
  const [result] = await Donor.aggregate(buildDonorProximityPipeline(options));

  const total = result?.count[0]?.total ?? 0;
  const matches = (result?.matches ?? []).map((donor) =>
    toPublicDonorSummary(donor, { includeLocation: false }),
  );
  const meta = {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    radiusKm,
    ...(options.includeDistribution && {
      distanceBands: (result?.distanceBands ?? []).map(({ _id, count }) => ({
        fromKm: _id * DISTRIBUTION_BAND_KM,
        toKm: Math.min((_id + 1) * DISTRIBUTION_BAND_KM, radiusKm),
        count,
      })),
    }),
    disclaimer:
      'Potential matches only. Blood bank staff must verify compatibility, screening and eligibility.',
    matchType: 'preliminary',
    compatibilityPolicy: 'exact_blood_group_only',
  };
  if (total === 0) {
    const unavailable = buildDonorProximityPipeline({ ...options, availability: false });
    // Check for one candidate who meets the other search filters. Never return its data.
    const [candidate] = await Donor.aggregate([...unavailable.slice(0, -1), { $limit: 1 }]);
    Object.assign(
      meta,
      candidate
        ? {
            reason: 'no_available_donors',
            message: 'Nearby matching donors are currently unavailable.',
          }
        : { reason: 'no_matching_donors', message: 'No matching donors in this search radius.' },
    );
  } else if (matches.length === 0) {
    Object.assign(meta, { reason: 'page_out_of_range', message: 'No matches on this page.' });
  }
  return { matches, meta };
}

export function buildDonorProximityPipeline({
  location,
  bloodGroup,
  radiusKm,
  limit,
  page,
  availability = true,
  includeDistribution = false,
}) {
  return [
    {
      $geoNear: {
        near: location,
        key: 'location',
        spherical: true,
        distanceField: 'distanceMeters',
        maxDistance: kmToMeters(radiusKm),
        query: {
          bloodGroup,
          availability,
          locationVisible: true,
          'location.type': 'Point',
        },
      },
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'userId',
        foreignField: '_id',
        pipeline: [
          { $match: { role: 'donor', accountStatus: 'active' } },
          { $project: { _id: 1 } },
        ],
        as: 'activeAccount',
      },
    },
    { $match: { 'activeAccount.0': { $exists: true } } },
    { $project: { _id: 1, bloodGroup: 1, city: 1, availability: 1, distanceMeters: 1 } },
    {
      $facet: {
        matches: [
          { $sort: { distanceMeters: 1, _id: 1 } },
          { $skip: (page - 1) * limit },
          { $limit: limit },
        ],
        count: [{ $count: 'total' }],
        ...(includeDistribution && {
          distanceBands: [
            {
              $group: {
                // Include an exact radius-boundary match in the last band.
                _id: {
                  $min: [
                    { $floor: { $divide: ['$distanceMeters', kmToMeters(DISTRIBUTION_BAND_KM)] } },
                    Math.ceil(radiusKm / DISTRIBUTION_BAND_KM) - 1,
                  ],
                },
                count: { $sum: 1 },
              },
            },
            { $sort: { _id: 1 } },
          ],
        }),
      },
    },
  ];
}

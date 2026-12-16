import { BloodRequest, DonorResponse, Hospital } from '../models/index.js';

function requestMatch({ from, to, city }) {
  // Existing createdAt indexes require hospitalId or an active-status predicate.
  // Cross-hospital, all-status date and city filters can require a collection scan.
  const match = { hidden: { $ne: true } };
  if (city !== undefined) match.city = city;
  if (from !== undefined || to !== undefined) {
    match.createdAt = {
      ...(from !== undefined && { $gte: from }),
      ...(to !== undefined && { $lt: to }),
    };
  }
  return { $match: match };
}

function countBy(field, filters, limit) {
  // Sorting computed counts happens after grouping and cannot use a collection index.
  return BloodRequest.aggregate([
    requestMatch(filters),
    { $group: { _id: '$' + field, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    ...(limit ? [{ $limit: limit }] : []),
    { $project: { _id: 0, [field]: '$_id', count: 1 } },
  ]);
}

export const requestsByBloodGroup = (filters = {}) => countBy('bloodGroup', filters);
// Use the collection-site city stored on each request.
export const requestsByCity = (filters = {}) => countBy('city', filters, 20);
export const requestsByUrgency = (filters = {}) => countBy('urgency', filters);
export const requestsByStatus = (filters = {}) => countBy('status', filters);

export async function monthlyRequestTrend(filters = {}, now = new Date()) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const months = Array.from(
    { length: 12 },
    (_, index) => new Date(Date.UTC(year, month - 11 + index)),
  );
  const from = filters.from > months[0] ? filters.from : months[0];
  const to = filters.to < now ? filters.to : now;
  return monthlyCounts({ ...filters, from, to }, months);
}

async function monthlyCounts(filters, months) {
  // Month bucketing operates on matched rows and uses UTC month boundaries.
  const rows = await BloodRequest.aggregate([
    requestMatch(filters),
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } },
        requests: { $sum: 1 },
        fulfilled: { $sum: { $cond: [{ $eq: ['$status', 'fulfilled'] }, 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, month: '$_id', requests: 1, fulfilled: 1 } },
  ]);
  const byMonth = new Map(rows.map((row) => [row.month, row]));
  return months.map((date) => {
    const key = date.toISOString().slice(0, 7);
    return byMonth.get(key) ?? { month: key, requests: 0, fulfilled: 0 };
  });
}

export function topHospitalsByRequestCount(filters = {}) {
  return BloodRequest.aggregate([
    requestMatch(filters),
    { $group: { _id: '$hospitalId', count: { $sum: 1 } } },
    // The join can use hospitals' default _id index, one lookup per grouped hospital.
    {
      $lookup: {
        from: Hospital.collection.name,
        localField: '_id',
        foreignField: '_id',
        as: 'hospital',
      },
    },
    { $unwind: '$hospital' },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 10 },
    { $project: { _id: 0, hospitalId: { $toString: '$_id' }, name: '$hospital.name', count: 1 } },
  ]);
}

export async function requestOutcomeMetrics(filters = {}) {
  const [outcomes] = await BloodRequest.aggregate([
    requestMatch(filters),
    { $match: { status: { $ne: 'draft' } } },
    {
      $facet: {
        fulfillmentByBloodGroup: [
          {
            $group: {
              _id: '$bloodGroup',
              published: { $sum: 1 },
              fulfilled: { $sum: { $cond: [{ $eq: ['$status', 'fulfilled'] }, 1, 0] } },
            },
          },
          { $sort: { _id: 1 } },
          { $project: { _id: 0, bloodGroup: '$_id', published: 1, fulfilled: 1 } },
        ],
        engagement: [
          // The requestId prefix of the unique response index supports this join.
          {
            $lookup: {
              from: DonorResponse.collection.name,
              localField: '_id',
              foreignField: 'requestId',
              let: { requestCreatedAt: '$createdAt' },
              pipeline: [
                {
                  $group: {
                    _id: null,
                    count: { $sum: 1 },
                    accepted: { $max: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } },
                    firstRespondedAt: {
                      $min: {
                        $cond: [
                          {
                            $and: [
                              { $eq: [{ $type: '$respondedAt' }, 'date'] },
                              { $gte: ['$respondedAt', '$$requestCreatedAt'] },
                            ],
                          },
                          '$respondedAt',
                          null,
                        ],
                      },
                    },
                  },
                },
              ],
              as: 'responses',
            },
          },
          {
            $project: {
              accepted: { $ifNull: [{ $first: '$responses.accepted' }, 0] },
              count: { $ifNull: [{ $first: '$responses.count' }, 0] },
              firstResponseMinutes: {
                $divide: [
                  { $subtract: [{ $first: '$responses.firstRespondedAt' }, '$createdAt'] },
                  60000,
                ],
              },
            },
          },
          {
            $group: {
              _id: null,
              requestsWithAcceptedResponse: { $sum: '$accepted' },
              totalResponses: { $sum: '$count' },
              requestsWithTimedResponse: {
                $sum: { $cond: [{ $ne: ['$firstResponseMinutes', null] }, 1, 0] },
              },
              avgFirstResponseMinutes: { $avg: '$firstResponseMinutes' },
            },
          },
        ],
      },
    },
  ]);
  const byBloodGroup = outcomes.fulfillmentByBloodGroup.map((row) => ({
    ...row,
    fulfillmentRate: row.fulfilled / row.published,
  }));
  const published = byBloodGroup.reduce((total, row) => total + row.published, 0);
  const fulfilled = byBloodGroup.reduce((total, row) => total + row.fulfilled, 0);
  const engagement = outcomes.engagement[0];
  const requestsWithAcceptedResponse = engagement?.requestsWithAcceptedResponse ?? 0;
  const totalResponses = engagement?.totalResponses ?? 0;

  return {
    published,
    fulfilled,
    fulfillmentRate: published ? fulfilled / published : null,
    fulfillmentByBloodGroup: byBloodGroup,
    requestsWithAcceptedResponse,
    responseRate: published ? requestsWithAcceptedResponse / published : null,
    totalResponses,
    avgResponsesPerRequest: published ? totalResponses / published : null,
    requestsWithTimedResponse: engagement?.requestsWithTimedResponse ?? 0,
    avgFirstResponseMinutes: engagement?.avgFirstResponseMinutes ?? null,
  };
}

export async function getAnalyticsReport(filters) {
  const { from, to, city } = filters;
  const months = [];
  const month = new Date(from);
  month.setUTCDate(1);
  month.setUTCHours(0, 0, 0, 0);
  while (month < to) {
    months.push(new Date(month));
    month.setUTCMonth(month.getUTCMonth() + 1);
  }
  const [outcomes, byBloodGroup, byCity, byUrgency, byStatus, monthly] = await Promise.all([
    requestOutcomeMetrics(filters),
    requestsByBloodGroup(filters),
    requestsByCity(filters),
    requestsByUrgency(filters),
    requestsByStatus(filters),
    monthlyCounts(filters, months),
  ]);
  const requests = byStatus.reduce((total, row) => total + row.count, 0);
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    city: city ?? null,
    summary: {
      totals: {
        requests,
        published: outcomes.published,
        fulfilled: outcomes.fulfilled,
        requestsWithAcceptedResponse: outcomes.requestsWithAcceptedResponse,
        responses: outcomes.totalResponses,
        requestsWithTimedResponse: outcomes.requestsWithTimedResponse,
      },
      fulfillmentRate: outcomes.fulfillmentRate,
      responseRate: outcomes.responseRate,
      avgResponsesPerRequest: outcomes.avgResponsesPerRequest,
      avgFirstResponseMinutes: outcomes.avgFirstResponseMinutes,
    },
    fulfillmentByBloodGroup: outcomes.fulfillmentByBloodGroup,
    byBloodGroup,
    byCity,
    byUrgency,
    byStatus,
    monthlyTrend: requests ? monthly : [],
  };
}

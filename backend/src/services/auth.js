import { Donor, Hospital, User } from '../models/index.js';
import { conflict, forbidden, unauthorized } from '../utils/app-error.js';
import { approximateLocation } from '../utils/geo.js';
import { comparePassword, hashPassword, signToken, verifyToken } from './authService.js';

const duplicateEmail = () => conflict('An account with that email already exists');
let dummyHash;

function userDto(user) {
  return {
    id: String(user._id),
    email: user.email,
    role: user.role,
    accountStatus: user.accountStatus,
  };
}

export async function registerAccount(input) {
  if (await User.exists({ email: input.email })) throw duplicateEmail();
  const passwordHash = await hashPassword(input.password);
  const isDonor = input.role === 'donor';
  try {
    return await User.db.transaction(async (session) => {
      const user = new User({
        email: input.email,
        name: input.fullName,
        passwordHash,
        role: input.role,
        accountStatus: isDonor ? 'active' : 'pending',
      });
      await user.save({ session });
      if (isDonor) {
        const { location, ...profile } = input.donorProfile;
        await new Donor({
          ...profile,
          userId: user._id,
          ...(location && { location: approximateLocation(location) }),
        }).save({ session });
      } else {
        await new Hospital({ ...input.hospitalProfile, staffUserIds: [user._id] }).save({
          session,
        });
      }
      return { user: userDto(user), ...(!isDonor && { approvalStatus: 'pending' }) };
    });
  } catch (error) {
    if (error?.code === 11000 && (error.keyPattern?.email || error.keyValue?.email)) {
      throw duplicateEmail();
    }
    throw error;
  }
}

export async function loginAccount({ email, password }) {
  // Both paths wait for the same one-time warm-up and run one comparison.
  const [user, fallbackHash] = await Promise.all([
    User.findOne({ email }).select('+passwordHash'),
    (dummyHash ??= hashPassword('BloodLink placeholder')),
  ]);
  const hash = user?.passwordHash ?? fallbackHash;
  const passwordMatches = await comparePassword(password, hash);
  if (!user?.passwordHash || !passwordMatches) throw unauthorized('Invalid credentials');
  if (user.accountStatus === 'suspended') throw forbidden('Account suspended');

  let approvalStatus;
  if (user.role === 'hospital') {
    const hospital = await Hospital.findOne({ staffUserIds: user._id }).select('approvalStatus');
    approvalStatus = hospital?.approvalStatus;
    if (!['pending', 'approved'].includes(approvalStatus))
      throw forbidden('Hospital access unavailable');
  } else if (user.accountStatus !== 'active') {
    throw forbidden('Account is not active');
  }

  const accessToken = signToken(user);
  const { iat, exp } = verifyToken(accessToken);
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresInSeconds: exp - iat,
    user: userDto(user),
    ...(approvalStatus && { approvalStatus }),
  };
}

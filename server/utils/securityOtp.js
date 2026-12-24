import crypto from "node:crypto";

export const OTP_PURPOSES = ["forgot_password", "change_password", "admin_change_admin_password"];
export const OTP_VALID_MINUTES = 1;
const MAX_BACKOFF_MINUTES = 24 * 60; // Cap escalation at 24h to keep Date values safe
const OTP_STATE_RESET_MS = 24 * 60 * 60 * 1000;

/**
 * Resend wait schedule after 2 consecutive wrong OTP attempts:
 * stage 1 -> 2^1 = 2 min, stage 2 -> 2^2 = 4 min, stage 3 -> 2^3 = 8 min, stage 4 -> 2^4 = 16 min, ...
 */
export function getOtpPenaltyMinutes(penaltyStage) {
  const stage = Math.max(1, Number(penaltyStage) || 1);
  return Math.min(MAX_BACKOFF_MINUTES, Math.pow(2, stage));
}

export function getPasswordLockMinutes(lockStage) {
  const stage = Math.max(1, Number(lockStage) || 1);
  return Math.min(MAX_BACKOFF_MINUTES, Math.pow(2, stage));
}

export function generateNumericOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(otp, userId, purpose) {
  const secret = process.env.JWT_SECRET || "localsphere-otp-salt";
  return crypto
    .createHmac("sha256", secret)
    .update(`${String(userId)}:${String(purpose)}:${String(otp).trim()}`)
    .digest("hex");
}

export function hashPasswordCandidate(candidate, userId) {
  const secret = process.env.JWT_SECRET || "localsphere-pwd-attempt-salt";
  return crypto
    .createHmac("sha256", secret)
    .update(`${String(userId)}:${String(candidate || "")}`)
    .digest("hex");
}

export function formatRemainingTime(seconds) {
  const total = Math.max(0, Math.ceil(Number(seconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function getOtpMap(user) {
  if (!user.otpSecurity || typeof user.otpSecurity !== "object") return {};
  return user.otpSecurity?.toObject ? user.otpSecurity.toObject() : { ...user.otpSecurity };
}

function ensureOtpBucket(user, purpose) {
  const existing = getOtpMap(user)[purpose] || {};
  return {
    codeHash: existing.codeHash || "",
    expiresAt: existing.expiresAt ? new Date(existing.expiresAt) : null,
    resendAvailableAt: existing.resendAvailableAt ? new Date(existing.resendAvailableAt) : null,
    requestCount: Number(existing.requestCount || 0),
    lastRequestedAt: existing.lastRequestedAt ? new Date(existing.lastRequestedAt) : null,
    failedAttempts: Number(existing.failedAttempts || 0),
    penaltyStage: Number(existing.penaltyStage || 0),
  };
}

/**
 * Issues a fresh 6-digit OTP that is ALWAYS valid for 1 minute.
 * Resending is blocked during an active OTP's 1-minute window OR during an active 2^n penalty wait
 * (triggered after 2 consecutive wrong OTP entries: 2m -> 4m -> 8m -> 16m...).
 */
export function issueOtpChallenge(user, purpose, now = new Date()) {
  if (!OTP_PURPOSES.includes(purpose)) {
    throw new Error(`Unsupported OTP purpose: ${purpose}`);
  }
  const bucket = ensureOtpBucket(user, purpose);
  const nowMs = now.getTime();

  // Check active cooldown (either active 1-min OTP or active 2^n wrong-attempt penalty)
  if (bucket.resendAvailableAt && bucket.resendAvailableAt.getTime() > nowMs) {
    const retryAfterSeconds = Math.ceil((bucket.resendAvailableAt.getTime() - nowMs) / 1000);
    const isPenaltyWait = !bucket.codeHash || !bucket.expiresAt || bucket.resendAvailableAt.getTime() > bucket.expiresAt.getTime();
    return {
      allowed: false,
      resendLocked: isPenaltyWait,
      retryAfterSeconds,
      resendAvailableAt: bucket.resendAvailableAt.toISOString(),
      otpExpiresAt: bucket.expiresAt ? bucket.expiresAt.toISOString() : null,
      requestCount: bucket.requestCount,
      penaltyStage: bucket.penaltyStage,
      nextPenaltyMinutes: getOtpPenaltyMinutes(bucket.penaltyStage + 1),
      message: isPenaltyWait
        ? `Too many wrong OTP attempts. Please wait ${formatRemainingTime(retryAfterSeconds)} before requesting a new OTP.`
        : `Current OTP is still valid. Please wait ${formatRemainingTime(retryAfterSeconds)} before requesting a new OTP.`,
    };
  }

  // Reset escalation after 24h of inactivity
  const stale = bucket.lastRequestedAt && nowMs - bucket.lastRequestedAt.getTime() > OTP_STATE_RESET_MS;
  const penaltyStage = stale ? 0 : bucket.penaltyStage;
  const requestCount = (stale ? 0 : bucket.requestCount) + 1;

  // Every OTP is ALWAYS valid for strictly 1 minute
  const expiresMinutes = OTP_VALID_MINUTES;
  const expiresAt = new Date(nowMs + expiresMinutes * 60 * 1000);
  const resendAvailableAt = expiresAt;
  const otp = generateNumericOtp();

  user.otpSecurity = {
    ...getOtpMap(user),
    [purpose]: {
      codeHash: hashOtp(otp, user._id, purpose),
      expiresAt,
      resendAvailableAt,
      requestCount,
      lastRequestedAt: now,
      failedAttempts: 0,
      penaltyStage,
    },
  };
  user.markModified("otpSecurity");

  return {
    allowed: true,
    otp,
    requestCount,
    expiresMinutes,
    otpValidSeconds: expiresMinutes * 60,
    expiresAt: expiresAt.toISOString(),
    resendAvailableAt: resendAvailableAt.toISOString(),
    retryAfterSeconds: expiresMinutes * 60,
    penaltyStage,
    nextPenaltyMinutes: getOtpPenaltyMinutes(penaltyStage + 1),
  };
}

/**
 * Verifies an OTP against the active 1-minute code.
 * 2 consecutive wrong OTP attempts invalidate the current code and enforce a 2^n minute resend wait (2, 4, 8, 16...).
 */
export function verifyOtpChallenge(user, purpose, candidateOtp, now = new Date()) {
  const clean = String(candidateOtp || "").trim();
  if (!clean) {
    return { ok: false, status: 400, message: "OTP verification code is required." };
  }
  const bucket = ensureOtpBucket(user, purpose);
  const nowMs = now.getTime();

  if (!bucket.codeHash || !bucket.expiresAt) {
    if (bucket.resendAvailableAt && bucket.resendAvailableAt.getTime() > nowMs) {
      const retryAfterSeconds = Math.ceil((bucket.resendAvailableAt.getTime() - nowMs) / 1000);
      return {
        ok: false,
        status: 429,
        resendLocked: true,
        retryAfterSeconds,
        resendAvailableAt: bucket.resendAvailableAt.toISOString(),
        penaltyStage: bucket.penaltyStage,
        nextPenaltyMinutes: getOtpPenaltyMinutes(bucket.penaltyStage + 1),
        message: `OTP resend locked after 2 wrong attempts. Please wait ${formatRemainingTime(retryAfterSeconds)} to request a new OTP.`,
      };
    }
    return { ok: false, status: 400, message: "No active OTP found. Please request an OTP first." };
  }

  if (bucket.expiresAt.getTime() <= nowMs) {
    return {
      ok: false,
      status: 400,
      expired: true,
      message: "OTP has expired (valid for 1 minute). Please request a new OTP.",
    };
  }

  const expectedHash = bucket.codeHash;
  const actualHash = hashOtp(clean, user._id, purpose);
  const matches =
    expectedHash.length === actualHash.length &&
    crypto.timingSafeEqual(Buffer.from(expectedHash, "hex"), Buffer.from(actualHash, "hex"));

  if (!matches) {
    const nextFailed = bucket.failedAttempts + 1;
    if (nextFailed >= 2) {
      const nextStage = bucket.penaltyStage + 1;
      const penaltyMinutes = getOtpPenaltyMinutes(nextStage);
      const resendAvailableAt = new Date(nowMs + penaltyMinutes * 60 * 1000);
      user.otpSecurity = {
        ...getOtpMap(user),
        [purpose]: {
          codeHash: "",
          expiresAt: null,
          resendAvailableAt,
          requestCount: bucket.requestCount,
          lastRequestedAt: now,
          failedAttempts: 0,
          penaltyStage: nextStage,
        },
      };
      user.markModified("otpSecurity");
      return {
        ok: false,
        status: 429,
        resendLocked: true,
        penaltyStage: nextStage,
        penaltyMinutes,
        retryAfterSeconds: penaltyMinutes * 60,
        resendAvailableAt: resendAvailableAt.toISOString(),
        nextPenaltyMinutes: getOtpPenaltyMinutes(nextStage + 1),
        message: `Wrong OTP entered 2 times in a row. Please wait ${penaltyMinutes} minute${penaltyMinutes === 1 ? "" : "s"} before requesting a new OTP.`,
      };
    }

    user.otpSecurity = {
      ...getOtpMap(user),
      [purpose]: {
        ...bucket,
        failedAttempts: nextFailed,
      },
    };
    user.markModified("otpSecurity");
    const nextPenaltyMinutes = getOtpPenaltyMinutes(bucket.penaltyStage + 1);
    return {
      ok: false,
      status: 400,
      failedAttempts: nextFailed,
      nextPenaltyMinutes,
      message: `Invalid OTP code. 1 more wrong attempt will require waiting ${nextPenaltyMinutes} min for a new OTP.`,
    };
  }

  return { ok: true };
}

export function clearOtpChallenge(user, purpose) {
  user.otpSecurity = {
    ...getOtpMap(user),
    [purpose]: {
      codeHash: "",
      expiresAt: null,
      resendAvailableAt: null,
      requestCount: 0,
      lastRequestedAt: null,
      failedAttempts: 0,
      penaltyStage: 0,
    },
  };
  user.markModified("otpSecurity");
}

function ensurePasswordSecurity(user) {
  if (!user.passwordSecurity || typeof user.passwordSecurity !== "object") {
    user.passwordSecurity = {};
  }
  const ps = user.passwordSecurity;
  return {
    lastWrongHash: ps.lastWrongHash || "",
    sameWrongCount: Number(ps.sameWrongCount || 0),
    lockStage: Number(ps.lockStage || 0),
    lockedUntil: ps.lockedUntil ? new Date(ps.lockedUntil) : null,
  };
}

export function getActivePasswordLock(user, now = new Date()) {
  const ps = ensurePasswordSecurity(user);
  if (ps.lockedUntil && ps.lockedUntil.getTime() > now.getTime()) {
    const retryAfterSeconds = Math.ceil((ps.lockedUntil.getTime() - now.getTime()) / 1000);
    return {
      locked: true,
      retryAfterSeconds,
      lockedUntil: ps.lockedUntil.toISOString(),
      lockStage: ps.lockStage,
      message: `Too many repeated incorrect password attempts. Please wait ${formatRemainingTime(retryAfterSeconds)} before trying again.`,
    };
  }
  return { locked: false };
}

export function recordWrongPasswordAttempt(user, candidatePassword, now = new Date()) {
  const ps = ensurePasswordSecurity(user);
  const candidateHash = hashPasswordCandidate(candidatePassword, user._id);

  let sameWrongCount = ps.lastWrongHash === candidateHash ? ps.sameWrongCount + 1 : 1;
  let lockStage = ps.lockStage;
  let lockedUntil = null;
  let lastWrongHash = candidateHash;
  let lockMinutes = 0;

  if (sameWrongCount >= 2) {
    lockStage += 1;
    lockMinutes = getPasswordLockMinutes(lockStage);
    lockedUntil = new Date(now.getTime() + lockMinutes * 60 * 1000);
    sameWrongCount = 0;
    lastWrongHash = "";
  }

  user.passwordSecurity = {
    lastWrongHash,
    sameWrongCount,
    lockStage,
    lockedUntil,
  };
  user.markModified("passwordSecurity");

  if (lockedUntil) {
    const retryAfterSeconds = lockMinutes * 60;
    return {
      locked: true,
      lockMinutes,
      retryAfterSeconds,
      lockedUntil: lockedUntil.toISOString(),
      lockStage,
      message: `Same incorrect password entered 2 times in a row. Account password check locked for ${lockMinutes} minute${lockMinutes === 1 ? "" : "s"}.`,
    };
  }

  return { locked: false, sameWrongCount };
}

export function resetPasswordSecurity(user) {
  user.passwordSecurity = {
    lastWrongHash: "",
    sameWrongCount: 0,
    lockStage: 0,
    lockedUntil: null,
  };
  user.markModified("passwordSecurity");
}

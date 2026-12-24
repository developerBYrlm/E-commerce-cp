import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  clearOtpChallenge,
  getActivePasswordLock,
  getOtpPenaltyMinutes,
  getPasswordLockMinutes,
  issueOtpChallenge,
  OTP_VALID_MINUTES,
  recordWrongPasswordAttempt,
  resetPasswordSecurity,
  verifyOtpChallenge,
} from "../server/utils/securityOtp.js";

function makeMockUser(id = "507f1f77bcf86cd799439011") {
  return {
    _id: id,
    otpSecurity: {},
    passwordSecurity: {},
    markModified() {},
  };
}

test("Every OTP is valid for 1 min; 2 consecutive wrong OTPs trigger 2^n resend waits (2m -> 4m -> 8m -> 16m)", () => {
  assert.equal(OTP_VALID_MINUTES, 1);
  assert.equal(getOtpPenaltyMinutes(1), 2);
  assert.equal(getOtpPenaltyMinutes(2), 4);
  assert.equal(getOtpPenaltyMinutes(3), 8);
  assert.equal(getOtpPenaltyMinutes(4), 16);

  const user = makeMockUser();
  let t = new Date("2026-12-24T12:00:00Z").getTime();

  // 1st OTP always valid for 1 min
  const otp1 = issueOtpChallenge(user, "forgot_password", new Date(t));
  assert.equal(otp1.allowed, true);
  assert.equal(otp1.expiresMinutes, 1);
  assert.equal(otp1.otpValidSeconds, 60);
  assert.match(otp1.otp, /^\d{6}$/);

  // Blocked while active 1-min OTP hasn't expired
  const blockedActive = issueOtpChallenge(user, "forgot_password", new Date(t + 30_000));
  assert.equal(blockedActive.allowed, false);
  assert.equal(blockedActive.retryAfterSeconds, 30);

  // If 1st OTP expires WITHOUT 2 wrong attempts -> resend allowed after 1 min, still valid for 1 min
  const expiredCheck = verifyOtpChallenge(user, "forgot_password", otp1.otp, new Date(t + 60_000));
  assert.equal(expiredCheck.ok, false);
  assert.equal(expiredCheck.expired, true);

  t += 60_000;
  const otpAfterExpiry = issueOtpChallenge(user, "forgot_password", new Date(t));
  assert.equal(otpAfterExpiry.allowed, true);
  assert.equal(otpAfterExpiry.expiresMinutes, 1);
  assert.equal(otpAfterExpiry.penaltyStage, 0);

  // 1st wrong OTP -> warning (not locked yet)
  const w1 = verifyOtpChallenge(user, "forgot_password", "000001", new Date(t + 10_000));
  assert.equal(w1.ok, false);
  assert.equal(w1.status, 400);
  assert.equal(w1.failedAttempts, 1);

  // 2nd consecutive wrong OTP -> stage 1 penalty: 2 min resend wait
  const w2 = verifyOtpChallenge(user, "forgot_password", "000002", new Date(t + 15_000));
  assert.equal(w2.ok, false);
  assert.equal(w2.status, 429);
  assert.equal(w2.resendLocked, true);
  assert.equal(w2.penaltyMinutes, 2);
  assert.equal(w2.retryAfterSeconds, 120);

  // Resend blocked during 2m penalty
  const blockedPenalty = issueOtpChallenge(user, "forgot_password", new Date(t + 75_000));
  assert.equal(blockedPenalty.allowed, false);
  assert.equal(blockedPenalty.resendLocked, true);
  assert.equal(blockedPenalty.retryAfterSeconds, 60);

  // After 2m penalty ends -> next OTP issued, STILL valid for strictly 1 min
  t += 15_000 + 2 * 60_000;
  const otp2 = issueOtpChallenge(user, "forgot_password", new Date(t));
  assert.equal(otp2.allowed, true);
  assert.equal(otp2.expiresMinutes, 1);
  assert.equal(otp2.otpValidSeconds, 60);
  assert.equal(otp2.penaltyStage, 1);

  // 2 more consecutive wrong OTPs -> stage 2 penalty: 4 min
  verifyOtpChallenge(user, "forgot_password", "111111", new Date(t + 5_000));
  const w4 = verifyOtpChallenge(user, "forgot_password", "222222", new Date(t + 10_000));
  assert.equal(w4.status, 429);
  assert.equal(w4.penaltyMinutes, 4);

  // After 4m -> stage 3: 8 min, OTP still valid 1 min
  t += 10_000 + 4 * 60_000;
  const otp3 = issueOtpChallenge(user, "forgot_password", new Date(t));
  assert.equal(otp3.allowed, true);
  assert.equal(otp3.expiresMinutes, 1);
  verifyOtpChallenge(user, "forgot_password", "333333", new Date(t + 5_000));
  const w6 = verifyOtpChallenge(user, "forgot_password", "444444", new Date(t + 10_000));
  assert.equal(w6.status, 429);
  assert.equal(w6.penaltyMinutes, 8);

  // Clearing after successful verification resets penalty stage back to 0 (2m on next pair of errors)
  clearOtpChallenge(user, "forgot_password");
  const fresh = issueOtpChallenge(user, "forgot_password", new Date(t + 10_000));
  assert.equal(fresh.allowed, true);
  assert.equal(fresh.expiresMinutes, 1);
  assert.equal(fresh.penaltyStage, 0);
  assert.equal(verifyOtpChallenge(user, "forgot_password", fresh.otp, new Date(t + 20_000)).ok, true);
});

test("Same wrong password twice in a row triggers escalating lockout (2m -> 4m)", () => {
  assert.equal(getPasswordLockMinutes(1), 2);
  assert.equal(getPasswordLockMinutes(2), 4);
  assert.equal(getPasswordLockMinutes(3), 8);

  const user = makeMockUser();
  const t0 = new Date("2026-12-24T12:00:00Z");

  const a1 = recordWrongPasswordAttempt(user, "wrong123", t0);
  assert.equal(a1.locked, false);
  assert.equal(a1.sameWrongCount, 1);

  const a2 = recordWrongPasswordAttempt(user, "otherWrong456", t0);
  assert.equal(a2.locked, false);
  assert.equal(a2.sameWrongCount, 1);

  const a3 = recordWrongPasswordAttempt(user, "otherWrong456", t0);
  assert.equal(a3.locked, true);
  assert.equal(a3.lockMinutes, 2);
  assert.equal(a3.retryAfterSeconds, 120);

  const checkLocked = getActivePasswordLock(user, new Date(t0.getTime() + 30_000));
  assert.equal(checkLocked.locked, true);
  assert.equal(checkLocked.retryAfterSeconds, 90);

  const tAfter = new Date(t0.getTime() + 2 * 60_000 + 1000);
  assert.equal(getActivePasswordLock(user, tAfter).locked, false);
  recordWrongPasswordAttempt(user, "againWrong", tAfter);
  const a4 = recordWrongPasswordAttempt(user, "againWrong", tAfter);
  assert.equal(a4.locked, true);
  assert.equal(a4.lockMinutes, 4);

  resetPasswordSecurity(user);
  assert.equal(getActivePasswordLock(user, tAfter).locked, false);
});

test("Role-based OTP policy, zero alert() calls, AI typing delay, and /auth/session are wired", () => {
  const adminCtrl = fs.readFileSync(path.resolve("server/controllers/adminController.js"), "utf8");
  const userCtrl = fs.readFileSync(path.resolve("server/controllers/userController.js"), "utf8");
  const authCtx = fs.readFileSync(path.resolve("frontend/src/contexts/AuthContext.jsx"), "utf8");
  const aiWidget = fs.readFileSync(path.resolve("frontend/src/components/ai/AiAssistantWidget.jsx"), "utf8");
  const printDoc = fs.readFileSync(path.resolve("frontend/src/utils/printDocument.js"), "utf8");

  assert.match(adminCtrl, /if \(target\.role === "admin"\)/);
  assert.match(adminCtrl, /admin_change_admin_password/);
  assert.match(adminCtrl, /sendAdminPasswordOtp/);
  assert.match(userCtrl, /verifyOtpChallenge\(user, "change_password", otp\)/);
  assert.equal(/currentPassword/.test(userCtrl), false);
  assert.match(authCtx, /\/auth\/session/);
  assert.match(aiWidget, /2000 \+ Math\.floor\(Math\.random\(\) \* 1001\)/);
  assert.equal(/\balert\s*\(/.test(printDoc), false);
});

import "dotenv/config";
import { fileURLToPath } from "node:url";
import path from "node:path";
import mongoose from "mongoose";
import User from "./models/User.js";
import { connectDatabase } from "./config/db.js";
import { allocateUniqueUid, normalizePhone } from "./utils/accountHelpers.js";

export const INITIAL_ADMIN_EMAIL = String(process.env.ADMIN_SEED_EMAIL || "").trim();
export const INITIAL_ADMIN_PASSWORD = String(process.env.ADMIN_SEED_PASSWORD || "");

/**
 * Ensures the initial LocalSphere Admin user exists and backfills permanent UID
 * and normalized phone fields for any existing user records missing them.
 */
export async function ensureInitialAdmin({ forceResetPassword = false } = {}) {
  const emailLower = INITIAL_ADMIN_EMAIL.toLowerCase().trim();
  let admin = null;

  if (!emailLower || !INITIAL_ADMIN_PASSWORD) {
    console.warn("ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD are not set in .env; skipping initial admin seeding.");
  } else {
    admin = await User.findOne({ email: emailLower }).select("+password");

    if (!admin) {
      const uid = await allocateUniqueUid(User, "admin");
      admin = await User.create({
        uid,
        name: "RLM Admin",
        email: emailLower,
        password: INITIAL_ADMIN_PASSWORD,
        role: "admin",
        status: "active",
        isVerified: false,
        phone: "",
        phoneNormalized: "",
        district: "Dhaka",
        subDistrict: "Dhanmondi",
        area: "HQ",
      });
      console.info(`Seeded initial admin user (${INITIAL_ADMIN_EMAIL}) with UID ${admin.uid}`);
    } else {
      let changed = false;
      if (admin.role !== "admin") {
        admin.role = "admin";
        changed = true;
      }
      if (admin.status !== "active") {
        admin.status = "active";
        changed = true;
      }
      if (!admin.uid) {
        admin.uid = await allocateUniqueUid(User, "admin");
        changed = true;
      }
      if (!admin.password || forceResetPassword) {
        admin.password = INITIAL_ADMIN_PASSWORD;
        changed = true;
      }
      if (changed) {
        await admin.save();
      }
    }
  }

  // Drop any legacy unique index on phoneNormalized so multiple accounts can share a contact number
  try {
    const indexes = await User.collection.indexes();
    for (const idx of indexes) {
      if (idx.unique && idx.key && Object.prototype.hasOwnProperty.call(idx.key, "phoneNormalized")) {
        await User.collection.dropIndex(idx.name);
        console.info(`Dropped legacy unique phone index (${idx.name}); contact numbers can now be shared.`);
      }
    }
  } catch (err) {
    console.warn("Could not inspect/drop legacy phoneNormalized index:", err?.message || err);
  }

  // Backfill missing UID and normalized phone fields for existing users
  const usersNeedingBackfill = await User.find({
    $or: [
      { uid: { $exists: false } },
      { uid: null },
      { uid: "" },
      {
        $and: [
          { phone: { $exists: true, $ne: "" } },
          { $or: [{ phoneNormalized: { $exists: false } }, { phoneNormalized: "" }] },
        ],
      },
    ],
  }).select("_id role uid phone phoneNormalized");

  for (const existing of usersNeedingBackfill) {
    let modified = false;
    if (!existing.uid) {
      existing.uid = await allocateUniqueUid(User, existing.role);
      modified = true;
    }
    if (existing.phone && !existing.phoneNormalized) {
      const normalized = normalizePhone(existing.phone);
      if (normalized) {
        existing.phoneNormalized = normalized;
        modified = true;
      }
    }
    if (modified) {
      await existing.save({ validateBeforeSave: false });
    }
  }

  return admin;
}

const isDirectCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectCli) {
  connectDatabase()
    .then(() => ensureInitialAdmin({ forceResetPassword: process.argv.includes("--reset") }))
    .then((admin) => {
      if (admin) {
        console.info(`Admin seed verified: ${admin.email} (UID: ${admin.uid})`);
      } else {
        console.info("Admin seed skipped (set ADMIN_SEED_EMAIL and ADMIN_SEED_PASSWORD in .env).");
      }
      return mongoose.disconnect();
    })
    .catch((err) => {
      console.error("Failed to seed initial admin:", err);
      process.exitCode = 1;
    });
}

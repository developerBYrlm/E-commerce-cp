import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootUploadsDir = path.resolve(__dirname, "../../uploads");

export const IMAGE_MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export const VIDEO_MIME_TO_EXT = {
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
  "video/x-m4v": ".m4v",
  "video/ogg": ".ogv",
};

export function hasValidMagicBytesFromBuffer(header, mimeType) {
  if (!Buffer.isBuffer(header) || header.length < 4) return false;
  switch (mimeType) {
    case "image/jpeg":
      return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    case "image/png":
      return (
        header.length >= 8
        && header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47
        && header[4] === 0x0d && header[5] === 0x0a && header[6] === 0x1a && header[7] === 0x0a
      );
    case "image/gif":
      return header.subarray(0, 4).toString("ascii") === "GIF8";
    case "image/webp":
      return (
        header.length >= 12
        && header.subarray(0, 4).toString("ascii") === "RIFF"
        && header.subarray(8, 12).toString("ascii") === "WEBP"
      );
    case "video/mp4":
    case "video/quicktime":
    case "video/x-m4v":
      return header.length >= 8 && header.subarray(4, 8).toString("ascii") === "ftyp";
    case "video/webm":
      return header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3;
    case "video/ogg":
      return header.subarray(0, 4).toString("ascii") === "OggS";
    default:
      return false;
  }
}

export function hasValidMagicBytes(filePath, mimeType) {
  let fd;
  try {
    fd = fs.openSync(filePath, "r");
    const header = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    return hasValidMagicBytesFromBuffer(header.subarray(0, bytesRead), mimeType);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function safeUnlink(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch {
    // Ignore cleanup errors
  }
}

export function resolveUploadSubfolder(req) {
  const role = req.user?.role;
  if (role === "owner" || role === "admin") {
    const requested = req.query?.folder || req.body?.folder;
    return requested === "customers" ? "customers" : "owners";
  }
  return "customers";
}

export function generate18DigitId() {
  const timestamp = Date.now().toString(); // 13 digits
  const random5 = crypto.randomInt(10000, 100000).toString(); // 5 digits
  return `${timestamp}${random5}`; // exactly 18 digits
}

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const targetSubfolder = resolveUploadSubfolder(req);
    const destPath = path.join(rootUploadsDir, targetSubfolder);
    if (!fs.existsSync(destPath)) {
      fs.mkdirSync(destPath, { recursive: true });
    }
    req.uploadSubfolder = targetSubfolder;
    cb(null, destPath);
  },
  filename(_req, file, cb) {
    const safeExt = IMAGE_MIME_TO_EXT[file.mimetype] || VIDEO_MIME_TO_EXT[file.mimetype];
    if (!safeExt) return cb(Object.assign(new Error("Unsupported file type"), { status: 400 }));
    const unique18DigitName = `${generate18DigitId()}${safeExt}`;
    cb(null, unique18DigitName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter(_req, file, callback) {
    if (!Object.prototype.hasOwnProperty.call(IMAGE_MIME_TO_EXT, file.mimetype)) {
      const error = new Error("Only JPEG, PNG, WebP, and GIF images are accepted");
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

// Single image upload middleware
export const uploadImage = [
  (req, res, next) => {
    upload.fields([{ name: "image", maxCount: 1 }, { name: "file", maxCount: 1 }])(req, res, (err) => {
      if (err) return next(err);
      const file = req.files?.image?.[0] || req.files?.file?.[0] || req.file;
      if (!file) return res.status(400).json({ message: "Select an image to upload" });
      if (!hasValidMagicBytes(file.path, file.mimetype)) {
        safeUnlink(file.path);
        return res.status(400).json({ message: "Uploaded file content does not match a valid image format" });
      }
      req.file = file;
      next();
    });
  },
  (req, res) => {
    const subfolder = req.uploadSubfolder || resolveUploadSubfolder(req);
    const filename = req.file.filename;
    const url = `/uploads/${subfolder}/${filename}`;
    res.status(201).json({
      filename,
      url,
      folder: subfolder,
    });
  },
];

// Multiple images upload middleware (up to 5 images)
export const uploadImages = [
  (req, res, next) => {
    upload.fields([{ name: "images", maxCount: 5 }, { name: "files", maxCount: 5 }])(req, res, (err) => {
      if (err) return next(err);
      const files = req.files?.images || req.files?.files || [];
      if (!files.length) return res.status(400).json({ message: "Select at least one image to upload" });
      const invalidFile = files.find((file) => !hasValidMagicBytes(file.path, file.mimetype));
      if (invalidFile) {
        for (const file of files) safeUnlink(file.path);
        return res.status(400).json({ message: "One or more uploaded files do not match a valid image format" });
      }
      req.filesList = files;
      next();
    });
  },
  (req, res) => {
    const subfolder = req.uploadSubfolder || resolveUploadSubfolder(req);
    const filenames = req.filesList.map((f) => f.filename);
    const urls = filenames.map((name) => `/uploads/${subfolder}/${name}`);
    res.status(201).json({
      filenames,
      urls,
      items: req.filesList.map((f) => ({
        filename: f.filename,
        url: `/uploads/${subfolder}/${f.filename}`,
      })),
      folder: subfolder,
    });
  },
];

// Video upload configuration for Ads Clips (Max 40 MB as requested)
const videoMulter = multer({
  storage,
  limits: { fileSize: 40 * 1024 * 1024 }, // 40 MB
  fileFilter(_req, file, callback) {
    if (!Object.prototype.hasOwnProperty.call(VIDEO_MIME_TO_EXT, file.mimetype)) {
      const error = new Error("Only MP4, WebM, and MOV video clips under 40 MB are accepted");
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  },
});

export const uploadVideo = [
  (req, res, next) => {
    videoMulter.fields([{ name: "video", maxCount: 1 }, { name: "file", maxCount: 1 }])(req, res, (err) => {
      if (err) return next(err);
      const file = req.files?.video?.[0] || req.files?.file?.[0] || req.file;
      if (!file) return res.status(400).json({ message: "Select a video under 40 MB to upload" });
      if (!hasValidMagicBytes(file.path, file.mimetype)) {
        safeUnlink(file.path);
        return res.status(400).json({ message: "Uploaded file content does not match a valid video format" });
      }
      req.file = file;
      next();
    });
  },
  (req, res) => {
    const subfolder = req.uploadSubfolder || resolveUploadSubfolder(req);
    const filename = req.file.filename;
    const url = `/uploads/${subfolder}/${filename}`;
    res.status(201).json({
      filename,
      url,
      size: req.file.size,
      folder: subfolder,
    });
  },
];

import Notification from "../models/Notification.js";
import { asyncHandler } from "../utils/asyncHandler.js";

function buildNotificationFilter(user) {
  const filter = { recipient: user.id };
  if (user.role === "admin") {
    filter.type = { $nin: ["order", "booking"] };
  }
  return filter;
}

export const listNotifications = asyncHandler(async (req, res) => {
  const items = await Notification.find(buildNotificationFilter(req.user)).sort({ createdAt: -1 }).limit(100);
  res.json({ items });
});
export const markNotificationRead = asyncHandler(async (req, res) => {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, ...buildNotificationFilter(req.user) },
    { readAt: new Date() },
    { new: true }
  );
  if (!item) return res.status(404).json({ message: "Notification not found" });
  req.app.get("io")?.to(`user:${req.user.id}`).emit("notification:read", { notificationId: String(item._id) });
  res.json({ item });
});
export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ ...buildNotificationFilter(req.user), readAt: null }, { $set: { readAt: new Date() } });
  req.app.get("io")?.to(`user:${req.user.id}`).emit("notification:read", { all: true });
  res.json({ ok: true });
});

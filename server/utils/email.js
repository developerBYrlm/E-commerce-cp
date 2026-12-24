import nodemailer from "nodemailer";

function getSmtpConfig() {
  const host = String(process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secureEnv = String(process.env.SMTP_SECURE || "").trim().toLowerCase();
  const secure = secureEnv === "true" || (!secureEnv && port === 465);
  const user = String(process.env.SMTP_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || process.env.SMTP_PASSWORD || "").trim();
  const fromName = String(process.env.MAIL_FROM_NAME || "LocalSphere").trim().replace(/^["']|["']$/g, "");
  const fromEmail = String(process.env.MAIL_FROM_EMAIL || process.env.SMTP_FROM || user).trim();

  return { host, port, secure, user, pass, fromName, fromEmail };
}

export function isEmailConfigured() {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass && cfg.fromEmail);
}

function createTransporter(cfg) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
  });
}

export async function verifySmtpConnection() {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return { ok: false, message: "SMTP credentials are not configured" };
  }
  const transport = createTransporter(cfg);
  await transport.verify();
  return { ok: true, host: cfg.host, port: cfg.port, user: cfg.user };
}

export async function sendAccountEmail({ to, subject, text, html }) {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass || !cfg.fromEmail) {
    return false;
  }
  const transport = createTransporter(cfg);
  const from = cfg.fromName ? `"${cfg.fromName}" <${cfg.fromEmail}>` : cfg.fromEmail;
  await transport.sendMail({
    from,
    to,
    subject,
    text,
    ...(html ? { html } : {}),
  });
  return true;
}

export async function sendOtpEmail({ to, recipientName = "User", otp, purposeLabel = "Password Verification", expiresMinutes = 2 }) {
  const brand = String(process.env.MAIL_FROM_NAME || "LocalSphere").trim().replace(/^["']|["']$/g, "");
  const subject = `${brand} — Your OTP Code: ${otp}`;
  const text = [
    `Hello ${recipientName},`,
    "",
    `Your one-time verification code (OTP) for ${purposeLabel} on ${brand} is:`,
    "",
    `    ${otp}`,
    "",
    `This code expires in ${expiresMinutes} minute${expiresMinutes === 1 ? "" : "s"}.`,
    "If you did not request this code, please ignore this email and keep your password safe.",
    "",
    `— ${brand} Security Team`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html>
  <body style="margin:0;padding:24px;background:#f5f7f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1b3d30;">
    <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #d5e2da;border-radius:18px;overflow:hidden;box-shadow:0 8px 24px rgba(27,61,48,0.08);">
      <div style="background:linear-gradient(125deg,#132c22 0%,#244d3d 100%);padding:20px 24px;color:#ffffff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#d2f36b;">${brand} Security</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;line-height:1.25;">${purposeLabel}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px;font-size:14px;line-height:1.5;">Hello <strong>${recipientName}</strong>,</p>
        <p style="margin:0 0 18px;font-size:13.5px;color:#475569;line-height:1.5;">Use the one-time password (OTP) below to complete your request. Do not share this code with anyone.</p>
        <div style="background:#f1f6f3;border:1.5px dashed #244d3d;border-radius:14px;padding:16px;text-align:center;margin:0 0 18px;">
          <span style="font-family:'Cascadia Code',Consolas,monospace;font-size:30px;font-weight:800;letter-spacing:0.28em;color:#132c22;">${otp}</span>
        </div>
        <p style="margin:0 0 10px;font-size:12.5px;color:#334155;">
          Expires in <strong>${expiresMinutes} minute${expiresMinutes === 1 ? "" : "s"}</strong>.
        </p>
        <p style="margin:0;font-size:11.5px;color:#64748b;line-height:1.5;">If you did not request this OTP, you can safely ignore this email.</p>
      </div>
      <div style="background:#f8faf9;border-top:1px solid #e2e8e4;padding:12px 24px;font-size:11px;color:#64748b;">
        Sent by ${brand} · Automated Security Verification
      </div>
    </div>
  </body>
</html>`;

  return sendAccountEmail({ to, subject, text, html });
}

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import {
  getJwtRefreshSecret,
  revokeToken,
  signTokens,
} from "../middleware/authMiddleware.js";
import {
  adminLoginLimiter,
  userLoginLimiter,
} from "../middleware/rateLimiter.js";

const getRateLimitMeta = (req) => {
  const limit =
    req.rateLimit?.limit ?? (Number(process.env.LOGIN_MAX_ATTEMPTS) || 3);
  const remaining =
    typeof req.rateLimit?.remaining === "number"
      ? Math.max(0, req.rateLimit.remaining)
      : limit;
  const resetTime = req.rateLimit?.resetTime
    ? new Date(req.rateLimit.resetTime).toISOString()
    : null;
  return { limit, attemptsRemaining: remaining, resetTime };
};

const validateEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());

const handlePortalLogin = async (req, res, expectedRole, limiter) => {
  const { email, password } = req.body || {};

  if (!email || !password) {
    const meta = getRateLimitMeta(req);
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Email and password are required.",
      ...meta,
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    const meta = getRateLimitMeta(req);
    return res.status(401).json({
      code: "INVALID_CREDENTIALS",
      message: `Invalid email or password. ${meta.attemptsRemaining} login attempt(s) remaining.`,
      ...meta,
    });
  }

  if (user.role !== expectedRole) {
    const meta = getRateLimitMeta(req);
    const portalHint =
      user.role === "admin"
        ? "This is an Admin account. Please sign in on the Admin Login page."
        : "This is a Student account. Please sign in on the User Login page.";
    return res.status(403).json({
      code: "WRONG_PORTAL",
      message: `${portalHint} (${meta.attemptsRemaining} attempt(s) remaining on this portal.)`,
      ...meta,
    });
  }

  const passwordMatches = await bcrypt.compare(
    String(password),
    user.passwordHash
  );
  if (!passwordMatches) {
    const meta = getRateLimitMeta(req);
    return res.status(401).json({
      code: "INVALID_CREDENTIALS",
      message:
        meta.attemptsRemaining > 0
          ? `Invalid email or password. ${meta.attemptsRemaining} login attempt(s) remaining.`
          : "Invalid email or password. Maximum attempts reached — next request will be temporarily locked.",
      ...meta,
    });
  }

  await limiter.resetForRequest(req);

  const safeUser = user.toJSON();
  const tokens = signTokens(safeUser);

  return res.json({
    message: `${expectedRole === "admin" ? "Admin" : "User"} login successful.`,
    user: safeUser,
    ...tokens,
  });
};

export const userLogin = (req, res) =>
  handlePortalLogin(req, res, "user", userLoginLimiter);

export const adminLogin = (req, res) =>
  handlePortalLogin(req, res, "admin", adminLoginLimiter);

export const userSignup = async (req, res) => {
  const { name, email, rollNumber, phone, password } = req.body || {};

  if (!name || !email || !rollNumber || !phone || !password) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Name, email, roll number, phone, and password are required.",
    });
  }

  if (!validateEmail(email)) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Please enter a valid email address.",
    });
  }

  if (!/^[0-9]{10}$/.test(String(phone).trim())) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Phone number must be exactly 10 digits.",
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Password must be at least 6 characters long.",
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    return res.status(409).json({
      code: "EMAIL_EXISTS",
      message: "An account with this email already exists.",
    });
  }

  const passwordHash = await bcrypt.hash(String(password), 10);
  const created = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    rollNumber: String(rollNumber).trim().toUpperCase(),
    phone: String(phone).trim(),
    role: "user",
    passwordHash,
  });

  const safeUser = created.toJSON();
  const tokens = signTokens(safeUser);

  return res.status(201).json({
    message: "Student account created successfully.",
    user: safeUser,
    ...tokens,
  });
};

export const adminSignup = async (req, res) => {
  const { name, email, department, adminCode, password } = req.body || {};
  const inviteCode = process.env.ADMIN_INVITE_CODE || "CAMPUS-ADMIN-2026";

  if (!name || !email || !adminCode || !password) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Name, email, admin invite code, and password are required.",
    });
  }

  if (!validateEmail(email)) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Please enter a valid official email address.",
    });
  }

  if (String(adminCode).trim() !== inviteCode) {
    return res.status(403).json({
      code: "INVALID_ADMIN_CODE",
      message: "Invalid Admin Invite Code. Contact canteen administration.",
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({
      code: "VALIDATION_ERROR",
      message: "Password must be at least 6 characters long.",
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    return res.status(409).json({
      code: "EMAIL_EXISTS",
      message: "An account with this email already exists.",
    });
  }

  const passwordHash = await bcrypt.hash(String(password), 10);
  const created = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    department: String(department || "Canteen Management").trim(),
    role: "admin",
    passwordHash,
  });

  const safeUser = created.toJSON();
  const tokens = signTokens(safeUser);

  return res.status(201).json({
    message: "Admin account created successfully.",
    user: safeUser,
    ...tokens,
  });
};

export const refreshSession = async (req, res) => {
  const { refreshToken } = req.body || {};

  if (!refreshToken) {
    return res.status(401).json({
      code: "MISSING_REFRESH_TOKEN",
      message: "Refresh token is required.",
    });
  }

  try {
    const decoded = jwt.verify(refreshToken, getJwtRefreshSecret());
    if (decoded.type !== "refresh") {
      return res.status(401).json({
        code: "INVALID_REFRESH_TOKEN",
        message: "Invalid refresh token type.",
      });
    }

    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({
        code: "USER_NOT_FOUND",
        message: "Account no longer exists.",
      });
    }

    const safeUser = user.toJSON();
    const tokens = signTokens(safeUser);
    return res.json({
      user: safeUser,
      ...tokens,
    });
  } catch {
    return res.status(401).json({
      code: "INVALID_REFRESH_TOKEN",
      message: "Refresh token is invalid or expired. Please log in again.",
    });
  }
};

export const getMe = async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    return res.status(404).json({
      code: "USER_NOT_FOUND",
      message: "User not found.",
    });
  }
  return res.json({
    user: user.toJSON(),
    tokenMeta: {
      role: req.user.role,
      issuedAt: req.user.iat
        ? new Date(req.user.iat * 1000).toISOString()
        : null,
      expiresAt: req.user.exp
        ? new Date(req.user.exp * 1000).toISOString()
        : null,
    },
  });
};

export const logout = (req, res) => {
  const authHeader = req.headers.authorization || "";
  const [, token] = authHeader.split(" ");
  if (token) {
    revokeToken(token);
  }
  return res.json({ message: "Logged out successfully." });
};

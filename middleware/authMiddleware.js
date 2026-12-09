import jwt from "jsonwebtoken";

const revokedTokens = new Set();

export const getJwtSecret = () =>
  process.env.JWT_SECRET || "campusbites-dev-jwt-secret-change-in-prod";

export const getJwtRefreshSecret = () =>
  process.env.JWT_REFRESH_SECRET ||
  "campusbites-dev-refresh-secret-change-in-prod";

export const revokeToken = (token) => {
  if (token) {
    revokedTokens.add(token);
  }
};

export const signTokens = (user) => {
  const expiresIn = process.env.JWT_EXPIRES_IN || "1h";
  const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || "7d";

  const payload = {
    sub: user.id,
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    rollNumber: user.rollNumber || null,
    phone: user.phone || null,
    department: user.department || null,
  };

  const accessToken = jwt.sign(payload, getJwtSecret(), { expiresIn });
  const refreshToken = jwt.sign(
    { sub: user.id, id: user.id, role: user.role, type: "refresh" },
    getJwtRefreshSecret(),
    { expiresIn: refreshExpiresIn }
  );

  return { accessToken, refreshToken, expiresIn };
};

export const protect = (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const [scheme, token] = authHeader.split(" ");

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      code: "MISSING_TOKEN",
      message: "Authentication required. Please log in to continue.",
    });
  }

  if (revokedTokens.has(token)) {
    return res.status(401).json({
      code: "REVOKED_TOKEN",
      message: "Session has been logged out. Please log in again.",
    });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    req.user = decoded;
    req.token = token;
    return next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({
        code: "TOKEN_EXPIRED",
        message: "Your session has expired. Please refresh or log in again.",
      });
    }
    return res.status(401).json({
      code: "INVALID_TOKEN",
      message: "Invalid authentication token.",
    });
  }
};

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        code: "FORBIDDEN_ROLE",
        message: `Access denied. Required role: ${allowedRoles.join(" or ")}.`,
      });
    }
    return next();
  };
};

import rateLimit, { MemoryStore, ipKeyGenerator } from "express-rate-limit";

/**
 * Creates a 3-attempt login rate limiter per portal ("user" or "admin").
 * Successful logins do not count toward the limit and reset the counter.
 */
export const createLoginRateLimiter = (portalName) => {
  const maxAttempts = Number(process.env.LOGIN_MAX_ATTEMPTS) || 3;
  const windowMs = Number(process.env.LOGIN_WINDOW_MS) || 5 * 60 * 1000;
  const store = new MemoryStore();

  const limiter = rateLimit({
    windowMs,
    limit: maxAttempts,
    store,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => `${portalName}:${ipKeyGenerator(req.ip || "127.0.0.1")}`,
    handler: (req, res) => {
      const resetTime = req.rateLimit?.resetTime
        ? new Date(req.rateLimit.resetTime).getTime()
        : Date.now() + windowMs;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((resetTime - Date.now()) / 1000)
      );

      res.status(429).json({
        code: "RATE_LIMITED",
        portal: portalName,
        limit: maxAttempts,
        attemptsRemaining: 0,
        retryAfterSeconds,
        lockedUntil: new Date(resetTime).toISOString(),
        message: `Too many failed ${portalName} login attempts (max ${maxAttempts}). Please try again in ${retryAfterSeconds} seconds.`,
      });
    },
  });

  limiter.resetForRequest = async (req) => {
    const key = `${portalName}:${ipKeyGenerator(req.ip || "127.0.0.1")}`;
    await store.resetKey(key);
  };

  return limiter;
};

export const userLoginLimiter = createLoginRateLimiter("user");
export const adminLoginLimiter = createLoginRateLimiter("admin");

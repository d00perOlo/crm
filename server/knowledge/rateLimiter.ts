import type { NextFunction, Request, Response } from 'express';

export interface RateLimiterOptions {
  name: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const actorKey =
      (req as Request & { knowledgeUser?: { id?: string } }).knowledgeUser?.id ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const bucketKey = `${options.name}:${actorKey}`;

    const timestamps = (buckets.get(bucketKey) || []).filter((ts) => ts > cutoff);
    if (timestamps.length >= options.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.status(429).json({
        error:
          options.message ||
          `Przekroczono limit zapytań (${options.maxRequests} / ${Math.round(options.windowMs / 1000)}s). Spróbuj ponownie za ${retryAfterSec}s.`,
      });
      return;
    }

    timestamps.push(now);
    buckets.set(bucketKey, timestamps);

    // Occasional cleanup of stale buckets to keep memory bounded
    if (buckets.size > 2000) {
      for (const [key, list] of buckets.entries()) {
        if (list.every((ts) => ts <= cutoff)) {
          buckets.delete(key);
        }
      }
    }

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - timestamps.length)));
    next();
  };
}

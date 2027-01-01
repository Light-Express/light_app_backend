import { z } from 'zod';

const developmentJwtSecret =
  'development-only-secret-change-before-deploy-please';
const developmentEncryptionKey =
  'development-only-encryption-key-change-before-deploy';

const duration = z
  .string()
  .regex(/^\d+[smhd]$/, 'Use a duration such as 900s, 15m, 1h or 30d');

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: 'Use a postgresql://user:password@host/database connection string',
});

/** TLS is controlled by the connection string; these modes verify the server. */
const requiresTls = (url: string) =>
  ['require', 'verify-full'].includes(
    new URL(url).searchParams.get('sslmode') ?? '',
  );

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    // HTTP
    /** Comma-separated browser origins (Light Admin, public tracking page). The mobile apps do not need CORS. */
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    /** Number of reverse proxies in front of the app, so client IPs are read correctly. */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Requests allowed per IP per 15 minutes. Nigerian mobile networks put many users behind one IP. */
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(1000),

    // Database (Neon PostgreSQL)
    /** Used by the running app. On Neon, the pooled connection string (host contains `-pooler`). */
    DATABASE_URL: postgresUrl,
    /** Used by migrations. On Neon, the direct string. Falls back to DATABASE_URL. */
    DATABASE_DIRECT_URL: postgresUrl.or(z.literal('')).default(''),
    DB_POOL_SIZE: z.coerce.number().int().positive().default(10),

    // Auth
    JWT_SECRET: z.string().min(32).default(developmentJwtSecret),
    JWT_ACCESS_TTL: duration.default('15m'),
    /** A session ends after this many days without a refresh. */
    REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
    /** Encrypts stored secrets the app must read back (delivery codes). Changing it makes them unreadable. */
    DATA_ENCRYPTION_KEY: z.string().min(32).default(developmentEncryptionKey),

    // Email through ZeptoMail's HTTPS API (never SMTP). With no key, messages are printed in the
    // development log instead. Required in production.
    ZEPTO_API_KEY: z.string().default(''),
    ZEPTOMAIL_API_URL: z
      .url({ protocol: /^https$/ })
      .default('https://cpaas.zoho.com/v1.1/email'),
    /** The From address on every email. Must be on the domain verified in ZeptoMail. */
    ZEPTO_NO_REPLY_EMAIL_FROM: z.email().or(z.literal('')).default(''),
    /** Where replies go (support). Optional. */
    // Where customers reach support: named in every email and used as its Reply-To.
    SUPPORT_EMAIL: z.email(),
    MAIL_FROM_NAME: z.string().min(1).default('Light Express'),

    // TEMPORARY: return OTP codes in the `X-Dev-Otp` header (for the app to show) instead of needing email.
    // Insecure: anyone can read any account's code. Turn off before real users sign up.
    DEV_EXPOSE_OTP: z
      .enum(['true', 'false', ''])
      .optional()
      .transform((value) => value === 'true'),

    // API docs at /docs. Defaults to on, except in production.
    SWAGGER_ENABLED: z
      .enum(['true', 'false', ''])
      .optional()
      .transform((value) => (value ? value === 'true' : undefined)),

    // Upstash Redis (REST), used for caching. Without both, caching is off outside production.
    UPSTASH_REDIS_REST_URL: z
      .url({ protocol: /^https$/, error: 'Use the https:// REST URL' })
      .or(z.literal(''))
      .default(''),
    UPSTASH_REDIS_REST_TOKEN: z.string().default(''),
    // Redis over TCP for the BullMQ queues (emails, invoices). Required everywhere: every email
    // goes through a queue. With Upstash it is the rediss:// URL on the database's Details page.
    REDIS_URL: z.url({
      protocol: /^rediss?$/,
      error:
        'REDIS_URL must be a redis:// or rediss:// URL (the queues need it)',
    }),

    // Address search and reverse geocoding. Without a key, a built-in list of Uyo places is used.
    MAPTILER_API_KEY: z.string().default(''),
    // Free fallback geocoder, asked when MapTiler finds nothing. Set to '' to turn it off.
    PHOTON_URL: z.string().default('https://photon.komoot.io'),

    // Road routes and driving distances (openrouteservice.org, free key). Without a key, routes are
    // straight-line estimates.
    ORS_API_KEY: z.string().default(''),
    ORS_URL: z.string().default('https://api.heigit.org/openrouteservice'),

    // Paystack. Without a secret key, a fake Paystack approves every payment (development and tests).
    PAYSTACK_SECRET_KEY: z.string().default(''),
    PAYSTACK_PUBLIC_KEY: z.string().default(''),

    // Background jobs (rider dispatch, unpaid orders, payment checks). The e2e tests turn them off
    // and run each job by hand.
    JOBS_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),

    // Saved cards. Off for now: `saveCard` from the app is ignored and no card is kept. Cards saved
    // before stay usable until removed.
    SAVE_CARDS_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),

    // The invoice safety net only looks at payments made from this moment (ISO 8601, e.g.
    // 2027-01-15T00:00:00Z), so payments from before invoices existed (and old test payments)
    // are never invoiced. Empty turns the safety net off.
    INVOICES_SINCE: z.iso
      .datetime({ offset: true })
      .or(z.literal(''))
      .default('')
      .transform((value) => (value ? new Date(value) : null)),
  })
  .superRefine((env, context) => {
    if (env.ZEPTO_API_KEY && !env.ZEPTO_NO_REPLY_EMAIL_FROM) {
      context.addIssue({
        code: 'custom',
        path: ['ZEPTO_NO_REPLY_EMAIL_FROM'],
        message:
          'ZEPTO_NO_REPLY_EMAIL_FROM is required with ZEPTO_API_KEY (the From address)',
      });
    }
    // Required everywhere but tests: without a key a fake Paystack would approve every payment.
    // Development and staging use Paystack's test keys (sk_test_… / pk_test_…).
    if (
      env.NODE_ENV !== 'test' &&
      (!env.PAYSTACK_SECRET_KEY || !env.PAYSTACK_PUBLIC_KEY)
    ) {
      context.addIssue({
        code: 'custom',
        path: ['PAYSTACK_SECRET_KEY'],
        message:
          'PAYSTACK_SECRET_KEY and PAYSTACK_PUBLIC_KEY are required (use the sk_test_/pk_test_ keys outside production; only NODE_ENV=test may run without them)',
      });
    }
    if (env.NODE_ENV !== 'production') return;
    if (!requiresTls(env.DATABASE_URL)) {
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'Production database connections must use sslmode=require',
      });
    }
    if (env.JWT_SECRET === developmentJwtSecret) {
      context.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'A production JWT_SECRET must be explicitly configured',
      });
    }
    if (env.DATA_ENCRYPTION_KEY === developmentEncryptionKey) {
      context.addIssue({
        code: 'custom',
        path: ['DATA_ENCRYPTION_KEY'],
        message:
          'A production DATA_ENCRYPTION_KEY must be explicitly configured',
      });
    }
    if (!env.ZEPTO_API_KEY && !env.DEV_EXPOSE_OTP) {
      context.addIssue({
        code: 'custom',
        path: ['ZEPTO_API_KEY'],
        message:
          'ZEPTO_API_KEY is required in production (sign-up codes are emailed)',
      });
    }
    if (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN) {
      context.addIssue({
        code: 'custom',
        path: ['UPSTASH_REDIS_REST_URL'],
        message:
          'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production',
      });
    }
    if (!env.MAPTILER_API_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['MAPTILER_API_KEY'],
        message: 'MAPTILER_API_KEY is required in production (address search)',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Swagger UI is served unless switched off; in production it must be switched on explicitly. */
export const swaggerEnabled = (
  env: Pick<Env, 'NODE_ENV' | 'SWAGGER_ENABLED'>,
) => env.SWAGGER_ENABLED ?? env.NODE_ENV !== 'production';

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  return result.data;
}

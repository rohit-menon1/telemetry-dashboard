import { z } from 'zod';

export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  port: number;
  seed: boolean;
}

const envSchema = z.object({
  PORT: z
    .string()
    .regex(/^\d+$/, 'PORT must be a whole number')
    .default('3000')
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535)),
  SEED: z.enum(['true', 'false'], { error: 'SEED must be true or false' }).default('false'),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => i.message).join('; ');
    throw new Error(`Invalid configuration: ${problems}`);
  }
  return { port: result.data.PORT, seed: result.data.SEED === 'true' };
}

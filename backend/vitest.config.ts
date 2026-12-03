import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      FRONTEND_URL: 'http://localhost:5173',
      SMS_PROVIDER: 'mock',
      JWT_SECRET: 'test-only-jwt-secret-not-for-real-use-0000000000',
      OTP_SECRET: 'test-only-otp-secret-not-for-real-use-0000000000',
    },
  },
});

import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 15000,
    env: {
      JWT_SECRET: process.env.JWT_SECRET ?? "a".repeat(32),
      DB_HOST: process.env.DB_HOST ?? "127.0.0.1",
      DB_PORT: process.env.DB_PORT ?? "3306",
      DB_NAME: process.env.DB_NAME ?? "court_booking",
      DB_USER: process.env.DB_USER ?? "root",
      DB_PASSWORD: process.env.DB_PASSWORD ?? "root",
    },
  },
});

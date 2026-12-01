// Runs the URL checks and the provisioning safety checks. It does not load
// .env.test and does not open a database connection.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/test-database-url.test.ts", "tests/provision-attendance-acceptance.test.ts"],
    fileParallelism: false,
    maxWorkers: 1,
  },
});

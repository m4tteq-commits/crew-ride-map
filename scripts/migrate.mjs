import { spawn } from "node:child_process";

const isWindows = process.platform === "win32";

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      shell: isWindows,
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code ?? "unknown"}`));
    });
  });
}

if (!process.env.LOVABLE_DB_MIGRATION_URL) {
  console.error("Set LOVABLE_DB_MIGRATION_URL before running database migrations.");
  process.exitCode = 1;
} else {
  try {
    console.log("Applying the Supabase bootstrap migrations...");
    await run("supabase", ["db", "push"]);
    console.log("Applying the Drizzle migrations...");
    await run("npx", ["drizzle-kit", "migrate"]);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

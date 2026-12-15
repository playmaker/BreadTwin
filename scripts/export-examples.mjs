import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

const root = process.cwd();
const outDir = join(root, "examples");
mkdirSync(outDir, { recursive: true });

const server = await createServer({
  root,
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

try {
  const { listTestCircuits } = await server.ssrLoadModule(
    "/src/domain/plugins/registry.ts",
  );
  const { serializeProject, parseProjectJson } = await server.ssrLoadModule(
    "/src/domain/schema/projectSchema.ts",
  );

  let count = 0;
  for (const tc of listTestCircuits()) {
    const json = serializeProject(tc.document);
    const verify = parseProjectJson(json);
    if (!verify.ok) {
      throw new Error(`Failed round-trip check on ${tc.id}: ${verify.error}`);
    }
    const safeName = `${tc.id}-${tc.name.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]+/g, "_")}.breadtwin.json`;
    writeFileSync(join(outDir, safeName), json, "utf8");
    count += 1;
  }

  console.log(`Generated and verified ${count} sample .breadtwin.json files in examples/`);
} finally {
  await server.close();
}

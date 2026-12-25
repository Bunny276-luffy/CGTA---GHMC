import { getRepository } from "../src/backend/lib/db";

async function main() {
  console.log("Stage 1 governance smoke test");
  const repo = getRepository();
  await repo.setupDatabase();
  console.log("DB OK");
  console.log("PASS");
}

main().catch((e) => { console.error(e); process.exit(1); });

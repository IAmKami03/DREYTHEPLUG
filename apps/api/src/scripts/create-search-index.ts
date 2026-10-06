/**
 * Creates (or updates) the Atlas Search index used when SEARCH_MODE=atlas.
 *
 *   npm run search:index -w @dtp/api
 *
 * Some Atlas tiers don't allow managing search indexes from a driver. If this
 * fails, create it in the Atlas UI: Database → Search → Create Search Index →
 * JSON editor, collection "products", and paste the "definition" object from
 * src/modules/catalog/atlas-search-index.json (index name "products").
 */
import { readFile } from "node:fs/promises";
import { env } from "../config/env.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { ProductModel } from "../modules/catalog/product.model.js";

const spec = JSON.parse(
  await readFile(new URL("../modules/catalog/atlas-search-index.json", import.meta.url), "utf8"),
) as { name: string; definition: Record<string, unknown> };

if (!env.MONGO_URI) throw new Error("MONGO_URI is not set");
await connectDB(env.MONGO_URI);
const collection = ProductModel.collection;
const name = env.ATLAS_SEARCH_INDEX;

try {
  const existing = await collection.listSearchIndexes(name).toArray();
  if (existing.length) {
    await collection.updateSearchIndex(name, spec.definition);
    console.warn(`Updated Atlas Search index "${name}". It may take a minute to rebuild.`);
  } else {
    await collection.createSearchIndex({ name, definition: spec.definition });
    console.warn(`Created Atlas Search index "${name}". It may take a minute to build.`);
  }
  console.warn("Then set SEARCH_MODE=atlas in the API environment.");
} catch (err) {
  console.error(`Could not manage the search index from here: ${(err as Error).message}`);
  console.error(
    "Create it in the Atlas UI instead; see the instructions at the top of this script.",
  );
  process.exitCode = 1;
} finally {
  await disconnectDB();
}

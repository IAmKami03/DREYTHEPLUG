import type { PipelineStage } from "mongoose";
import { env } from "../../config/env.js";

/**
 * Two search back-ends behind one interface:
 *  - "atlas": MongoDB Atlas Search ($search) — fuzzy, typo-tolerant, autocomplete.
 *    Index definition: ./atlas-search-index.json (create it in the Atlas UI or with
 *    `npm run search:index -w @dtp/api`).
 *  - "text": the built-in $text index — exact words only, used for local dev and tests.
 */
export type SearchMode = "atlas" | "text";

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** First stages of a pipeline that restricts to documents matching `q`. */
export function searchStages(q: string, mode: SearchMode = env.SEARCH_MODE): PipelineStage[] {
  if (mode === "atlas") {
    return [
      {
        $search: {
          index: env.ATLAS_SEARCH_INDEX,
          compound: {
            should: [
              {
                autocomplete: {
                  query: q,
                  path: "name",
                  fuzzy: { maxEdits: 1, prefixLength: 1 },
                  score: { boost: { value: 3 } },
                },
              },
              {
                text: {
                  query: q,
                  path: ["name", "brandName", "categoryName", "tags", "shortDescription"],
                  fuzzy: { maxEdits: 1 },
                },
              },
            ],
            minimumShouldMatch: 1,
          },
        },
      } as PipelineStage,
      { $addFields: { score: { $meta: "searchScore" } } },
    ];
  }
  return [{ $match: { $text: { $search: q } } }, { $addFields: { score: { $meta: "textScore" } } }];
}

/** Autocomplete stages for the search box (prefix matching as the user types). */
export function suggestStages(q: string, mode: SearchMode = env.SEARCH_MODE): PipelineStage[] {
  if (mode === "atlas") {
    return [
      {
        $search: {
          index: env.ATLAS_SEARCH_INDEX,
          autocomplete: { query: q, path: "name", fuzzy: { maxEdits: 1, prefixLength: 1 } },
        },
      } as PipelineStage,
    ];
  }
  // Word-start match on name or brand; fine for a catalogue of a few thousand products.
  const re = new RegExp(`(^|\\s)${escapeRegex(q)}`, "i");
  return [{ $match: { $or: [{ name: re }, { brandName: re }] } }];
}

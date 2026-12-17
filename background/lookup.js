import { getExplanationFields } from "../data/fields.js";
import { cachedLookup, cacheLookup, settingsKey } from "../data/lookup-cache.js";
import { readLookupSettings } from "../data/settings.js";
import { findOtherContexts, findSavedLookup } from "../data/words.js";
import { queryDeepSeek } from "./deepseek.js";
import { hasValidSelection, maxContextLength } from "./source.js";

const inFlight = new Map();

async function lookup(context, url, refresh) {
  const saved = await findSavedLookup(context, url);
  if (!refresh && saved) return saved;

  const settings = await readLookupSettings();
  const fields = getExplanationFields(settings);
  if (!fields.length) return { status: "no_explanation_fields" };
  const profile = await settingsKey(fields, settings.additionalPrompt);
  if (!refresh) {
    const cached = await cachedLookup(context, profile).catch(() => null);
    if (cached) return cached;
  }

  const result = await queryDeepSeek(context, fields, settings.additionalPrompt);
  if (result.status !== "success") return result;
  if (saved?.savedId) return { ...result, savedId: saved.savedId, refreshed: true };
  // A full or unavailable cache must not hide a successful answer.
  await cacheLookup(context, profile, result).catch(() => {});
  return result;
}

export async function lookupSentence({ context, sourceUrl, refresh }, senderUrl) {
  if (!hasValidSelection(context)) return { status: "invalid_selection" };
  if (context.contextText.length > maxContextLength) return { status: "selection_too_long" };

  const page = new URL(sourceUrl ?? senderUrl);
  if (page.origin !== new URL(senderUrl).origin) return { status: "invalid_selection" };
  // Collapse double clicks while a lookup for the very same selection is pending.
  const key = JSON.stringify([context, page.href, refresh === true]);
  if (inFlight.has(key)) return inFlight.get(key);
  const pending = lookup(context, page.href, refresh === true).then(async result => {
    // History is local and read fresh, including on cache hits and offline lookups.
    const history = await findOtherContexts(context, result).catch(() => null);
    return history ? { ...result, history } : result;
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
}

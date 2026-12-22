import { pseudonymize } from "./pseudonymize";
import { FILTER_MODES, type FilterMode, type FilterRequest, type PrivacySpan } from "./types";

export function normalizeApiBaseUrl(value: string): string {
  // Trim trailing slashes with a plain scan (a /\/+$/ regex backtracks on long slash runs).
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47 /* "/" */) end--;
  return value.slice(0, end);
}

export function isFilterMode(value: unknown): value is FilterMode {
  return typeof value === "string" && FILTER_MODES.includes(value as FilterMode);
}

export function validateFilterRequest(value: unknown): string | null {
  if (!value || typeof value !== "object") {
    return "Request body must be a JSON object.";
  }

  const request = value as Partial<FilterRequest>;

  if (typeof request.text !== "string" || request.text.trim().length === 0) {
    return "Enter text before running the privacy filter.";
  }

  if (request.text.length > 50_000) {
    return "Text must be 50,000 characters or fewer.";
  }

  if (!isFilterMode(request.mode)) {
    return "Choose a supported filter mode.";
  }

  if (typeof request.mask_token !== "string" || request.mask_token.trim().length === 0) {
    return "Mask token cannot be blank.";
  }

  if (typeof request.include_spans !== "boolean") {
    return "include_spans must be a boolean.";
  }

  return null;
}

export function spanKey(span: PrivacySpan): string {
  return `${span.label}-${span.start}-${span.end}-${span.score}`;
}

/**
 * Apply a redaction mode to text. Mirrors the Python `apply_redaction` helper so
 * the browser and server runtimes produce byte-identical output for the same
 * spans. Spans are expected to already be normalized (non-overlapping, sorted).
 * Call `pseudonymize` directly when you need the mapping to restore the text.
 */
export function applyRedaction(
  text: string,
  spans: readonly PrivacySpan[],
  mode: FilterMode,
  maskToken: string
): [string, PrivacySpan[]] {
  if (mode === "pseudonymize") {
    return [pseudonymize(text, spans).text, [...spans]];
  }

  const pieces: string[] = [];
  let cursor = 0;

  for (const span of spans) {
    pieces.push(text.slice(cursor, span.start));

    if (mode === "remove") {
      pieces.push("");
    } else if (mode === "annotate") {
      pieces.push(`[${span.label}:${text.slice(span.start, span.end)}]`);
    } else {
      pieces.push(maskToken);
    }

    cursor = span.end;
  }

  pieces.push(text.slice(cursor));
  return [pieces.join(""), [...spans]];
}

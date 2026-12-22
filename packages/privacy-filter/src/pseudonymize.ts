import type { PlaceholderMapping, PrivacySpan } from "./types";

/** Short type name used inside a placeholder, per model label. */
const PLACEHOLDER_TYPES: Readonly<Record<string, string>> = {
  account_number: "ACCOUNT",
  private_address: "ADDRESS",
  private_date: "DATE",
  private_email: "EMAIL",
  private_person: "PERSON",
  private_phone: "PHONE",
  private_url: "URL",
  secret: "SECRET"
};

const TYPES = Object.values(PLACEHOLDER_TYPES).join("|");
const ANY_CASE_TYPES = Object.values(PLACEHOLDER_TYPES)
  .map((type) => type.replace(/[A-Z]/g, (letter) => `[${letter}${letter.toLowerCase()}]`))
  .join("|");

/** `_`, `-` or a space, or an underscore that Markdown escaped. */
const SEPARATOR = String.raw`(?:\\?_|[ -])`;

/**
 * The spellings of `<PERSON_1>` an AI tends to answer with. Inside angle
 * brackets (plain, Markdown-escaped or HTML-escaped) any case and separator
 * counts. Without brackets it has to look deliberate: `PERSON 1` or `person_1`,
 * because "person 1" can be ordinary prose.
 */
const PLACEHOLDER_PATTERN = [
  String.raw`<(${ANY_CASE_TYPES})${SEPARATOR}([0-9]+)>`,
  String.raw`\\<(${ANY_CASE_TYPES})${SEPARATOR}([0-9]+)\\>`,
  String.raw`&lt;(${ANY_CASE_TYPES})${SEPARATOR}([0-9]+)&gt;`,
  String.raw`(?<![A-Za-z0-9_])(${TYPES})${SEPARATOR}([0-9]+)(?![A-Za-z0-9_])`,
  String.raw`(?<![A-Za-z0-9_])(${ANY_CASE_TYPES})\\?_([0-9]+)(?![A-Za-z0-9_])`
].join("|");

/** Looser than the pattern above, so every number it could match is avoided. */
const RESERVED_PATTERN = `(${ANY_CASE_TYPES})${SEPARATOR}([0-9]+)`;

export type PlaceholderSegment = {
  text: string;
  /** Set when this piece is a placeholder from the mapping. */
  placeholder?: string;
};

/**
 * Replace each span with a typed, numbered placeholder such as `<PERSON_1>`.
 * The same value with the same label always gets the same placeholder. Numbers
 * that the text already uses are skipped. Mirrors the Python `pseudonymize`
 * helper. Spans are expected to be normalized (non-overlapping, sorted).
 *
 * The mapping holds the real values: keep it, and never send it along.
 */
export function pseudonymize(
  text: string,
  spans: readonly PrivacySpan[]
): { text: string; mapping: PlaceholderMapping } {
  const replacements: { start: number; end: number; type: string }[] = [];
  const reserved = new Set<string>();
  let cursor = 0;

  const reserve = (gap: string) => {
    for (const match of gap.matchAll(new RegExp(RESERVED_PATTERN, "g"))) {
      reserved.add(`<${match[1].toUpperCase()}_${match[2]}>`);
    }
  };

  for (const span of spans) {
    // Whitespace at the edges is not part of the name.
    const value = text.slice(span.start, span.end);
    const start = span.start + (/^[ \t\r\n]*/.exec(value)?.[0].length ?? 0);
    let end = span.end;
    while (end > start && " \t\r\n".includes(text[end - 1])) end--;
    const type = PLACEHOLDER_TYPES[span.label];
    if (!type || end <= start) {
      continue;
    }
    reserve(text.slice(cursor, start));
    replacements.push({ start, end, type });
    cursor = end;
  }
  reserve(text.slice(cursor));

  const mapping: PlaceholderMapping = {};
  const placeholders = new Map<string, string>();
  const counters = new Map<string, number>();
  const pieces: string[] = [];
  cursor = 0;

  for (const { start, end, type } of replacements) {
    const value = text.slice(start, end);
    const key = `${type}:${value}`;
    let placeholder = placeholders.get(key);
    if (!placeholder) {
      let number = counters.get(type) ?? 0;
      do {
        number += 1;
        placeholder = `<${type}_${number}>`;
      } while (reserved.has(placeholder));
      counters.set(type, number);
      placeholders.set(key, placeholder);
      mapping[placeholder] = value;
    }
    pieces.push(text.slice(cursor, start), placeholder);
    cursor = end;
  }

  pieces.push(text.slice(cursor));
  return { text: pieces.join(""), mapping };
}

/** Split text at the placeholders the mapping knows. Unknown ones stay text. */
export function splitPlaceholders(
  text: string,
  mapping: Readonly<PlaceholderMapping>
): PlaceholderSegment[] {
  const segments: PlaceholderSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(new RegExp(PLACEHOLDER_PATTERN, "g"))) {
    const [type, number] = match.slice(1).filter((group) => group !== undefined);
    const placeholder = `<${type.toUpperCase()}_${number}>`;
    if (!Object.hasOwn(mapping, placeholder)) {
      continue;
    }
    if (match.index > cursor) {
      segments.push({ text: text.slice(cursor, match.index) });
    }
    segments.push({ text: match[0], placeholder });
    cursor = match.index + match[0].length;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

/**
 * Put the real values back into text that uses the placeholders, for example
 * an AI's answer. Runs in one pass, so a restored value is never read as a
 * placeholder itself. Mirrors the Python `restore` helper.
 */
export function restore(text: string, mapping: Readonly<PlaceholderMapping>): string {
  return splitPlaceholders(text, mapping)
    .map((segment) => (segment.placeholder ? mapping[segment.placeholder] : segment.text))
    .join("");
}

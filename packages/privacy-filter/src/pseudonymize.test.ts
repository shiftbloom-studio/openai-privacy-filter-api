import { describe, expect, it } from "vitest";

import { pseudonymize, restore } from "./pseudonymize";
import type { PrivacySpan } from "./types";

function spansOf(text: string, found: [value: string, label: string][]): PrivacySpan[] {
  let cursor = 0;
  return found.map(([value, label]) => {
    const start = text.indexOf(value, cursor);
    cursor = start + value.length;
    return { label, start, end: cursor, text: value, score: 1 };
  });
}

describe("pseudonymize and restore", () => {
  it("gives the same value the same placeholder and round-trips the text", () => {
    const text = "Alice Smith met Bob. Alice Smith wrote to alice@example.com.";
    const result = pseudonymize(
      text,
      spansOf(text, [
        ["Alice Smith", "private_person"],
        ["Bob", "private_person"],
        ["Alice Smith", "private_person"],
        ["alice@example.com", "private_email"]
      ])
    );

    expect(result.text).toBe("<PERSON_1> met <PERSON_2>. <PERSON_1> wrote to <EMAIL_1>.");
    expect(result.mapping).toEqual({
      "<PERSON_1>": "Alice Smith",
      "<PERSON_2>": "Bob",
      "<EMAIL_1>": "alice@example.com"
    });
    expect(restore(result.text, result.mapping)).toBe(text);
  });

  it.each([
    "<PERSON_1>",
    "<Person_1>",
    "<person 1>",
    "<PERSON-1>",
    "PERSON 1",
    "PERSON_1",
    "person_1",
    String.raw`<PERSON\_1>`,
    String.raw`\<PERSON\_1\>`,
    "&lt;PERSON_1&gt;"
  ])("accepts %s in an answer", (variant) => {
    expect(restore(`Dear ${variant}, hello.`, { "<PERSON_1>": "Alice" })).toBe("Dear Alice, hello.");
  });

  it("leaves prose, longer numbers and unknown placeholders alone", () => {
    const answer = "Give each person 1 ticket. <PERSON_12> and <PERSON_2> wait.";
    expect(restore(answer, { "<PERSON_1>": "Alice" })).toBe(answer);
  });

  it("skips numbers the text already uses", () => {
    const text = "The template says <Person_1> and PERSON 2. Alice filled it in.";
    const result = pseudonymize(text, spansOf(text, [["Alice", "private_person"]]));

    expect(result.mapping).toEqual({ "<PERSON_3>": "Alice" });
    expect(restore(result.text, result.mapping)).toBe(text);
  });

  it("round-trips when a value sits directly against placeholder-like text", () => {
    for (const text of ["AlicePERSON_1", "PERSON_1Alice", String.raw`C:\Users\Alice\PERSON_1`]) {
      const result = pseudonymize(text, spansOf(text, [["Alice", "private_person"]]));
      expect(result.text).not.toContain("Alice");
      expect(restore(result.text, result.mapping)).toBe(text);
    }
  });

  it("does not read a restored value as a placeholder or a replacement pattern", () => {
    const mapping = { "<PERSON_1>": "<PERSON_2> $&", "<PERSON_2>": "Bob" };
    expect(restore("<PERSON_1>", mapping)).toBe("<PERSON_2> $&");
  });
});

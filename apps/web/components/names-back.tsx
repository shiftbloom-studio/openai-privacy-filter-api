"use client";

import { ReactNode, useState } from "react";

import {
  type PlaceholderMapping,
  restore,
  splitPlaceholders
} from "@shiftbloom-studio/privacy-filter";

export function CopyButton({ text, label }: { text: string; label: string }): ReactNode {
  const [outcome, setOutcome] = useState<{ text: string; message: string } | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setOutcome({ text, message: "Copied." });
    } catch {
      setOutcome({ text, message: "Your browser blocked copying. Select the text instead." });
    }
  }

  return (
    <div className="copy-row">
      <button className="ghost-button" type="button" onClick={() => void copy()}>
        {label}
      </button>
      <span role="status">{outcome?.text === text ? outcome.message : null}</span>
    </div>
  );
}

/** Mark every known placeholder, showing either itself or the value behind it. */
export function MarkedPlaceholders({
  text,
  mapping,
  show
}: {
  text: string;
  mapping: PlaceholderMapping;
  show: "placeholder" | "value";
}): ReactNode {
  return splitPlaceholders(text, mapping).map((segment, index) =>
    segment.placeholder ? (
      <mark
        key={index}
        title={show === "value" ? segment.placeholder : mapping[segment.placeholder]}
      >
        {show === "value" ? mapping[segment.placeholder] : segment.text}
      </mark>
    ) : (
      segment.text
    )
  );
}

function sampleAnswer(mapping: PlaceholderMapping): string {
  const placeholders = Object.keys(mapping);
  const first = placeholders.find((item) => item.startsWith("<PERSON_")) ?? placeholders[0];
  const second = placeholders.find((item) => item !== first);
  return `Here is a short summary: the message is about ${first}.${
    second ? ` It also mentions ${second}.` : ""
  }`;
}

/** Takes an AI's answer and puts the real values back, all inside this tab. */
export function NamesBack({ mapping }: { mapping: PlaceholderMapping }): ReactNode {
  const [answer, setAnswer] = useState("");
  const hasPlaceholder = splitPlaceholders(answer, mapping).some((segment) => segment.placeholder);

  return (
    <div className="panel names-back">
      <div className="panel-title">
        <span>03</span>
        <h3>Names back in</h3>
      </div>
      <div className="names-back-grid">
        <div>
          <label htmlFor="ai-answer">The AI&apos;s answer</label>
          <textarea
            id="ai-answer"
            aria-describedby="ai-answer-note"
            value={answer}
            onChange={(event) => setAnswer(event.target.value)}
          />
          <button
            className="ghost-button"
            type="button"
            onClick={() => setAnswer(sampleAnswer(mapping))}
          >
            Try a made-up answer
          </button>
        </div>
        <div>
          <p className="result-label">With the real names</p>
          <div className="filtered-text" data-testid="restored-text">
            {answer ? (
              <MarkedPlaceholders text={answer} mapping={mapping} show="value" />
            ) : (
              <span className="empty-state">
                Paste the answer and it appears here with the names filled in.
              </span>
            )}
          </div>
          {answer && !hasPlaceholder ? (
            <p className="error-message" role="status">
              This answer has none of the placeholders from your text, so nothing was replaced.
            </p>
          ) : null}
          {answer ? (
            <CopyButton label="Copy with names" text={restore(answer, mapping)} />
          ) : null}
        </div>
      </div>
      <p className="runtime-note" id="ai-answer-note">
        The answer is not sent anywhere. The list of names exists only in this tab: reloading the
        page or running the filter again discards it.
      </p>
    </div>
  );
}

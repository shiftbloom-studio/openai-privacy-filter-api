from __future__ import annotations

import re

from .schemas import PrivacySpan

PLACEHOLDER_TYPES = {
    "account_number": "ACCOUNT",
    "private_address": "ADDRESS",
    "private_date": "DATE",
    "private_email": "EMAIL",
    "private_person": "PERSON",
    "private_phone": "PHONE",
    "private_url": "URL",
    "secret": "SECRET",
}

_TYPES = "|".join(PLACEHOLDER_TYPES.values())
_ANY_CASE_TYPES = f"(?ai:{_TYPES})"
# `_`, `-` or a space, or an underscore that Markdown escaped.
_SEPARATOR = r"(?:\\?_|[ -])"
_EDGE_WHITESPACE = " \t\r\n"

# The spellings of <PERSON_1> an AI tends to answer with. Inside angle brackets
# (plain, Markdown-escaped or HTML-escaped) any case and separator counts.
# Without brackets it has to look deliberate: `PERSON 1` or `person_1`, because
# "person 1" can be ordinary prose.
_PLACEHOLDER = re.compile(
    "|".join(
        [
            rf"<({_ANY_CASE_TYPES}){_SEPARATOR}([0-9]+)>",
            rf"\\<({_ANY_CASE_TYPES}){_SEPARATOR}([0-9]+)\\>",
            rf"&lt;({_ANY_CASE_TYPES}){_SEPARATOR}([0-9]+)&gt;",
            rf"(?<![A-Za-z0-9_])({_TYPES}){_SEPARATOR}([0-9]+)(?![A-Za-z0-9_])",
            rf"(?<![A-Za-z0-9_])({_ANY_CASE_TYPES})\\?_([0-9]+)(?![A-Za-z0-9_])",
        ]
    )
)
# Looser than the pattern above, so every number it could match is avoided.
_RESERVED = re.compile(rf"({_ANY_CASE_TYPES}){_SEPARATOR}([0-9]+)")


class RestoredTextTooLongError(ValueError):
    """The restored text would exceed the allowed length."""


def pseudonymize(text: str, spans: list[PrivacySpan]) -> tuple[str, dict[str, str]]:
    """Replace each span with a typed, numbered placeholder such as <PERSON_1>.

    The same value with the same label always gets the same placeholder, and
    numbers the text already uses are skipped. Spans must be normalized. The
    returned mapping holds the real values.
    """
    replacements: list[tuple[int, int, str]] = []
    reserved: set[str] = set()
    cursor = 0

    def reserve(gap: str) -> None:
        for match in _RESERVED.finditer(gap):
            reserved.add(f"<{match[1].upper()}_{match[2]}>")

    for span in spans:
        # Whitespace at the edges is not part of the name.
        value = text[span.start : span.end]
        start = span.start + len(value) - len(value.lstrip(_EDGE_WHITESPACE))
        end = span.start + len(value.rstrip(_EDGE_WHITESPACE))
        if end <= start:
            continue
        reserve(text[cursor:start])
        replacements.append((start, end, PLACEHOLDER_TYPES[span.label]))
        cursor = end
    reserve(text[cursor:])

    mapping: dict[str, str] = {}
    placeholders: dict[tuple[str, str], str] = {}
    counters: dict[str, int] = {}
    pieces: list[str] = []
    cursor = 0

    for start, end, kind in replacements:
        value = text[start:end]
        placeholder = placeholders.get((kind, value))
        if placeholder is None:
            number = counters.get(kind, 0) + 1
            while f"<{kind}_{number}>" in reserved:
                number += 1
            counters[kind] = number
            placeholder = f"<{kind}_{number}>"
            placeholders[(kind, value)] = placeholder
            mapping[placeholder] = value
        pieces += [text[cursor:start], placeholder]
        cursor = end

    pieces.append(text[cursor:])
    return "".join(pieces), mapping


def restore(text: str, mapping: dict[str, str], max_length: int | None = None) -> str:
    """Put the real values back into text that uses the placeholders.

    Runs in one pass, so a restored value is never read as a placeholder itself.
    Placeholders the mapping does not know stay as they are.
    """
    pieces: list[str] = []
    cursor = 0
    length = len(text)

    for match in _PLACEHOLDER.finditer(text):
        kind, number = (group for group in match.groups() if group is not None)
        value = mapping.get(f"<{kind.upper()}_{number}>")
        if value is None:
            continue
        length += len(value) - len(match[0])
        if max_length is not None and length > max_length:
            raise RestoredTextTooLongError(
                f"Restored text would be longer than {max_length} characters."
            )
        pieces += [text[cursor : match.start()], value]
        cursor = match.end()

    pieces.append(text[cursor:])
    return "".join(pieces)

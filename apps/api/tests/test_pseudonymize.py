from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from privacy_filter_api import main
from privacy_filter_api.privacy_filter import filter_text
from privacy_filter_api.pseudonymize import restore
from privacy_filter_api.schemas import FilterRequest


def _classifier(*found: tuple[str, str]):
    def classify(text: str):
        entities = []
        cursor = 0
        for value, label in found:
            start = text.index(value, cursor)
            cursor = start + len(value)
            entities.append({"entity_group": label, "start": start, "end": cursor, "score": 0.9})
        return entities

    return classify


@pytest.fixture
def client(monkeypatch) -> TestClient:
    classify = _classifier(
        ("Alice Smith", "private_person"),
        ("Bob", "private_person"),
        # The server pipeline can report the space in front of a word.
        (" Alice Smith", "private_person"),
        ("alice@example.com", "private_email"),
    )
    monkeypatch.setattr(main, "filter_text", lambda request: filter_text(request, classify))
    return TestClient(main.create_app())


TEXT = "Alice Smith met Bob. Then Alice Smith wrote to alice@example.com."


def test_pseudonymize_and_restore_round_trip(client: TestClient) -> None:
    filtered = client.post(
        "/v1/filter", json={"text": TEXT, "mode": "pseudonymize", "include_spans": False}
    ).json()

    assert filtered["filtered_text"] == (
        "<PERSON_1> met <PERSON_2>. Then <PERSON_1> wrote to <EMAIL_1>."
    )
    assert filtered["mapping"] == {
        "<PERSON_1>": "Alice Smith",
        "<PERSON_2>": "Bob",
        "<EMAIL_1>": "alice@example.com",
    }

    restored = client.post(
        "/v1/restore", json={"text": filtered["filtered_text"], "mapping": filtered["mapping"]}
    )
    assert restored.status_code == 200
    assert restored.json() == {"restored_text": TEXT}


def test_other_modes_keep_their_response_shape(client: TestClient) -> None:
    body = client.post("/v1/filter", json={"text": TEXT}).json()

    assert set(body) == {"original_text", "filtered_text", "spans", "model"}
    assert body["filtered_text"].startswith("[REDACTED] met [REDACTED].")


@pytest.mark.parametrize(
    "variant",
    [
        "<Person_1>",
        "<person 1>",
        "PERSON 1",
        "person_1",
        r"<PERSON\_1>",
        r"\<PERSON\_1\>",
        "&lt;PERSON_1&gt;",
    ],
)
def test_restore_accepts_small_changes(variant: str) -> None:
    assert restore(f"Dear {variant}, hello.", {"<PERSON_1>": "Alice"}) == "Dear Alice, hello."


def test_restore_leaves_prose_and_unknown_placeholders_alone() -> None:
    answer = "Give each person 1 ticket. <PERSON_12> and <PERSON_2> wait."
    assert restore(answer, {"<PERSON_1>": "Alice"}) == answer


@pytest.mark.parametrize(
    "text",
    [
        "The template says <Person_1> and PERSON 2. Alice filled it in.",
        "AlicePERSON_1",
        r"C:\Users\Alice\PERSON_1",
    ],
)
def test_text_that_already_holds_a_placeholder_round_trips(text: str) -> None:
    response = filter_text(
        FilterRequest(text=text, mode="pseudonymize"), _classifier(("Alice", "private_person"))
    )

    assert "Alice" not in response.filtered_text
    assert restore(response.filtered_text, response.mapping) == text


def test_restore_endpoint_rejects_bad_mappings_and_oversized_results(client: TestClient) -> None:
    bad_key = client.post("/v1/restore", json={"text": "hi", "mapping": {"hi": "Alice"}})
    too_long = client.post(
        "/v1/restore", json={"text": "<PERSON_1>" * 1000, "mapping": {"<PERSON_1>": "a" * 50_000}}
    )

    assert bad_key.status_code == 422
    assert too_long.status_code == 422

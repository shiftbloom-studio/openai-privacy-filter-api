# API Contract

Base URL defaults to `http://localhost:8000`.

## `GET /health`

Returns runtime and model readiness without loading the model.

```json
{
  "status": "ok",
  "model": "openai/privacy-filter",
  "model_configured": true,
  "model_loaded": false,
  "runtime": "local"
}
```

## `POST /v1/filter`

Request:

```json
{
  "text": "My name is Alice Smith and my email is alice@example.com.",
  "mode": "mask",
  "mask_token": "[REDACTED]",
  "include_spans": true
}
```

Supported modes:

- `mask` replaces each accepted span with `mask_token`.
- `remove` removes each accepted span.
- `annotate` replaces each accepted span with `[label:value]`.
- `pseudonymize` replaces each accepted span with a numbered placeholder such as `<PERSON_1>` and returns a
  `mapping` to put the values back, see [Names out, names back](#names-out-names-back).

Supported labels:

- `account_number`
- `private_address`
- `private_email`
- `private_person`
- `private_phone`
- `private_url`
- `private_date`
- `secret`

Response:

```json
{
  "original_text": "My name is Alice Smith and my email is alice@example.com.",
  "filtered_text": "My name is [REDACTED] and my email is [REDACTED].",
  "spans": [
    {
      "label": "private_person",
      "start": 11,
      "end": 22,
      "text": "Alice Smith",
      "score": 0.97
    }
  ],
  "model": "openai/privacy-filter"
}
```

`mapping` is only present in `pseudonymize` mode.

## Names out, names back

`pseudonymize` lets you ask an AI about a text without giving it the names it contains.

The filter can miss names, and a name it finds in one sentence it can overlook in the next. Whatever it misses
stays in the text. Treat this mode as help, not as a guarantee, and read `filtered_text` before you send it.

1. Call `POST /v1/filter` with `"mode": "pseudonymize"`:

   ```json
   {
     "original_text": "Alice Smith wrote from alice@example.com.",
     "filtered_text": "<PERSON_1> wrote from <EMAIL_1>.",
     "spans": [],
     "model": "openai/privacy-filter",
     "mapping": {
       "<PERSON_1>": "Alice Smith",
       "<EMAIL_1>": "alice@example.com"
     }
   }
   ```

2. Send only `filtered_text` to the AI. `original_text`, `spans` and `mapping` hold the real values.
3. Call `POST /v1/restore` with the AI's answer and the mapping.

The API stores neither the text nor the mapping. Whoever calls it keeps the mapping and decides when to drop it.

Placeholder types are `PERSON`, `EMAIL`, `PHONE`, `ADDRESS`, `URL`, `DATE`, `ACCOUNT` and `SECRET`.

- The same value with the same label gets the same placeholder within one request. Numbers start again with the
  next request, so keep each mapping with its own text.
- Values are compared exactly. "Anna" and "Anna Berg" get two placeholders, because the filter cannot know that
  they are the same person.
- If the text already contains something like `<PERSON_1>`, that number is skipped and the original stays as it is.

## `POST /v1/restore`

Request:

```json
{
  "text": "Dear <Person_1>, we will write to <EMAIL_1>.",
  "mapping": {
    "<PERSON_1>": "Alice Smith",
    "<EMAIL_1>": "alice@example.com"
  }
}
```

Response:

```json
{
  "restored_text": "Dear Alice Smith, we will write to alice@example.com."
}
```

AIs sometimes change a placeholder slightly. These spellings are accepted:

- In angle brackets, any case, with `_`, `-` or a space: `<Person_1>`, `<person 1>`, `<PERSON-1>`. Brackets and
  underscores may be escaped for Markdown or HTML: `\<PERSON\_1\>`, `&lt;PERSON_1&gt;`.
- Without brackets, capitals with `_`, `-` or a space (`PERSON 1`), or any case with `_` (`person_1`).

"person 1" in lower case with a space stays as it is, because it can be ordinary prose. Placeholders that are not in
the mapping stay as they are too.

`text` can have up to 200,000 characters and the restored text up to 1,000,000. Beyond that the answer is `422`.

## Runtime Configuration

- `PRIVACY_FILTER_MODEL_ID` defaults to `openai/privacy-filter`.
- `PRIVACY_FILTER_CORS_ORIGINS` is a comma-separated allowlist.
- `PRIVACY_FILTER_RUNTIME` appears in `/health`.
- `HF_HOME` controls where Hugging Face model files are cached.
- `PRIVACY_FILTER_DEVICE` can be set for supported Transformers device selection.
- `PRIVACY_FILTER_REVISION` pins a Hugging Face model revision.
- `PRIVACY_FILTER_TRUST_REMOTE_CODE=true` opts into remote code if a future model revision requires it.


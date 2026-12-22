import { SiteHeader } from "@/components/site-header";

import { createPageMetadata } from "../../seo";

export const metadata = createPageMetadata({
  title: "OpenAI Privacy Filter API Notes",
  description:
    "Endpoints, request fields, redaction modes and the eight labels you get when you run openai/privacy-filter behind your own API.",
  path: "/docs",
  imageAlt: "API notes for the OpenAI Privacy Filter Sandbox"
});

const endpoints = [
  {
    method: "GET",
    path: "/health",
    description: "Returns service status, configured model, load state, and runtime mode."
  },
  {
    method: "POST",
    path: "/v1/filter",
    description: "Runs text through the privacy filter and returns filtered text plus detected spans."
  },
  {
    method: "POST",
    path: "/v1/restore",
    description: "Puts the real values back into text that uses the placeholders, such as an AI's answer."
  }
];

const labels = [
  "account_number",
  "private_address",
  "private_email",
  "private_person",
  "private_phone",
  "private_url",
  "private_date",
  "secret"
];

export default function DocsPage() {
  return (
    <main className="extension-shell docs-shell" id="main-content">
      <SiteHeader />
      <section className="docs-hero">
        <div className="extension-topline" aria-label="Documentation context">
          <a className="studio-link" href="/">
            Sandbox
          </a>
          <span className="context-mark">API notes</span>
        </div>
        <h1>Minimal surface. Clear contracts.</h1>
        <p>
          The public sandbox runs the model in your browser. Self-hosted server deployments call a
          Next.js proxy at <code>/api/filter</code> instead. The FastAPI service behind it accepts
          server-side traffic only and wraps OpenAI's{" "}
          <a href="https://huggingface.co/openai/privacy-filter">openai/privacy-filter</a> model.
        </p>
      </section>

      <section className="docs-grid" aria-label="API endpoints">
        {endpoints.map((endpoint) => (
          <article className="docs-card" key={endpoint.path}>
            <span className="method">{endpoint.method}</span>
            <h2>{endpoint.path}</h2>
            <p>{endpoint.description}</p>
          </article>
        ))}
      </section>

      <section className="docs-card docs-wide">
        <h2>Filter request</h2>
        <pre className="code-block">
          {`{
  "text": "My name is Alice Smith and my email is alice@example.com.",
  "mode": "mask",
  "mask_token": "[REDACTED]",
  "include_spans": true
}`}
        </pre>
        <p>
          Supported modes are <code>mask</code>, <code>remove</code>,{" "}
          <code>annotate</code>, and <code>pseudonymize</code>.
        </p>
      </section>

      <section className="docs-card docs-wide">
        <h2>Names out, names back</h2>
        <p>
          With <code>pseudonymize</code>, every value becomes a numbered placeholder and the response
          carries a <code>mapping</code>. Send only <code>filtered_text</code> to the AI, then post
          its answer and the mapping to <code>/v1/restore</code>. The API stores neither.
        </p>
        <pre className="code-block">
          {`{
  "text": "Dear <PERSON_1>, we will write to <EMAIL_1>.",
  "mapping": {
    "<PERSON_1>": "Alice Smith",
    "<EMAIL_1>": "alice@example.com"
  }
}`}
        </pre>
        <p>
          The model can miss names, and what it misses stays in the text. Check{" "}
          <code>filtered_text</code> before it goes to anyone.
        </p>
      </section>

      <section className="docs-card docs-wide">
        <h2>Supported labels</h2>
        <div className="label-cloud">
          {labels.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      </section>
    </main>
  );
}

import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTyneApiBaseUrl,
  TyneApiClient,
  TyneApiError,
} from "../src/client.js";
import { markdownToTipTap } from "../src/tiptap.js";

test("normalizeTyneApiBaseUrl appends /api cleanly", () => {
  assert.equal(normalizeTyneApiBaseUrl(undefined), "https://app.tyne.in/api");
  assert.equal(
    normalizeTyneApiBaseUrl("https://app.tyne.in"),
    "https://app.tyne.in/api",
  );
  assert.equal(
    normalizeTyneApiBaseUrl("https://app.tyne.in/"),
    "https://app.tyne.in/api",
  );
  assert.equal(
    normalizeTyneApiBaseUrl("https://self.example.com/api/"),
    "https://self.example.com/api",
  );
});

test("TyneApiClient returns actionable error when TYNE_API_KEY is missing", async () => {
  const client = new TyneApiClient({ apiKey: "", apiUrl: "https://app.tyne.in" });
  await assert.rejects(
    () => client.request("GET", "/workspace"),
    (err: unknown) => {
      assert.ok(err instanceof TyneApiError);
      assert.equal(err.code, "MISSING_API_KEY");
      assert.equal(err.status, 401);
      assert.match(err.message, /TYNE_API_KEY/);
      return true;
    },
  );
});

test("TyneApiClient sends Bearer token and surfaces 401/403 clearly", async () => {
  let capturedAuth = "";
  let capturedUrl = "";

  const mockFetch: typeof fetch = async (input, init) => {
    capturedUrl = String(input);
    const headers = init?.headers as Record<string, string>;
    capturedAuth = headers.Authorization ?? "";
    return new Response(JSON.stringify({ message: "Invalid API key" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  };

  const client = new TyneApiClient({
    apiKey: "tyne_test_key",
    apiUrl: "https://app.tyne.in",
    fetchImpl: mockFetch,
  });

  await assert.rejects(
    () => client.request("GET", "/workspace"),
    (err: unknown) => {
      assert.ok(err instanceof TyneApiError);
      assert.equal(err.status, 401);
      assert.equal(err.code, "UNAUTHORIZED");
      assert.match(err.message, /TYNE_API_KEY/);
      return true;
    },
  );

  assert.equal(capturedUrl, "https://app.tyne.in/api/workspace");
  assert.equal(capturedAuth, "Bearer tyne_test_key");
});

test("markdownToTipTap converts headings, lists, code blocks, and paragraphs", () => {
  const doc = markdownToTipTap(
    "# Spec\n\nIntro paragraph\n\n- Item A\n- Item B\n\n1. Step 1\n\n```\nconst x = 1;\n```",
  );
  assert.equal(doc.type, "doc");
  const content = doc.content as Array<{ type: string }>;
  assert.deepEqual(
    content.map((node) => node.type),
    ["heading", "paragraph", "bulletList", "orderedList", "codeBlock"],
  );
});

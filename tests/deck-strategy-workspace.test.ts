import "./support/dom";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { afterEach } from "node:test";
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const require = createRequire(import.meta.url);
type SaveResult =
  { ok: true; redirectTo: string; updatedAt: string } | { ok: false; message: string };
let saveStrategy: (formData: FormData) => Promise<SaveResult>;
const actionsPath = require.resolve("../app/(app)/decks/actions.ts");
require.cache[actionsPath] = {
  id: actionsPath,
  filename: actionsPath,
  loaded: true,
  exports: { updateDeckStrategyAction: (formData: FormData) => saveStrategy(formData) }
} as NodeJS.Module;
require.extensions[".css"] = (module) => {
  module.exports = {};
};
const { DeckStrategyWorkspace } =
  require("../components/ui/DeckStrategyWorkspace.tsx") as typeof import("@/components/ui/DeckStrategyWorkspace");

const loaded = {
  coreStrategy: "Loaded plan",
  generalNotes: "",
  goPreference: "" as const,
  id: "deck-a",
  resourcePlan: "",
  setupGoals: [],
  updatedAt: "2026-12-01T10:00:00.000001+00:00"
};
const editedInDialog = {
  ...loaded,
  coreStrategy: "Plan from the Edit dialog",
  updatedAt: "2026-12-01T10:05:00.000001+00:00"
};

afterEach(cleanup);

async function capture(note: string) {
  const input = screen.getByRole("textbox", { name: "Quick strategy note" });
  fireEvent.change(input, { target: { value: note } });
  await act(async () => {
    fireEvent.submit(input.closest("form")!);
  });
}

test("Strategy notes follow a save made in the Edit dialog without discarding unsaved notes", async () => {
  const submissions: FormData[] = [];
  saveStrategy = async (formData) => {
    submissions.push(formData);
    return { ok: true, redirectTo: "/decks/deck-a", updatedAt: "2026-12-01T10:06:00.000001+00:00" };
  };
  const view = render(createElement(DeckStrategyWorkspace, { deck: loaded }));
  view.rerender(createElement(DeckStrategyWorkspace, { deck: editedInDialog }));
  assert.ok(screen.getByText("Plan from the Edit dialog"));
  assert.equal(screen.queryByText("Loaded plan"), null);

  await capture("Next note");
  await waitFor(() => assert.equal(submissions.length, 1));
  assert.equal(submissions[0].get("expectedUpdatedAt"), editedInDialog.updatedAt);
  assert.equal(submissions[0].get("coreStrategy"), "Plan from the Edit dialog");
  assert.equal(submissions[0].get("expectedCoreStrategy"), "Plan from the Edit dialog");

  saveStrategy = async () => ({ ok: false, message: "This Strategy changed in another tab." });
  await capture("Unsaved note");
  await waitFor(() =>
    assert.match(screen.getByRole("alert").textContent ?? "", /changed in another tab/)
  );
  view.rerender(
    createElement(DeckStrategyWorkspace, {
      deck: { ...loaded, updatedAt: "2026-12-01T10:07:00.000001+00:00" }
    })
  );
  assert.ok(screen.getByText("Unsaved note"), "a newer server copy must not drop unsaved notes");
});

import "./support/dom";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test, { afterEach } from "node:test";
import { createElement } from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const require = createRequire(import.meta.url);
type SaveResult = { ok: true; redirectTo: string } | { ok: false; message: string };
let saveRound: (formData: FormData) => Promise<SaveResult>;
const actionsPath = require.resolve("../app/(app)/tournaments/actions.ts");
require.cache[actionsPath] = {
  id: actionsPath,
  filename: actionsPath,
  loaded: true,
  exports: { saveTournamentRoundAction: (formData: FormData) => saveRound(formData) }
} as NodeJS.Module;
const navigationPath = require.resolve("next/navigation");
require.cache[navigationPath] = {
  id: navigationPath,
  filename: navigationPath,
  loaded: true,
  exports: {
    usePathname: () => "/tournaments/cup",
    useRouter: () => ({ push: () => {}, refresh: () => {} })
  }
} as NodeJS.Module;
const { TournamentRoundEditorDialog } =
  require("../components/ui/TournamentRoundEditorDialog.tsx") as typeof import("@/components/ui/TournamentRoundEditorDialog");

afterEach(cleanup);

async function submitRound() {
  fireEvent.click(screen.getAllByRole("button", { name: "W" })[0]);
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
  });
}

test("each added round is a new request while a retry repeats the failed one", async () => {
  const requestKeys: string[] = [];
  const results: SaveResult[] = [
    { ok: false, message: "Try that round again." },
    { ok: true, redirectTo: "/tournaments/cup" },
    { ok: true, redirectTo: "/tournaments/cup" }
  ];
  saveRound = async (formData) => {
    requestKeys.push(String(formData.get("creationKey")));
    return results[requestKeys.length - 1];
  };
  render(
    createElement(TournamentRoundEditorDialog, {
      pokemonOptions: [],
      tournamentId: "cup",
      triggerLabel: "Open round editor"
    })
  );

  fireEvent.click(screen.getByRole("button", { name: "Open round editor" }));
  await submitRound();
  await waitFor(() => assert.ok(screen.getByText("Try that round again.")));
  await act(async () => {
    fireEvent.submit(document.querySelector("form")!);
  });
  await waitFor(() => assert.equal(document.querySelector("form") === null, true), {
    timeout: 2000
  });

  fireEvent.click(screen.getByRole("button", { name: "Open round editor" }));
  await submitRound();

  assert.equal(requestKeys.length, 3);
  assert.ok(requestKeys[0]);
  assert.equal(requestKeys[1], requestKeys[0]);
  assert.notEqual(requestKeys[2], requestKeys[0]);
});

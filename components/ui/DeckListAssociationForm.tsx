"use client";

import { useActionState } from "react";
import { Button } from "@/components/shadcn/button";
import styles from "@/components/ui/deck-list/profile.module.css";
import type { FailedActionResult } from "@/lib/server/action-errors";

type DeckListAssociationFormProps = {
  action: (previous: FailedActionResult | null, formData: FormData) => Promise<FailedActionResult>;
  deckId: string;
  deckListId: string;
  strategies: Array<{ id: string; name: string }>;
  updatedAt: string;
};

export function DeckListAssociationForm({
  action,
  deckId,
  deckListId,
  strategies,
  updatedAt
}: DeckListAssociationFormProps) {
  const [failure, submit, isSaving] = useActionState<FailedActionResult | null, FormData>(
    action,
    null
  );

  return (
    <form action={submit} className={styles.associationForm}>
      <input name="deckListId" type="hidden" value={deckListId} />
      <input name="updatedAt" type="hidden" value={updatedAt} />
      <label className={styles.associationLabel} htmlFor="deck-list-strategy">
        Deck Strategy
        <select
          className={styles.associationSelect}
          defaultValue={deckId}
          id="deck-list-strategy"
          name="deckId"
        >
          <option value="">Standalone</option>
          {strategies.map((strategy) => (
            <option key={strategy.id} value={strategy.id}>
              {strategy.name}
            </option>
          ))}
        </select>
      </label>
      <p className={styles.associationHint}>
        Choose Standalone to keep this list without a linked strategy.
      </p>
      {failure ? (
        <p className="text-sm font-medium text-loss-strong" role="alert">
          {failure.message}
        </p>
      ) : null}
      <Button disabled={isSaving} type="submit" variant="outline">
        {isSaving ? "Saving..." : "Save association"}
      </Button>
    </form>
  );
}

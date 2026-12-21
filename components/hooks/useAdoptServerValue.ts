"use client";

import { useEffect, type RefObject } from "react";

type UseAdoptServerValueOptions<T> = {
  adopt: (value: T) => void;
  currentValueRef: RefObject<T>;
  savedValueRef: RefObject<T>;
  serverValue: T;
  serverVersion: string;
  viewedVersionRef: RefObject<string>;
};

/**
 * Inline editors own their state, so a save made elsewhere on the page, such as the Edit
 * dialog, would leave them showing old values and saving from an old version. Take on the
 * newer server copy, unless the editor holds edits that are not saved yet.
 */
export function useAdoptServerValue<T>({
  adopt,
  currentValueRef,
  savedValueRef,
  serverValue,
  serverVersion,
  viewedVersionRef
}: UseAdoptServerValueOptions<T>) {
  const serverSnapshot = JSON.stringify(serverValue);

  useEffect(() => {
    const savedSnapshot = JSON.stringify(savedValueRef.current);
    if (
      JSON.stringify(currentValueRef.current) !== savedSnapshot ||
      Date.parse(serverVersion) < Date.parse(viewedVersionRef.current)
    ) {
      return;
    }

    viewedVersionRef.current = serverVersion;
    if (serverSnapshot !== savedSnapshot) {
      adopt(JSON.parse(serverSnapshot) as T);
    }
    // Only a new server copy should trigger this, not the editor's own renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverSnapshot, serverVersion]);
}

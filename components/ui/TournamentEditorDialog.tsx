"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  createTournamentAction,
  deleteTournamentAction,
  updateTournamentAction
} from "@/app/(app)/tournaments/actions";
import { Alert, AlertDescription } from "@/components/shadcn/alert";
import { AppSelect } from "@/components/shadcn/app-select";
import { BattleLogSpritePicker } from "@/components/ui/BattleLogSpritePicker";
import { Button } from "@/components/shadcn/button";
import { ButtonGroup } from "@/components/shadcn/button-group";
import { AppDialogContent, AppDialogHeader, AppDialogMobileFooter } from "@/components/ui/AppDialog";
import { Dialog } from "@/components/shadcn/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/shadcn/field";
import { Input } from "@/components/shadcn/input";
import { Switch } from "@/components/shadcn/switch";
import { Textarea } from "@/components/shadcn/textarea";
import { DatePicker } from "@/components/ui/DatePicker";
import { FormatSelect } from "@/components/ui/FormatSelect";
import { useSiteFormats } from "@/components/ui/SiteFormatsProvider";
import { TournamentLocationField } from "@/components/ui/TournamentLocationField";
import {
  TOURNAMENT_CATEGORY_OPTIONS,
  TOURNAMENT_JUDGE_ROLE_OPTIONS,
  TOURNAMENT_PLACEMENT_OPTIONS
} from "@/lib/tournaments/options";
import { isTournamentMultiDay } from "@/lib/tournaments/date-range";
import type {
  PokemonOption,
  Tournament,
  TournamentJudgeRole,
  TournamentParticipation
} from "@/types/index";
import { normalizeRedirectPath } from "@/lib/client/redirect-path";

export type TournamentEditorDialogProps = {
  initialOpen?: boolean;
  pokemonOptions: PokemonOption[];
  tournament?: Tournament;
  triggerChildren?: ReactNode;
  triggerClassName?: string;
  triggerLabel: string;
  triggerVariant?: "default" | "outline" | "ghost";
};

type SaveState = "idle" | "saving" | "success";
type DeleteState = "idle" | "deleting";
type SelectOption = {
  label: string;
  value: string;
};

const SUCCESS_CLOSE_DELAY_MS = 650;
const TOURNAMENT_PLACEMENT_VALUES_BY_CATEGORY: Record<string, string[]> = {
  local: [
    "champion",
    "second",
    "third",
    "fourth",
    "fifth",
    "sixth",
    "seventh",
    "eighth",
    "t16",
    "t32"
  ],
  challenge: ["champion", "finalist", "t4", "t8", "dropped", "no placement"],
  cup: ["champion", "finalist", "t4", "t8", "dropped", "no placement"]
};

function getPlacementOptionsForCategory(category: string): SelectOption[] {
  const placementValues = TOURNAMENT_PLACEMENT_VALUES_BY_CATEGORY[category];

  if (!placementValues) {
    return TOURNAMENT_PLACEMENT_OPTIONS;
  }

  return placementValues.reduce<SelectOption[]>((filteredOptions, placementValue) => {
    const option = TOURNAMENT_PLACEMENT_OPTIONS.find(
      (candidate) => candidate.value === placementValue
    );

    if (option) {
      filteredOptions.push({
        label: option.label,
        value: option.value
      });
    }

    return filteredOptions;
  }, []);
}

function SaveButton({
  isEditing,
  onClick,
  saveState,
  variant = "default"
}: {
  isEditing: boolean;
  onClick: () => void;
  saveState: SaveState;
  variant?: "default" | "outline";
}) {
  const isSaving = saveState === "saving";
  const isSuccess = saveState === "success";

  return (
    <Button
      aria-disabled={isSaving || isSuccess}
      className={
        isSuccess
          ? "pointer-events-none w-full whitespace-nowrap border-win-border bg-win-bg text-win-strong opacity-100 hover:bg-win-bg sm:w-[9.5rem] sm:shrink-0"
          : "w-full whitespace-nowrap sm:w-[9.5rem] sm:shrink-0"
      }
      disabled={isSaving}
      onClick={onClick}
      type="button"
      variant={variant}
    >
      {isSaving ? "Saving..." : isSuccess ? "Saved" : isEditing ? "Save Changes" : "Create Tournament"}
    </Button>
  );
}

export function TournamentEditorDialog({
  initialOpen = false,
  pokemonOptions,
  tournament,
  triggerChildren,
  triggerClassName,
  triggerLabel,
  triggerVariant = "default"
}: TournamentEditorDialogProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { defaultFormat, options: siteFormatOptions } = useSiteFormats();
  const formRef = useRef<HTMLFormElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const navigationTimerRef = useRef<number | null>(null);
  const isEditing = Boolean(tournament?.id);
  const [isOpen, setIsOpen] = useState(initialOpen);
  const [category, setCategory] = useState<string>(tournament?.category ?? "");
  const [placement, setPlacement] = useState<string>(tournament?.placement ?? "");
  const [participation, setParticipation] = useState<TournamentParticipation>(
    tournament?.participation ?? "player"
  );
  const [judgeRole, setJudgeRole] = useState<TournamentJudgeRole>(
    tournament?.judgeRole || "judge"
  );
  const [championshipPoints, setChampionshipPoints] = useState(
    tournament?.championshipPoints?.toString() ?? ""
  );
  const [professorPoints, setProfessorPoints] = useState(
    tournament?.professorPoints?.toString() ?? ""
  );
  const [format, setFormat] = useState<string>(tournament?.format || defaultFormat);
  const [dateTo, setDateTo] = useState(tournament?.dateTo ?? "");
  const [isMultiDay, setIsMultiDay] = useState(
    isTournamentMultiDay(tournament?.dateFrom, tournament?.dateTo)
  );
  const [selectedSprites, setSelectedSprites] = useState<string[]>(tournament?.deckSprites.slice(0, 2) ?? []);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [deleteState, setDeleteState] = useState<DeleteState>("idle");
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [actionError, setActionError] = useState("");
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());

  const placementOptions = useMemo(() => getPlacementOptionsForCategory(category), [category]);
  const formatOptions = useMemo(() => {
    const normalizedFormat = String(format || "").trim();
    const options = normalizedFormat && !siteFormatOptions.includes(normalizedFormat)
      ? [normalizedFormat, ...siteFormatOptions]
      : siteFormatOptions;

    return options.map((option) => ({
      label: option,
      value: option
    }));
  }, [format, siteFormatOptions]);

  useEffect(() => {
    if (!placement) {
      return;
    }

    if (placementOptions.some((option) => option.value === placement)) {
      return;
    }

    setPlacement("");
  }, [placement, placementOptions]);

  useEffect(() => {
    if (tournament?.format) {
      return;
    }

    setFormat((current) => current || defaultFormat);
  }, [defaultFormat, tournament?.format]);

  useEffect(() => {
    if (participation === "judge" && !judgeRole) {
      setJudgeRole("judge");
    }
  }, [judgeRole, participation]);

  function clearCloseTimer() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function clearNavigationTimer() {
    if (navigationTimerRef.current !== null) {
      window.clearTimeout(navigationTimerRef.current);
      navigationTimerRef.current = null;
    }
  }

  function resetState() {
    // One key covers one opening of this dialog, so a retry stays idempotent while the next
    // save is a new request.
    setRequestKey(crypto.randomUUID());
    setCategory(tournament?.category ?? "");
    setPlacement(tournament?.placement ?? "");
    setParticipation(tournament?.participation ?? "player");
    setJudgeRole(tournament?.judgeRole || "judge");
    setChampionshipPoints(tournament?.championshipPoints?.toString() ?? "");
    setProfessorPoints(tournament?.professorPoints?.toString() ?? "");
    setFormat(tournament?.format || defaultFormat);
    setDateTo(tournament?.dateTo ?? "");
    setIsMultiDay(isTournamentMultiDay(tournament?.dateFrom, tournament?.dateTo));
    setSelectedSprites(tournament?.deckSprites.slice(0, 2) ?? []);
    setSaveState("idle");
    setDeleteState("idle");
    setShowDeleteConfirmation(false);
    setActionError("");
  }

  function closeDialog() {
    clearCloseTimer();
    clearNavigationTimer();
    setIsOpen(false);
    resetState();
  }

  function resetHorizontalScroll() {
    window.requestAnimationFrame(() => {
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollLeft = 0;
      }
    });
  }

  useEffect(() => {
    return () => {
      clearCloseTimer();
      clearNavigationTimer();
    };
  }, []);

  async function handleSubmit(formData: FormData) {
    setActionError("");
    setSaveState("saving");

    const result = await (
      isEditing ? updateTournamentAction(formData) : createTournamentAction(formData)
    );

    if (!result.ok) {
      setActionError(result.message);
      setSaveState("idle");
      return;
    }

    setSaveState("success");

    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
      clearNavigationTimer();
      navigationTimerRef.current = window.setTimeout(() => {
        resetState();

        if (normalizeRedirectPath(result.redirectTo) === pathname) {
          router.refresh();
        } else {
          router.push(result.redirectTo);
        }
      }, 50);
    }, SUCCESS_CLOSE_DELAY_MS);
  }

  async function handleDelete() {
    if (!tournament?.id) {
      return;
    }

    setActionError("");
    setDeleteState("deleting");

    const formData = new FormData();
    formData.set("tournamentId", tournament.id);
    formData.set("expectedUpdatedAt", tournament.updatedAt);
    const result = await deleteTournamentAction(formData);

    if (!result.ok) {
      setActionError(result.message);
      setDeleteState("idle");
      return;
    }

    closeDialog();
    router.push(result.redirectTo);
  }

  const isBusy = saveState === "saving" || deleteState === "deleting";
  const isJudge = participation === "judge";

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          closeDialog();
        }
      }}
      open={isOpen}
    >
      <Button
        className={triggerClassName}
        disabled={deleteState === "deleting"}
        onClick={() => {
          resetState();
          setIsOpen(true);
        }}
        variant={triggerVariant}
      >
        {triggerChildren ?? triggerLabel}
      </Button>

      <AppDialogContent
        size="compact"
        showMobileCloseButton
        showCloseButton={false}
      >
            <AppDialogHeader
              actions={(
                <ButtonGroup className="hidden max-w-full flex-wrap sm:flex sm:justify-end">
                  <SaveButton
                    isEditing={isEditing}
                    onClick={() => formRef.current?.requestSubmit()}
                    saveState={saveState}
                    variant={isEditing ? "outline" : "default"}
                  />
                  {isEditing ? (
                    <Button
                      className="whitespace-nowrap"
                      disabled={isBusy}
                      onClick={() => {
                        setActionError("");
                        setShowDeleteConfirmation((current) => !current);
                      }}
                      type="button"
                      variant="destructive"
                    >
                      Delete
                    </Button>
                  ) : null}
                </ButtonGroup>
              )}
              description={isEditing ? "Update event details, participation, and notes." : "Create an event record with participation and notes."}
              title={isEditing ? "Edit Tournament" : "New Tournament"}
            />

            <div
              className="min-h-0 min-w-0 flex-1 touch-pan-y overflow-y-auto overflow-x-hidden overscroll-contain p-3 pr-1 [-webkit-overflow-scrolling:touch] [scrollbar-gutter:stable] sm:p-4 sm:pr-2 lg:p-5"
              onFocusCapture={resetHorizontalScroll}
              onInputCapture={resetHorizontalScroll}
              onScroll={(event) => {
                if (event.currentTarget.scrollLeft !== 0) {
                  event.currentTarget.scrollLeft = 0;
                }
              }}
              ref={scrollContainerRef}
            >

            {isEditing && showDeleteConfirmation ? (
              <Alert
                className="mb-4 border-loss-border bg-loss-bg"
                variant="destructive"
              >
                <AlertDescription className="text-card-foreground">
                  Delete this tournament and all of its rounds?
                </AlertDescription>
                <ButtonGroup className="mt-3 max-w-full flex-wrap">
                  <Button disabled={deleteState === "deleting"} onClick={handleDelete} variant="destructive">
                    {deleteState === "deleting" ? "Deleting..." : "Yes, delete"}
                  </Button>
                  <Button
                    disabled={deleteState === "deleting"}
                    onClick={() => setShowDeleteConfirmation(false)}
                    variant="outline"
                  >
                    Keep Tournament
                  </Button>
                </ButtonGroup>
              </Alert>
            ) : null}

            {actionError ? (
              <Alert
                className="mb-4 border-loss-border bg-loss-bg text-loss-strong"
                variant="destructive"
              >
                <AlertDescription>{actionError}</AlertDescription>
              </Alert>
            ) : null}

            <form
              className="grid min-w-0 gap-6 sm:gap-5"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit(new FormData(event.currentTarget));
              }}
              ref={formRef}
            >
              {isEditing && tournament ? <input name="tournamentId" type="hidden" value={tournament.id} /> : null}
              {isEditing && tournament ? <input name="expectedUpdatedAt" type="hidden" value={tournament.updatedAt} /> : null}
              <input name={isEditing ? "commandKey" : "creationKey"} type="hidden" value={requestKey} />
              <input name="redirectTo" type="hidden" value={pathname} />
              <input name="linkedDeckId" type="hidden" value={tournament?.linkedDeckId ?? ""} />
              <input name="linkedDeckListId" type="hidden" value={tournament?.linkedDeckListId ?? ""} />

              <div className="border-b border-border pb-5 sm:border-0 sm:pb-0">
                <FieldGroup className="grid gap-4">
                  <Field>
                    <div className="flex items-center justify-between gap-4">
                      <FieldLabel htmlFor="tournament-name">Tournament Name</FieldLabel>
                      <fieldset className="ml-auto flex items-center gap-3 sm:gap-4">
                        <legend className="sr-only">Participation</legend>
                        {(["player", "judge"] as const).map((option) => (
                          <label
                            className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-card-foreground has-[:checked]:text-card-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
                            key={option}
                          >
                            <input
                              checked={participation === option}
                              className="size-4 accent-[var(--primary)]"
                              name="participation"
                              onChange={() => {
                                setParticipation(option);
                                if (option === "judge" && !judgeRole) {
                                  setJudgeRole("judge");
                                }
                              }}
                              type="radio"
                              value={option}
                            />
                            <span>{option === "player" ? "Player" : "Judge"}</span>
                          </label>
                        ))}
                      </fieldset>
                    </div>
                    <Input
                      className="min-h-[2.75rem] text-base font-semibold placeholder:font-semibold sm:min-h-[3rem] sm:text-sm"
                      defaultValue={tournament?.name ?? ""}
                      id="tournament-name"
                      name="name"
                      placeholder="Event Name"
                    />
                  </Field>

                  <div className="grid gap-4 sm:grid-cols-[1fr_1.5fr_0.75fr]">
                    <Field>
                      <FieldLabel htmlFor="tournament-identifier">Tournament ID</FieldLabel>
                      <Input
                        className="min-h-[2.75rem] text-base font-semibold placeholder:font-semibold sm:min-h-[3rem] sm:text-sm"
                        defaultValue={tournament?.tournamentIdentifier ?? ""}
                        id="tournament-identifier"
                        maxLength={100}
                        name="tournamentIdentifier"
                        placeholder="e.g. 26-09-018725"
                      />
                    </Field>

                    <TournamentLocationField defaultValue={tournament?.location ?? ""} />

                    <Field>
                      <FieldLabel
                        htmlFor={
                          isJudge
                            ? "tournament-professor-points"
                            : "tournament-championship-points"
                        }
                      >
                        {isJudge ? "Points (PP)" : "Points (CP)"}
                      </FieldLabel>
                      <Input
                        className="min-h-[2.75rem] text-base font-semibold placeholder:font-semibold sm:min-h-[3rem] sm:text-sm"
                        id={
                          isJudge
                            ? "tournament-professor-points"
                            : "tournament-championship-points"
                        }
                        inputMode="numeric"
                        max={2147483647}
                        min={0}
                        name={isJudge ? "professorPoints" : "championshipPoints"}
                        onChange={(event) => {
                          if (isJudge) {
                            setProfessorPoints(event.target.value);
                          } else {
                            setChampionshipPoints(event.target.value);
                          }
                        }}
                        placeholder="0"
                        step={1}
                        type="number"
                        value={isJudge ? professorPoints : championshipPoints}
                      />
                    </Field>
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-4">
                    <Field>
                      <FieldLabel htmlFor="tournament-category">Category</FieldLabel>
                      <AppSelect
                        className="min-h-[2.75rem] rounded-lg px-3 py-2.5 text-base font-semibold sm:min-h-[3rem] sm:rounded-xl sm:px-4 sm:py-3 sm:text-sm"
                        id="tournament-category"
                        name="category"
                        onChange={setCategory}
                        options={TOURNAMENT_CATEGORY_OPTIONS}
                        placeholder="Select..."
                        value={category}
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="tournament-format">Format</FieldLabel>
                      <FormatSelect
                        className="min-h-[2.75rem] rounded-lg px-3 py-2.5 text-base font-semibold sm:min-h-[3rem] sm:rounded-xl sm:px-4 sm:py-3 sm:text-sm"
                        id="tournament-format"
                        name="format"
                        onChange={setFormat}
                        options={formatOptions.map((option) => option.value)}
                        placeholder="Select..."
                        value={format}
                      />
                    </Field>

                    <Field className="col-span-2 sm:col-span-1">
                      <FieldLabel htmlFor={isJudge ? "tournament-judge-role" : "tournament-placement"}>
                        {isJudge ? "Role" : "Placement"}
                      </FieldLabel>
                      <AppSelect
                        className="min-h-[2.75rem] rounded-lg px-3 py-2.5 text-base font-semibold sm:min-h-[3rem] sm:rounded-xl sm:px-4 sm:py-3 sm:text-sm"
                        id={isJudge ? "tournament-judge-role" : "tournament-placement"}
                        name={isJudge ? "judgeRole" : "placement"}
                        onChange={isJudge ? (value) => setJudgeRole(value as TournamentJudgeRole) : setPlacement}
                        options={isJudge ? TOURNAMENT_JUDGE_ROLE_OPTIONS : placementOptions}
                        placeholder={isJudge ? "Select role..." : "Select placement..."}
                        value={isJudge ? judgeRole : placement}
                      />
                    </Field>
                  </div>
                </FieldGroup>
              </div>

              <div className="border-b border-border pb-5 sm:border-0 sm:pb-0">
                <FieldGroup className="grid gap-4 md:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="tournament-date-from">Date</FieldLabel>
                    <DatePicker
                      className="min-h-[2.75rem] rounded-lg px-3 py-2.5 text-base font-semibold sm:text-sm"
                      defaultValue={tournament?.dateFrom ?? ""}
                      id="tournament-date-from"
                      name="dateFrom"
                      placeholder="dd/mm/yyyy"
                    />
                  </Field>

                  <div className="flex min-h-[2.75rem] self-end items-center justify-between gap-3 sm:min-h-[3rem]">
                    <FieldLabel htmlFor="tournament-multi-day">Multi-Day Event</FieldLabel>
                    <Switch
                      aria-label="Multi-day event"
                      checked={isMultiDay}
                      id="tournament-multi-day"
                      onCheckedChange={(checked) => {
                        if (!checked) {
                          setDateTo("");
                        }
                        setIsMultiDay(checked);
                      }}
                    />
                  </div>

                  <Field className={isMultiDay ? "grid" : "hidden"}>
                    <FieldLabel htmlFor="tournament-date-to">End date</FieldLabel>
                    <DatePicker
                      className="min-h-[2.75rem] rounded-lg px-3 py-2.5 text-base font-semibold sm:text-sm"
                      id="tournament-date-to"
                      name="dateTo"
                      onChange={setDateTo}
                      placeholder="dd/mm/yyyy"
                      value={dateTo}
                    />
                  </Field>
                </FieldGroup>
              </div>

              {selectedSprites.map((slug, index) => (
                <input
                  key={`tournament-sprite-${slug}-${index}`}
                  name="deckSprites"
                  type="hidden"
                  value={slug}
                />
              ))}

              <fieldset
                aria-describedby={isJudge ? "judge-pokemon-lock-message" : undefined}
                className={isJudge ? "grid gap-2 opacity-50" : "grid gap-2"}
                disabled={isJudge}
              >
                <BattleLogSpritePicker
                  onChange={setSelectedSprites}
                  pokemonOptions={pokemonOptions}
                  sprites={selectedSprites}
                  title="Tournament Pokémon"
                />
                {isJudge ? (
                  <p className="text-sm text-muted-foreground" id="judge-pokemon-lock-message">
                    Pokémon selection is unavailable for judge events.
                  </p>
                ) : null}
              </fieldset>

              <Field className="border-t border-border pt-5 sm:border-0 sm:pt-0">
                <FieldLabel htmlFor="tournament-notes">Notes</FieldLabel>
                <Textarea
                  className="min-h-32 text-base font-semibold sm:text-sm"
                  defaultValue={tournament?.notes ?? ""}
                  id="tournament-notes"
                  name="notes"
                  placeholder="Takeaways, matchup notes, prep notes..."
                />
              </Field>
            </form>
            </div>
            <AppDialogMobileFooter>
              <SaveButton
                isEditing={isEditing}
                onClick={() => formRef.current?.requestSubmit()}
                saveState={saveState}
              />
            </AppDialogMobileFooter>
      </AppDialogContent>
    </Dialog>
  );
}

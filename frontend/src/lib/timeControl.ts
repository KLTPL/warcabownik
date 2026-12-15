import type { TFunction } from "i18next";
import type { TimeControl } from "@warcabownik/shared";

const MINUTE = 60_000;
const SECOND = 1_000;

/** Clocks an invite offers, shortest first; untimed is offered apart. */
export const TIME_CONTROL_PRESETS: readonly TimeControl[] = [
  { initialMs: 1 * MINUTE, incrementMs: 0 },
  { initialMs: 3 * MINUTE, incrementMs: 2 * SECOND },
  { initialMs: 5 * MINUTE, incrementMs: 3 * SECOND },
  { initialMs: 10 * MINUTE, incrementMs: 5 * SECOND },
];

/** "5+3": minutes per player, plus seconds added each turn. */
export function formatTimeControl({
  initialMs,
  incrementMs,
}: TimeControl): string {
  return `${initialMs / MINUTE}+${incrementMs / SECOND}`;
}

/** "5+3", or "Untimed" for a game without a clock. */
export function timeControlText(
  t: TFunction,
  timeControl: TimeControl | null
): string {
  return timeControl ? formatTimeControl(timeControl) : t("invites.untimed");
}

export function sameTimeControl(
  a: TimeControl | null,
  b: TimeControl | null
): boolean {
  return a?.initialMs === b?.initialMs && a?.incrementMs === b?.incrementMs;
}

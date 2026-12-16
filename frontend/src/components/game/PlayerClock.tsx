import { useTranslation } from "react-i18next";
import { formatCountdown, useNow } from "@/hooks/useNow";

/** Under this much time left, the clock turns red. */
const LOW_TIME_MS = 10_000;
const TICK_MS = 250;

interface PlayerClockProps {
  /** Time left when the state arrived. */
  ms: number;
  /** When the state arrived, in ms of `Date.now()`. */
  receivedAt: number;
  /** Whether this clock counts down: the side to move's, in a game in progress. */
  running: boolean;
}

/**
 * One player's clock. Counts down from when the server's state arrived,
 * so a client clock set wrong doesn't change it; the server decides the
 * timeout.
 */
export function PlayerClock({ ms, receivedAt, running }: PlayerClockProps) {
  if (!running) return <ClockFace ms={ms} running={false} />;
  return <RunningClock ms={ms} receivedAt={receivedAt} />;
}

function RunningClock({ ms, receivedAt }: { ms: number; receivedAt: number }) {
  const now = useNow(TICK_MS);
  return <ClockFace ms={ms - Math.max(0, now - receivedAt)} running />;
}

function ClockFace({ ms, running }: { ms: number; running: boolean }) {
  const { t } = useTranslation();
  const time = formatCountdown(ms);
  const low = ms < LOW_TIME_MS;
  return (
    <span
      // Labelled, not live: a region read out every tick would drown the game.
      aria-label={t("game.timeLeft", { time })}
      className={`rounded-md px-2 py-0.5 font-mono text-base tabular-nums ${
        running ? "bg-primary/10 font-semibold" : "text-muted-foreground"
      } ${low ? "text-destructive" : ""}`}
    >
      {time}
    </span>
  );
}

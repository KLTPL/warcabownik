import type { ReactNode } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { Loader2, ArrowLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Side } from "@warcabownik/shared";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Board } from "@/components/Board";
import { OpponentAwayBanner } from "@/components/game/OpponentAwayBanner";
import { PlayerClock } from "@/components/game/PlayerClock";
import { useGame, type Board as BoardState } from "@/hooks/useGame";
import { useErrorMessage } from "@/i18n/errorKeys";

const PIECES_PER_SIDE = 12;

/** Pieces of one colour still on the board; 0 for a board that is not there yet. */
function countPieces(board: BoardState | null | undefined, white: boolean): number {
  if (!Array.isArray(board)) return 0;
  return board.reduce(
    (sum, row) =>
      sum +
      (Array.isArray(row)
        ? row.filter((cell) => (white ? cell === 1 || cell === 3 : cell === 2 || cell === 4)).length
        : 0),
    0
  );
}

interface PlayerStripProps {
  name: string;
  white: boolean;
  /** Opponent pieces this player has taken. */
  captured: number;
  /** Shown on the right when it is this player's moment: "Your move", "Thinking…". */
  state?: ReactNode;
  /** The player's clock, in a timed game. */
  clock?: ReactNode;
}

function Disc({ white, small = false }: { white: boolean; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 rounded-full ${small ? "size-2.5" : "size-4"} ${
        white
          ? "bg-[#f2eadb] shadow-[inset_0_-1px_0_rgb(90_70_40/0.35)] ring-1 ring-[#b5a283]"
          : "bg-[#2a2420] ring-1 ring-[#ece4d3]/60"
      }`}
    />
  );
}

/** One line per player: colour, name, the pieces they have taken, and whose moment it is. */
function PlayerStrip({ name, white, captured, state, clock }: PlayerStripProps) {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-10 w-full items-center gap-3 px-1">
      <Disc white={white} />
      <span className="font-medium">{name}</span>
      <span className="text-sm text-muted-foreground">
        {white ? t("game.sideWhite") : t("game.sideBlack")}
      </span>

      {/* The taken pieces sit in a tray, in the colour they were. */}
      <span className="flex flex-wrap items-center gap-0.5" title={t("game.capturedCount", { count: captured })}>
        <span className="sr-only">{t("game.capturedCount", { count: captured })}</span>
        {Array.from({ length: Math.min(captured, PIECES_PER_SIDE) }, (_, i) => (
          <Disc key={i} white={!white} small />
        ))}
      </span>

      <span className="ml-auto text-sm font-medium">{state}</span>
      {clock}
    </div>
  );
}

export function Game() {
  const { id } = useParams();
  const navigate = useNavigate();

  const {
    board,
    selectedPiece,
    errorPosition,
    moveError,
    status,
    gameStatus,
    winner,
    isAiThinking,
    isWinner,
    isLoser,
    myColor,
    isPvp,
    opponentName,
    isMyTurn,
    turn,
    clock,
    clockReceivedAt,
    opponentAwayUntil,
    handleSquareClick,
  } = useGame(id);

  const { t } = useTranslation();
  const translateError = useErrorMessage();
  const moveErrorMessage = translateError(moveError);

  // Until the server says otherwise the board is shown from white's side, so the strips follow it.
  const iAmWhite = myColor !== Side.BLACK;
  const whiteLeft = countPieces(board, true);
  const blackLeft = countPieces(board, false);
  const myCaptures = PIECES_PER_SIDE - (iAmWhite ? blackLeft : whiteLeft);
  const opponentCaptures = PIECES_PER_SIDE - (iAmWhite ? whiteLeft : blackLeft);

  const abandoned = gameStatus === "ABANDONED";
  const over = gameStatus === "FINISHED" || abandoned;
  const connected = status.kind === "connected";
  const myTurn = !over && connected && isMyTurn && !isAiThinking;
  const opponentAway = isPvp && !over && opponentAwayUntil !== null;

  // A side's clock at 0 means they lost on time: the server refuses moves at 0.
  const myClockMs = clock && (iAmWhite ? clock.whiteMs : clock.blackMs);
  const opponentClockMs = clock && (iAmWhite ? clock.blackMs : clock.whiteMs);
  const wonOnTime = isWinner && opponentClockMs === 0;
  const lostOnTime = isLoser && myClockMs === 0;
  const clockFor = (white: boolean) => {
    if (!clock) return undefined;
    const side = white ? Side.WHITE : Side.BLACK;
    return (
      <PlayerClock
        ms={white ? clock.whiteMs : clock.blackMs}
        receivedAt={clockReceivedAt}
        running={!over && turn === side}
      />
    );
  };

  const opponentState = over ? null : isPvp ? (
    !isMyTurn && connected ? (
      <span className="text-muted-foreground">{t("game.opponentTurn")}</span>
    ) : null
  ) : isAiThinking ? (
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden />
      {t("game.thinking")}
    </span>
  ) : null;

  const resultTitle = isWinner
    ? t("game.victory")
    : isLoser
      ? t("game.defeat")
      : abandoned
        ? t("game.abandonedTitle")
        : t("game.draw");

  const resultDetail = abandoned
    ? isWinner
      ? t("game.opponentLeft")
      : isLoser
        ? t("game.youLeft")
        : t("game.abandonedNoWinner")
    : wonOnTime
      ? t("game.timeoutWin")
      : lostOnTime
        ? t("game.timeoutLoss")
        : isWinner
          ? isPvp
            ? t("game.resultWinPlayer")
            : t("game.resultWin")
          : winner
            ? isPvp
              ? t("game.resultLossPlayer")
              : t("game.resultLoss")
            : t("game.resultDraw");

  const statusMessage =
    moveErrorMessage ??
    (status.kind === "connecting"
      ? t("game.statusConnecting")
      : status.kind === "error"
        ? t("game.statusError", { detail: status.detail })
        : null);
  const statusIsError = Boolean(moveErrorMessage) || status.kind === "error";

  return (
    <div className="mx-auto flex w-fit max-w-full flex-col items-stretch gap-2">
      <div className="flex items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 text-muted-foreground hover:text-foreground"
          onClick={() => navigate("/")}
        >
          <ArrowLeft /> {t("game.exit")}
        </Button>
        <span className="text-xs text-muted-foreground tabular-nums">
          {t("game.matchId", { id: id?.slice(0, 8) })}
        </span>
      </div>

      <PlayerStrip
        name={
          isPvp ? (opponentName ?? t("game.opponentPlayer")) : t("game.opponentAi")
        }
        white={!iAmWhite}
        captured={opponentCaptures}
        state={opponentState}
        clock={clockFor(!iAmWhite)}
      />

      {/* Height-bound too, so the board, both strips and the status line fit one screen. */}
      <Board
        board={board}
        myColor={myColor}
        selectedPiece={selectedPiece}
        errorPosition={errorPosition}
        onSquareClick={handleSquareClick}
        className="w-[min(calc(100vw-2rem),calc(100dvh-22rem),40rem)] min-w-[280px]"
      />

      <PlayerStrip
        name={t("game.you")}
        white={iAmWhite}
        captured={myCaptures}
        state={myTurn ? <span className="text-primary">{t("game.yourTurn")}</span> : null}
        clock={clockFor(iAmWhite)}
      />

      {opponentAway && <OpponentAwayBanner until={opponentAwayUntil} />}

      {over ? (
        // The result sits under the board, so the final position stays in full view.
        <section
          role="status"
          className={`mt-1 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border border-l-4 bg-card px-5 py-4 ${
            isWinner ? "border-l-success" : isLoser ? "border-l-destructive" : "border-l-muted-foreground"
          }`}
        >
          <div className="mr-auto">
            <h1 className="text-2xl font-bold">{resultTitle}</h1>
            <p className="text-sm text-muted-foreground">{resultDetail}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/history" className={buttonVariants({ variant: "outline" })}>
              {t("game.viewHistory")}
            </Link>
            <Button onClick={() => navigate("/")}>{t("common.backToDashboard")}</Button>
          </div>
        </section>
      ) : (
        <p
          aria-live="polite"
          className={`min-h-6 px-1 text-sm ${statusIsError ? "text-destructive" : "text-muted-foreground"}`}
        >
          {statusMessage}
        </p>
      )}
    </div>
  );
}

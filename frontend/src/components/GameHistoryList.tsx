import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/ui/button-variants";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/i18n-context";
import { decodeJwtPayload } from "@/lib/jwt";
import type { Language } from "@/i18n";
import type { GameHistoryItemDto } from "@/api/models";

interface GameHistoryListProps {
  games: GameHistoryItemDto[];
  /** Off where the page already has its own way to start a game. */
  showStartAction?: boolean;
}

type Result = "win" | "loss" | "draw" | "inProgress" | "abandoned";

const DATE_LOCALES: Record<Language, string> = {
  en: "en-GB",
  pl: "pl-PL",
};

// The bar beside the result word; the word itself carries the meaning.
const RESULT_BAR: Record<Result, string> = {
  win: "bg-success",
  loss: "bg-destructive",
  draw: "bg-muted-foreground",
  inProgress: "bg-primary",
  abandoned: "bg-muted-foreground/40",
};

const formatDate = (dateString: string, lang: Language) => {
  if (!dateString) return null;
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(DATE_LOCALES[lang], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** Pieces left on the stored board; null when the JSON is missing or not a board. */
function countPieces(boardStateJson: string | undefined): { white: number; black: number } | null {
  if (!boardStateJson) return null;
  try {
    const rows: unknown = JSON.parse(boardStateJson);
    if (!Array.isArray(rows)) return null;
    let white = 0;
    let black = 0;
    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      for (const cell of row) {
        if (cell === "w" || cell === "W") white++;
        else if (cell === "b" || cell === "B") black++;
      }
    }
    // No pieces at all is not a real position: an empty or placeholder board.
    return white + black > 0 ? { white, black } : null;
  } catch {
    return null;
  }
}

// Swagger describes the id fields as free-form objects, so the generated
// model cannot promise strings. Narrow them once, here.
const asId = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;

function describeGame(game: GameHistoryItemDto, myId: string | null) {
  const whiteId = asId(game.whitePlayerId);
  const blackId = asId(game.blackPlayerId);
  const winnerId = asId(game.winnerId);

  const myColor = myId && whiteId === myId ? "white" : myId && blackId === myId ? "black" : null;
  const opponentId = myColor === "white" ? blackId : myColor === "black" ? whiteId : null;

  let result: Result;
  if (game.status === "IN_PROGRESS") result = "inProgress";
  else if (game.status === "ABANDONED") result = "abandoned";
  else if (!winnerId) result = "draw";
  else result = winnerId === myId ? "win" : "loss";

  const pieces = countPieces(game.boardStateJson);
  const mine = pieces && myColor ? pieces[myColor] : null;
  const theirs = pieces && myColor ? pieces[myColor === "white" ? "black" : "white"] : null;

  return { result, myColor, opponentIsAi: opponentId === null, mine, theirs };
}

function Disc({ white }: { white: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block size-3 shrink-0 rounded-full ring-1 ${
        white ? "bg-[#f2eadb] ring-[#b5a283]" : "bg-[#2a2420] ring-[#ece4d3]/60"
      }`}
    />
  );
}

export function GameHistoryList({ games, showStartAction = true }: GameHistoryListProps) {
  const { t } = useTranslation();
  const { lang } = useLanguage();
  const { token } = useAuth();
  const myId = token ? (decodeJwtPayload(token)?.sub ?? null) : null;

  if (!games || games.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="text-lg font-semibold">{t("history.emptyTitle")}</p>
        <p className="max-w-prose text-muted-foreground">{t("history.emptyBody")}</p>
        {showStartAction && (
          <Link to="/" className={buttonVariants()}>
            {t("history.startGame")}
          </Link>
        )}
      </div>
    );
  }

  const rows = games.map((game) => {
    const info = describeGame(game, myId);
    return {
      game,
      ...info,
      date: formatDate(game.createdAt, lang) ?? t("common.notAvailable"),
      color: info.myColor ? t(info.myColor === "white" ? "history.white" : "history.black") : "—",
      opponent: info.opponentIsAi ? t("history.opponentAi") : t("history.opponentPlayer"),
      action: info.result === "inProgress" ? t("history.resume") : t("history.open"),
    };
  });

  return (
    <>
      {/* Wide screens: a real table, one game per row, columns that line up for scanning. */}
      <table className="hidden w-full text-left md:table">
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            <th scope="col" className="py-3 pr-4 font-medium">{t("history.colResult")}</th>
            <th scope="col" className="py-3 pr-4 font-medium">{t("history.colColor")}</th>
            <th scope="col" className="py-3 pr-4 font-medium">{t("history.colOpponent")}</th>
            <th scope="col" className="py-3 pr-4 text-right font-medium">{t("history.colPieces")}</th>
            <th scope="col" className="py-3 pr-4 font-medium">{t("history.colDate")}</th>
            <th scope="col" className="py-3 font-medium">
              <span className="sr-only">{t("history.colAction")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.game.id} className="border-b last:border-b-0 transition-colors hover:bg-muted/40">
              <td className="py-3 pr-4">
                <span className="flex items-center gap-3 font-medium">
                  <span aria-hidden className={`h-5 w-1 rounded-full ${RESULT_BAR[row.result]}`} />
                  {t(`history.${row.result}`)}
                </span>
              </td>
              <td className="py-3 pr-4">
                <span className="flex items-center gap-2 text-muted-foreground">
                  {row.myColor && <Disc white={row.myColor === "white"} />}
                  {row.color}
                </span>
              </td>
              <td className="py-3 pr-4">{row.opponent}</td>
              <td className="py-3 pr-4 text-right tabular-nums">
                {row.mine !== null && row.theirs !== null ? (
                  <span aria-label={t("history.piecesLabel", { mine: row.mine, theirs: row.theirs })}>
                    {row.mine} : {row.theirs}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td className="py-3 pr-4 text-muted-foreground tabular-nums">{row.date}</td>
              <td className="py-3 text-right">
                <Link
                  to={`/game/${row.game.id}`}
                  className={buttonVariants({ variant: row.result === "inProgress" ? "outline" : "ghost", size: "sm" })}
                >
                  {row.action}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Phones: each game is one link, result and date on top, details under it. */}
      <ul className="divide-y md:hidden">
        {rows.map((row) => (
          <li key={row.game.id}>
            <Link
              to={`/game/${row.game.id}`}
              className="flex items-stretch gap-3 rounded-md py-3 transition-colors active:bg-muted/40"
            >
              <span aria-hidden className={`w-1 shrink-0 rounded-full ${RESULT_BAR[row.result]}`} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{t(`history.${row.result}`)}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{row.date}</span>
                </span>
                <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    {row.myColor && <Disc white={row.myColor === "white"} />}
                    {row.color}
                  </span>
                  <span>{row.opponent}</span>
                  {row.mine !== null && row.theirs !== null && (
                    <span
                      className="tabular-nums"
                      aria-label={t("history.piecesLabel", { mine: row.mine, theirs: row.theirs })}
                    >
                      {t("history.colPieces")} {row.mine} : {row.theirs}
                    </span>
                  )}
                  <span className="ml-auto font-medium text-foreground">{row.action}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

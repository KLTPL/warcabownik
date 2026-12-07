import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { GameHistoryList } from "@/components/GameHistoryList";
import { useGameControllerGetHistory } from "../api/endpoints/game/game";
import type { GameHistoryItemDto } from "../api/models";

export function GameHistory() {
  const [page, setPage] = useState(1);
  const [accumulatedGames, setAccumulatedGames] = useState<
    GameHistoryItemDto[]
  >([]);
  const [foldedPage, setFoldedPage] = useState(0);

  const { t } = useTranslation();

  const { data, isLoading, isError } = useGameControllerGetHistory({ page, limit: 10 });

  // Each page is folded into the running list while rendering rather than from
  // an effect, so the list never paints one frame behind the fetched data.
  // `foldedPage` makes it idempotent: a refetch of a page already folded in
  // cannot append it twice.
  if (data?.games && data.page !== foldedPage) {
    setFoldedPage(data.page);
    setAccumulatedGames(
      data.page === 1 ? data.games : [...accumulatedGames, ...data.games]
    );
  }

  const hasMore = data ? data.page < data.totalPages : false;
  // Before the first page arrives an empty list means "not yet", not "no games".
  const firstLoad = accumulatedGames.length === 0 && (isLoading || isError);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{t("history.title")}</h1>
        <p className="text-muted-foreground">{t("history.description")}</p>
      </header>

      <section className="rounded-xl border bg-card px-4 sm:px-6 py-2">
        {firstLoad ? (
          <p
            role={isError ? "alert" : "status"}
            className={`flex items-center gap-2 py-6 ${isError ? "text-destructive" : "text-muted-foreground"}`}
          >
            {!isError && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {isError ? t("history.loadError") : t("history.loading")}
          </p>
        ) : (
          <GameHistoryList games={accumulatedGames} />
        )}
      </section>

      {hasMore && (
        <Button
          onClick={() => setPage((p) => p + 1)}
          variant="outline"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="animate-spin motion-reduce:animate-none" />
              {t("history.loading")}
            </>
          ) : (
            t("history.loadMore")
          )}
        </Button>
      )}
    </div>
  );
}

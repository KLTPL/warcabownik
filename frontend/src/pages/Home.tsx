import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bot, Users, History, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Side } from "@warcabownik/shared";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/context/auth-context";
import { Board } from "@/components/Board";
import { GameHistoryList } from "@/components/GameHistoryList";
import { FriendsSummaryCard } from "@/components/friends/FriendsSummaryCard";
import type { Board as BoardState, BoardCell } from "@/hooks/useGame";
import { useGameControllerGetHistory, useGameControllerCreateAiGame } from "../api/endpoints/game/game";
import { CreateAiGameDtoSide } from "../api/models";

// A mid-game position for the landing board, rank 8 at the top as white sees it.
const HERO_ROWS = [
  "b.b...b.",
  ".b...b.b",
  "b...b...",
  "...b.w..",
  "..w...B.",
  ".w.w...w",
  "w...w.W.",
  ".w...w..",
];
const CELL: Record<string, BoardCell> = { w: 1, b: 2, W: 3, B: 4 };
const HERO_POSITION: BoardState = [...HERO_ROWS]
  .reverse()
  .map((row) => [...row].map((char) => CELL[char] ?? 0));

const RECENT_LIMIT = 3;

/** A large playing piece used as a radio button for the side picker. */
function SideToken({
  white,
  checked,
  label,
  onSelect,
}: {
  white: boolean;
  checked: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={`flex flex-1 items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors duration-150 ${
        checked
          ? "border-primary bg-primary/10 text-foreground"
          : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
      }`}
    >
      <span aria-hidden className={`piece ${white ? "piece--ivory" : "piece--ebony"} size-10! shrink-0`} />
      <span className="font-medium">{label}</span>
    </button>
  );
}

export function Home() {
  const { isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const { data: historyData, isLoading: historyLoading } = useGameControllerGetHistory(
    { page: 1, limit: RECENT_LIMIT },
    { query: { enabled: isLoggedIn } }
  );

  const createAiGameMutation = useGameControllerCreateAiGame();
  const [selectedSide, setSelectedSide] = useState<CreateAiGameDtoSide>(
    CreateAiGameDtoSide.WHITE
  );

  const handlePlayAI = async () => {
    try {
      const response = await createAiGameMutation.mutateAsync({
        data: { side: selectedSide },
      });

      if (response?.id) {
        navigate(`/game/${response.id}`);
      }
    } catch (error) {
      console.error("Błąd tworzenia gry", error);
    }
  };

  if (!isLoggedIn) {
    const features = [
      { icon: Bot, title: t("home.featureAiTitle"), body: t("home.featureAiBody") },
      { icon: Users, title: t("home.featureMultiplayerTitle"), body: t("home.featureMultiplayerBody") },
      { icon: History, title: t("home.featureHistoryTitle"), body: t("home.featureHistoryBody") },
    ];

    return (
      <div className="mx-auto max-w-6xl space-y-16 py-4 lg:py-10">
        <section className="grid items-center gap-10 lg:grid-cols-[1fr_minmax(0,30rem)] lg:gap-16">
          <div className="max-w-xl space-y-6">
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl sm:leading-[1.05]">
              {t("home.heroTitle")}
            </h1>
            <p className="text-lg text-muted-foreground">{t("home.heroSubtitle")}</p>
            <Link to="/auth" className={buttonVariants({ size: "lg" })}>
              {t("home.signInToPlay")}
            </Link>
          </div>

          <Board
            board={HERO_POSITION}
            myColor={Side.WHITE}
            className="board-settle mx-auto w-full max-w-[30rem]"
          />
        </section>

        <ul className="grid gap-8 border-t pt-10 md:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <li key={title} className="space-y-2">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold">
                <Icon className="size-5 text-primary" aria-hidden />
                {title}
              </h2>
              <p className="text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const recentGames = historyData?.games || [];

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <section className="space-y-5">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight">{t("home.newGameTitle")}</h1>
          <p className="text-muted-foreground">{t("home.newGameBody")}</p>
        </header>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
          <div
            role="radiogroup"
            aria-label={t("home.chooseSide")}
            className="flex flex-1 gap-3 sm:max-w-md"
          >
            <SideToken
              white
              checked={selectedSide === CreateAiGameDtoSide.WHITE}
              label={t("home.sideWhite")}
              onSelect={() => setSelectedSide(CreateAiGameDtoSide.WHITE)}
            />
            <SideToken
              white={false}
              checked={selectedSide === CreateAiGameDtoSide.BLACK}
              label={t("home.sideBlack")}
              onSelect={() => setSelectedSide(CreateAiGameDtoSide.BLACK)}
            />
          </div>
          <Button
            size="lg"
            className="h-auto min-h-11 sm:px-8"
            onClick={handlePlayAI}
            disabled={createAiGameMutation.isPending}
          >
            {createAiGameMutation.isPending ? (
              <>
                <Loader2 className="animate-spin motion-reduce:animate-none" />
                {t("home.creatingMatch")}
              </>
            ) : (
              t("home.playVsAi")
            )}
          </Button>
        </div>

        {createAiGameMutation.isError && (
          <p role="alert" className="text-sm text-destructive">
            {t("home.createError")}
          </p>
        )}

        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="size-4" aria-hidden />
          {t("home.multiplayerSoon")}
          <span className="rounded-full border px-2 py-0.5 text-xs">{t("home.multiplayerBadge")}</span>
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader className="flex flex-row items-baseline justify-between gap-4">
            <CardTitle className="text-xl font-semibold">{t("home.recentMatches")}</CardTitle>
            <Link
              to="/history"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("home.viewFullHistory")}
            </Link>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <p role="status" className="flex items-center gap-2 py-4 text-muted-foreground">
                <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
                {t("history.loading")}
              </p>
            ) : (
              <GameHistoryList games={recentGames} showStartAction={false} />
            )}
          </CardContent>
        </Card>

        <FriendsSummaryCard />
      </div>
    </div>
  );
}

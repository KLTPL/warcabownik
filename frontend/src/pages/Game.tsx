import { useParams, useNavigate } from "react-router-dom";
import { Loader2, Trophy, Frown, ArrowLeft, Swords, Bot } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Board } from "@/components/Board";
import { useGame } from "@/hooks/useGame";
import { useErrorMessage } from "@/i18n/errorKeys";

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
    handleSquareClick,
  } = useGame(id);

  const { t } = useTranslation();
  const translateError = useErrorMessage();
  const moveErrorMessage = translateError(moveError);

  return (
    <div className="max-w-4xl mx-auto mt-4 px-4 space-y-6 flex flex-col items-center">
      {/* Headline and return button */}
      <div className="w-full flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          className="gap-2 text-muted-foreground hover:text-foreground"
          onClick={() => navigate("/")}
        >
          <ArrowLeft className="w-4 h-4" /> {t("game.exit")}
        </Button>

        <Badge variant="outline" className="px-3 py-1 font-mono text-xs gap-1">
          <Swords className="w-3.5 h-3.5 text-primary" />{" "}
          {t("game.matchId", { id: id?.slice(0, 8) })}
        </Badge>
      </div>

      {/* State Indicator */}
      <div className="h-10 flex items-center justify-center">
        {isAiThinking ? (
          <Badge className="px-4 py-1.5 text-sm gap-2 bg-blue-500/10 text-blue-600 border border-blue-500/20 animate-pulse">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{t("game.aiThinking")}</span>
          </Badge>
        ) : (
          <Badge
            variant={
              status.kind === "error" || moveErrorMessage
                ? "destructive"
                : "secondary"
            }
            className="px-4 py-1.5 text-xs font-medium"
          >
            {moveErrorMessage ??
              (status.kind === "connecting"
                ? t("game.statusConnecting")
                : status.kind === "connected"
                  ? t("game.statusConnected")
                  : t("game.statusError", { detail: status.detail }))}
          </Badge>
        )}
      </div>

      {/* Board: width follows the viewport so it always fits on screen */}
      <div className="relative">
        <Board
          board={board}
          myColor={myColor}
          selectedPiece={selectedPiece}
          errorPosition={errorPosition}
          onSquareClick={handleSquareClick}
          className="w-[min(92vw,calc(100dvh-14rem),640px)] min-w-[280px]"
        />

        {/* Endgame Model */}
        {gameStatus === "FINISHED" && (
          <div className="absolute inset-0 bg-background/80 backdrop-blur-md flex items-center justify-center z-20 p-4">
            <Card className="w-full max-w-sm p-6 text-center border-2 shadow-2xl space-y-4 animate-in zoom-in-95">
              <div className="p-3 rounded-full w-fit mx-auto bg-primary/10">
                {isWinner ? (
                  <Trophy className="w-10 h-10 text-amber-500 animate-bounce" />
                ) : isLoser ? (
                  <Frown className="w-10 h-10 text-destructive" />
                ) : (
                  <Bot className="w-10 h-10 text-muted-foreground" />
                )}
              </div>

              <CardHeader className="p-0">
                <CardTitle className="text-2xl font-black">
                  {isWinner
                    ? t("game.victory")
                    : isLoser
                      ? t("game.defeat")
                      : t("game.draw")}
                </CardTitle>
              </CardHeader>

              <div className="text-sm text-muted-foreground">
                {winner ? (
                  <p>
                    {t("game.winnerLabel")}{" "}
                    <span className="font-semibold text-foreground">
                      {isWinner ? t("game.winnerYou") : t("game.winnerAi")}
                    </span>
                  </p>
                ) : (
                  <p>{t("game.endedInDraw")}</p>
                )}
              </div>

              <Button onClick={() => navigate("/")} className="w-full">
                {t("common.backToDashboard")}
              </Button>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
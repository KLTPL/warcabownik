import { useTranslation } from "react-i18next";

export type PickableSide = "WHITE" | "BLACK" | "RANDOM";

interface SidePickerProps<T extends PickableSide> {
  value: T;
  onChange: (side: T) => void;
  /** The sides on offer, in order. */
  options: readonly T[];
  label: string;
}

/** The pieces a side plays; random shows one of each. */
function SideSwatch({ side }: { side: PickableSide }) {
  if (side === "RANDOM") {
    return (
      <span aria-hidden className="flex">
        <span className="piece piece--ivory size-8!" />
        <span className="piece piece--ebony size-8! -ml-4" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={`piece ${side === "WHITE" ? "piece--ivory" : "piece--ebony"} size-8!`}
    />
  );
}

/** Which colour to play, as large pieces acting as radio buttons. */
export function SidePicker<T extends PickableSide>({
  value,
  onChange,
  options,
  label,
}: SidePickerProps<T>) {
  const { t } = useTranslation();
  const labels: Record<PickableSide, string> = {
    WHITE: t("home.sideWhite"),
    BLACK: t("home.sideBlack"),
    RANDOM: t("invites.sideRandom"),
  };

  return (
    <div role="radiogroup" aria-label={label} className="flex gap-2">
      {options.map((side) => (
        <button
          key={side}
          type="button"
          role="radio"
          aria-checked={value === side}
          onClick={() => onChange(side)}
          className={`flex flex-1 flex-col items-center gap-2 rounded-xl border px-3 py-3 text-sm transition-colors duration-150 ${
            value === side
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
          }`}
        >
          <SideSwatch side={side} />
          <span className="font-medium">{labels[side]}</span>
        </button>
      ))}
    </div>
  );
}

import type { TimeControl } from "@warcabownik/shared";
import { useTranslation } from "react-i18next";
import {
  sameTimeControl,
  TIME_CONTROL_PRESETS,
  timeControlText,
} from "@/lib/timeControl";

const OPTIONS: readonly (TimeControl | null)[] = [
  null,
  ...TIME_CONTROL_PRESETS,
];

interface TimeControlPickerProps {
  /** Null for an untimed game. */
  value: TimeControl | null;
  onChange: (timeControl: TimeControl | null) => void;
  label: string;
}

/** The game's clock, as a row of radio buttons: untimed, then the presets. */
export function TimeControlPicker({
  value,
  onChange,
  label,
}: TimeControlPickerProps) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {OPTIONS.map((option) => {
        const checked = sameTimeControl(option, value);
        const text = timeControlText(t, option);
        return (
          <button
            key={text}
            type="button"
            role="radio"
            aria-checked={checked}
            onClick={() => onChange(option)}
            className={`min-w-14 flex-1 rounded-xl border px-3 py-2 text-sm font-medium tabular-nums transition-colors duration-150 ${
              checked
                ? "border-primary bg-primary/10 text-foreground"
                : "border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground"
            }`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}

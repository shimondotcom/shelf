import { useState } from "react";
import { Calendar as CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { dateFnsOptions, dir, formatDate, t } from "@/i18n";
import { parseDueDate, toDateOnly } from "@/lib/loanDates";

/**
 * Date picker in Shelf's own style, instead of the browser's.
 *
 * Props: value and min are date-only strings ("2027-01-25"), onChange(string),
 * optional: allow having no date (value "").
 */
export default function DateField({ id, value, onChange, min, optional = false }) {
  const [open, setOpen] = useState(false);
  const selected = value ? parseDueDate(value) : undefined;
  const minDate = min ? parseDueDate(min) : undefined;

  const pick = (date) => {
    onChange(date ? toDateOnly(date) : "");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className="w-full justify-between px-3 text-base md:text-sm font-normal">
          {selected ? formatDate(selected, "MMMM d, yyyy") : <span className="text-muted-foreground">{t("Choose a date")}</span>}
          <CalendarIcon className="w-4 h-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      {/* Opens upwards, so the buttons under the field stay visible. */}
      <PopoverContent side="top" align="start" collisionPadding={8} className="w-auto p-0">
        <Calendar
          mode="single"
          required
          selected={selected}
          onSelect={pick}
          defaultMonth={selected || minDate}
          fromDate={minDate}
          initialFocus
          dir={dir}
          {...dateFnsOptions()}
          labels={{ labelPrevious: () => t("Previous month"), labelNext: () => t("Next month") }}
        />
        {optional && selected && (
          <div className="border-t border-border p-1">
            <Button type="button" variant="ghost" size="sm" className="w-full font-normal" onClick={() => pick(null)}>
              {t("No return date")}
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

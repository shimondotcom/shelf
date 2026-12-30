import { ChevronDown, Check } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
  DrawerClose,
} from "@/components/ui/drawer";
import { t } from "@/i18n";

/**
 * A select control that renders the standard dropdown on desktop and a
 * vaul bottom drawer on mobile (better touch ergonomics).
 *
 * Props:
 *  - value, onValueChange
 *  - options: [{ value, label }]
 *  - placeholder, label, triggerClassName
 */
export default function ResponsiveSelect({
  value,
  onValueChange,
  options,
  placeholder = t("Select"),
  label,
  triggerClassName = "",
}) {
  const isMobile = useIsMobile();
  const selected = options.find((o) => o.value === value);

  if (!isMobile) {
    return (
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger aria-label={label} className={triggerClassName}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Drawer>
      <DrawerTrigger asChild>
        <Button
          variant="outline"
          aria-label={label && selected ? `${label}: ${selected.label}` : label}
          className={`justify-between font-normal min-touch ${triggerClassName}`}
        >
          <span className={selected ? "" : "text-muted-foreground"}>
            {selected ? selected.label : placeholder}
          </span>
          <ChevronDown className="w-4 h-4 opacity-50" />
        </Button>
      </DrawerTrigger>
      <DrawerContent className="safe-bottom">
        <DrawerHeader>
          <DrawerTitle>{label || placeholder}</DrawerTitle>
        </DrawerHeader>
        <div className="px-2 pb-2 max-h-[60dvh] overflow-y-auto">
          {options.map((o) => (
            <DrawerClose asChild key={o.value}>
              <button
                onClick={() => onValueChange(o.value)}
                className="w-full flex items-center justify-between gap-2 px-4 py-3 min-touch rounded-lg text-start text-sm hover:bg-accent"
              >
                <span>{o.label}</span>
                {o.value === value && <Check className="w-4 h-4 text-primary" />}
              </button>
            </DrawerClose>
          ))}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
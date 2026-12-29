import { BookOpen, ChevronDown, Library, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { t } from "@/i18n";

// The one button that adds books on My shelf. It asks whether it's one book or a whole shelf:
// a camera icon next to "Add Book" didn't tell people what it did (Shimon, December 2026).
export default function AddBooksMenu({ onAddBook, onScanShelf, size = "sm", align = "end" }) {
  const ways = [
    { icon: BookOpen, title: t("One book"), hint: t("Scan its barcode or type it in"), onClick: onAddBook },
    { icon: Library, title: t("A whole shelf"), hint: t("Or a few books at once, from one photo"), onClick: onScanShelf },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size={size} className="gap-1.5">
          <Plus className="w-4 h-4" /> {t("Add books")} <ChevronDown className="w-3.5 h-3.5 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-72 max-w-[calc(100vw-2rem)]">
        {ways.map(({ icon: Icon, title, hint, onClick }) => (
          <DropdownMenuItem key={title} onClick={onClick} className="items-start gap-3 px-3 py-3">
            <Icon className="w-5 h-5 mt-0.5 shrink-0 text-primary" />
            <span className="min-w-0">
              <span className="block font-medium">{title}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

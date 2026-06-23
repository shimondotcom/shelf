import { useState } from "react";
import { Plus, MapPin, ChevronDown, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function LibrarySelector({ libraries, selectedLibrary, onSelect, onAddNew, onDelete }) {
  const [isOpen, setIsOpen] = useState(false);

  const currentLibrary = libraries.find(l => l.id === selectedLibrary) || libraries[0];

  if (!currentLibrary) return null;

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 h-9">
          <MapPin className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{currentLibrary.name}</span>
          {libraries.length > 1 && <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {libraries.map((library) => (
          <DropdownMenuItem
            key={library.id}
            onClick={() => {
              onSelect(library.id);
              setIsOpen(false);
            }}
            className="flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
              <span>{library.name}</span>
            </div>
            {library.id === selectedLibrary && <Check className="w-3.5 h-3.5" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onAddNew} className="text-primary">
          <Plus className="w-3.5 h-3.5 mr-2" />
          Add New Location
        </DropdownMenuItem>
        {libraries.length > 1 && selectedLibrary && (
          <DropdownMenuItem
            onClick={() => {
              if (onDelete) onDelete(selectedLibrary);
              setIsOpen(false);
            }}
            className="text-destructive"
          >
            <X className="w-3.5 h-3.5 mr-2" />
            Delete This Location
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
import { useState } from "react";
import { Plus, MapPin, ChevronDown, Check, X, Home, Building, Plane, School, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const categoryIcons = {
  home: Home,
  office: Building,
  vacation: Plane,
  school: School,
  community: BookOpen,
};

const getCategoryFromName = (name) => {
  const lowerName = (name || "").toLowerCase();
  if (lowerName.includes("home")) return "home";
  if (lowerName.includes("office") || lowerName.includes("work")) return "office";
  if (lowerName.includes("vacation") || lowerName.includes("holiday")) return "vacation";
  if (lowerName.includes("school") || lowerName.includes("university")) return "school";
  if (lowerName.includes("community") || lowerName.includes("library")) return "community";
  return "other";
};

export default function LibrarySelector({ libraries, selectedLibrary, onSelect, onAddNew, onDelete }) {
  const [isOpen, setIsOpen] = useState(false);

  const currentLibrary = libraries.find(l => l.id === selectedLibrary) || libraries[0];

  if (!currentLibrary) return null;

  const currentCategory = getCategoryFromName(currentLibrary.name);
  const CurrentIcon = categoryIcons[currentCategory] || MapPin;

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 h-9">
          <CurrentIcon className="w-4 h-4 text-muted-foreground" />
          <span className="font-medium">{currentLibrary.name}</span>
          {libraries.length > 1 && <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        {libraries.map((library) => {
          const cat = getCategoryFromName(library.name);
          const Icon = categoryIcons[cat] || MapPin;
          return (
            <DropdownMenuItem
              key={library.id}
              onClick={() => {
                onSelect(library.id);
                setIsOpen(false);
              }}
              className="flex items-center justify-between"
            >
              <div className="flex items-center gap-2">
                <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                <span>{library.name}</span>
              </div>
              {library.id === selectedLibrary && <Check className="w-3.5 h-3.5" />}
            </DropdownMenuItem>
          );
        })}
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
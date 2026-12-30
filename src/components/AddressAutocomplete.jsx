import { useState, useRef, useEffect } from "react";
import { MapPin } from "lucide-react";
import { api } from "@/api/client";
import { Input } from "@/components/ui/input";

const showList = (list) => list?.scrollIntoView({ block: "nearest" });

export default function AddressAutocomplete({ value, onChange, onSelect, placeholder, className }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef(null);
  const typed = useRef("");
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleChange = (e) => {
    const val = e.target.value;
    onChange(val);
    typed.current = val;
    clearTimeout(debounceRef.current);
    if (!val.trim()) { setSuggestions([]); setOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.functions.invoke("placesAutocomplete", { input: val });
        if (typed.current !== val) return; // they typed on, or chose one
        const preds = res.data?.predictions || [];
        setSuggestions(preds);
        setOpen(preds.length > 0);
      } catch (err) {
        console.error("Autocomplete error:", err);
      }
    }, 350);
  };

  const handleSelect = (description) => {
    typed.current = description;
    onChange(description);
    onSelect?.(description);
    setSuggestions([]);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPin className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <Input
          value={value}
          onChange={handleChange}
          placeholder={placeholder}
          className={`ps-9 ${className || ""}`}
        />
      </div>
      {open && suggestions.length > 0 && (
        // In the page, not over it: a window that scrolls would cut it off.
        <ul ref={showList} className="mt-1 bg-card border border-border rounded-lg shadow-lg overflow-hidden">
          {suggestions.map((s) => (
            <li
              key={s.place_id}
              className="flex items-center gap-2 px-4 py-2.5 text-sm cursor-pointer hover:bg-accent transition-colors"
              onMouseDown={() => handleSelect(s.description)}
            >
              <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              {s.description}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
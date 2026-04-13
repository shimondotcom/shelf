import { useState, useRef, useEffect } from "react";
import { MapPin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Input } from "@/components/ui/input";

export default function AddressAutocomplete({ value, onChange, onSelect, placeholder, className }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef(null);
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
    clearTimeout(debounceRef.current);
    if (!val.trim()) { setSuggestions([]); setOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await base44.functions.invoke("placesAutocomplete", { input: val });
        const preds = res.data?.predictions || [];
        setSuggestions(preds);
        setOpen(preds.length > 0);
      } catch (err) {
        console.error("Autocomplete error:", err);
      }
    }, 350);
  };

  const handleSelect = (description) => {
    onChange(description);
    onSelect?.(description);
    setSuggestions([]);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <Input
          value={value}
          onChange={handleChange}
          placeholder={placeholder}
          className={`pl-9 ${className || ""}`}
        />
      </div>
      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 w-full mt-1 bg-card border border-border rounded-lg shadow-lg overflow-hidden">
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
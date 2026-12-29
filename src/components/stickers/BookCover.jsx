import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export default function BookCover({ url, className }) {
  return (
    <span className={cn("block shrink-0 aspect-[2/3] overflow-hidden bg-accent shadow-sm", className)}>
      {url
        ? <img src={url} alt="" className="w-full h-full object-cover" />
        : <span className="w-full h-full flex items-center justify-center text-accent-foreground/60"><BookOpen className="w-1/3 h-1/3" /></span>}
    </span>
  );
}

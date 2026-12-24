import { UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";

// A group's photo, or an icon until it has one. `className` sets the size and corners.
export default function GroupPhoto({ url, className }) {
  return (
    <span className={cn("shrink-0 bg-accent flex items-center justify-center overflow-hidden", className)}>
      {url
        ? <img src={url} alt="" className="w-full h-full object-cover" />
        : <UsersRound className="w-2/5 h-2/5 text-primary" />}
    </span>
  );
}

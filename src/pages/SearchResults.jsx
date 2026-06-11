import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import NearbyLibraries from "../components/NearbyLibraries";

export default function SearchResults() {
  const urlParams = new URLSearchParams(window.location.search);
  const address = urlParams.get("address") || "";

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link to="/my-library">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground hidden sm:inline-flex">My Library</Button>
            </Link>
            <Link to="/my-library">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">Get Started</Button>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="mb-6">
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground -ml-2">
              <ArrowLeft className="w-4 h-4" />
              Back to search
            </Button>
          </Link>
          <h1 className="font-fraunces text-2xl md:text-3xl font-light mt-2">
            Shelves near <span className="italic text-primary">{address}</span>
          </h1>
        </div>

        <NearbyLibraries address={address} />
      </div>
    </div>
  );
}
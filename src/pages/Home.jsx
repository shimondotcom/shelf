import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, MapPin, BookOpen, ArrowRight } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import NearbyLibraries from "../components/NearbyLibraries";

export default function Home() {
  const [address, setAddress] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [searched, setSearched] = useState(false);
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    if (address.trim()) {
      setSearchQuery(address.trim());
      setSearched(true);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <nav className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">📚</span>
            <span className="font-fraunces text-xl font-semibold text-primary">Shelf</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link to="/my-library">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground">My Library</Button>
            </Link>
            <Link to="/my-library">
              <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">Get Started</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <div className="max-w-3xl mx-auto px-4 pt-20 pb-12 text-center">
        <div className="text-6xl mb-6">📚</div>
        <h1 className="font-fraunces text-5xl md:text-6xl font-light text-foreground mb-4 leading-tight">
          Borrow books from<br />
          <span className="italic text-primary">your neighbors</span>
        </h1>
        <p className="text-muted-foreground text-lg mb-10 font-light max-w-xl mx-auto">
          Search nearby shelves and discover what your community is reading. Share your own collection with friends.
        </p>

        {/* Search */}
        <form onSubmit={handleSearch} className="flex gap-2 max-w-xl mx-auto">
          <div className="relative flex-1">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Enter an address or neighborhood..."
              className="pl-9 h-12 bg-card border-border text-base"
            />
          </div>
          <Button type="submit" className="h-12 px-6 bg-primary text-primary-foreground hover:bg-primary/90">
            <Search className="w-4 h-4 mr-2" />
            Search
          </Button>
        </form>
      </div>

      {/* Results or empty state */}
      <div className="max-w-5xl mx-auto px-4 pb-20">
        {searched ? (
          <NearbyLibraries address={searchQuery} />
        ) : (
          <div className="text-center py-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-3xl mx-auto">
              {[
                { icon: "🔍", title: "Discover nearby", desc: "Search by address to find shelves in your neighborhood" },
                { icon: "📖", title: "Borrow freely", desc: "Request books from neighbors and return when done" },
                { icon: "🏡", title: "Share your shelf", desc: "Add your own books and lend them to friends" },
              ].map((item) => (
                <div key={item.title} className="bg-card border border-border rounded-xl p-6 text-left">
                  <div className="text-3xl mb-3">{item.icon}</div>
                  <h3 className="font-fraunces text-lg font-medium mb-1">{item.title}</h3>
                  <p className="text-muted-foreground text-sm">{item.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-12">
              <Link to="/my-library">
                <Button variant="outline" className="gap-2 border-primary text-primary hover:bg-accent">
                  <BookOpen className="w-4 h-4" />
                  Create your library
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
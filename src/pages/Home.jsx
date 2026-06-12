import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, BookOpen, ArrowRight, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import AddressAutocomplete from "../components/AddressAutocomplete";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import RecentlyAddedBooks from "../components/RecentlyAddedBooks";

export default function Home() {
  const [address, setAddress] = useState("");
  const navigate = useNavigate();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();

  // Redirect logged-in users to their dashboard
  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [isAuthenticated, isLoadingAuth]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (address.trim()) {
      navigate(`/search?address=${encodeURIComponent(address.trim())}`);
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
          <div className="flex items-center gap-2">
            <Link to="/analytics">
              <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground hidden sm:inline-flex">Network</Button>
            </Link>
            {isAuthenticated ? (
              <>
                <Link to="/my-library">
                  <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground hidden sm:inline-flex">My Library</Button>
                </Link>
                <Link to="/profile">
                  <Button variant="outline" size="sm" className="gap-1.5">
                    <User className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{user?.full_name?.split(" ")[0] || "Profile"}</span>
                  </Button>
                </Link>
              </>
            ) : (
              <Button
                size="sm"
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                onClick={() => base44.auth.redirectToLogin(window.location.href)}
              >
                Sign In
              </Button>
            )}
          </div>
        </div>
      </nav>

      {/* Hero */}
      <div className="max-w-3xl mx-auto px-4 pt-12 md:pt-20 pb-10 md:pb-12 text-center">
        <h1 className="font-dm-serif text-4xl md:text-6xl text-foreground mb-4 leading-tight">
          Borrow books from <span className="text-primary">your friends</span>
        </h1>
        <p className="text-muted-foreground text-base md:text-lg mb-8 font-light max-w-xl mx-auto">
          Search your friends' shelves and discover what they're reading. Share your own collection with the people you trust.
        </p>

        {/* Search */}
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2 max-w-xl mx-auto">
          <div className="flex-1">
            <AddressAutocomplete
              value={address}
              onChange={setAddress}
              onSelect={(val) => navigate(`/search?address=${encodeURIComponent(val)}`)}
              placeholder="Enter an address or neighborhood..."
              className="h-12 bg-card border-border text-base"
            />
          </div>
          <Button type="submit" className="h-12 px-6 bg-primary text-primary-foreground hover:bg-primary/90 w-full sm:w-auto">
            <Search className="w-4 h-4 mr-2" />
            Search
          </Button>
        </form>
      </div>

      {/* Feature cards */}
      <div className="max-w-5xl mx-auto px-4 pb-20">
        <div className="grid grid-cols-3 gap-3 max-w-3xl mx-auto">
          {[
            { icon: "🔍", title: "Discover Friends' Books", desc: "Browse shelves from people you trust" },
            { icon: "📖", title: "Borrow Books Freely", desc: "Request & return books from friends" },
            { icon: "🏡", title: "Share Your Shelf", desc: "Lend your own books to friends" },
          ].map((item) => (
            <div key={item.title} className="bg-card border border-border rounded-xl p-3 text-center">
              <div className="text-xl mb-1.5">{item.icon}</div>
              <h3 className="font-fraunces text-xs font-medium leading-tight mb-1">{item.title}</h3>
              <p className="text-muted-foreground text-[11px] leading-snug">{item.desc}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 text-center">
          <Link to="/my-library">
            <Button variant="outline" className="gap-2 border-primary text-primary hover:bg-accent">
              <BookOpen className="w-4 h-4" />
              Create your library
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </div>

      <RecentlyAddedBooks />
    </div>
  );
}
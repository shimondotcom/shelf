import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MapPin, Star, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function NearbyBooks({ address }) {
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [totalShelves, setTotalShelves] = useState(0);
  const [ratings, setRatings] = useState({}); // isbn -> {rating, count}

  useEffect(() => {
    findNearbyBooks();
  }, [address]);

  const findNearbyBooks = async () => {
    setLoading(true);
    setError(null);

    if (!address || !address.trim()) {
      setError("No location to search. Go back and enter an address to find books near you.");
      setLoading(false);
      return;
    }

    try {
      await runSearch();
    } catch (e) {
      console.error("Nearby search failed", e);
      setError("Something went wrong searching nearby books. Please try again.");
      setLoading(false);
    }
  };

  const runSearch = async () => {
    const geoRes = await base44.functions.invoke('geocode', { address });
    const { lat: searchLat, lng: searchLng, found } = geoRes.data;
    if (!found) {
      setError("Couldn't find that address. Try a different search.");
      setLoading(false);
      return;
    }

    // Get current user's friend emails (accepted connections)
    let friendEmails = new Set();
    let myEmail = null;
    try {
      const me = await base44.auth.me();
      myEmail = me?.email;
      if (myEmail) {
        const allConns = await base44.entities.Connection.list();
        const accepted = allConns.filter(
          c => c.status === "accepted" &&
          (c.requester_email === myEmail || c.recipient_email === myEmail)
        );
        accepted.forEach(c => {
          friendEmails.add(c.requester_email === myEmail ? c.recipient_email : c.requester_email);
        });
      }
    } catch { /* not logged in — only see public */ }

    const allLibs = await base44.entities.Library.list();
    const nearby = allLibs.filter((lib) => {
      if (!lib.lat || !lib.lng) return false;
      if (getDistanceKm(searchLat, searchLng, lib.lat, lib.lng) > 10) return false;
      // Friends-only libraries: only show if viewer is a friend or the owner
      if (lib.visibility === "friends_only") {
        return myEmail && (lib.owner_email === myEmail || friendEmails.has(lib.owner_email));
      }
      return true;
    });

    setTotalShelves(nearby.length);

    const libMap = Object.fromEntries(nearby.map((l) => [l.id, l]));

    const allBooksArrays = await Promise.all(
      nearby.map((lib) => base44.entities.Book.filter({ library_id: lib.id }))
    );

    const enriched = allBooksArrays
      .flat()
      .map((book) => {
        const lib = libMap[book.library_id];
        const distKm = lib ? getDistanceKm(searchLat, searchLng, lib.lat, lib.lng) : null;
        return { ...book, _library: lib, _distKm: distKm };
      })
      .sort((a, b) => (a._distKm ?? 999) - (b._distKm ?? 999));

    setBooks(enriched);
    setLoading(false);

    // Fetch Open Library ratings for books with ISBNs (fire-and-forget)
    const isbns = [...new Set(enriched.map((b) => b.isbn).filter(Boolean))];
    fetchRatings(isbns);
  };

  const fetchRatings = async (isbns) => {
    const results = {};
    await Promise.all(
      isbns.slice(0, 20).map(async (isbn) => {
        try {
          const res = await fetch(`https://openlibrary.org/works/ISBN:${isbn}/ratings.json`);
          if (res.ok) {
            const data = await res.json();
            if (data.summary?.average) {
              results[isbn] = { rating: data.summary.average.toFixed(1), count: data.summary.count };
            }
          }
        } catch {/* silent */}
      })
    );
    setRatings((prev) => ({ ...prev, ...results }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        Searching nearby books...
      </div>
    );
  }

  if (error) {
    return <div className="text-center py-16"><p className="text-muted-foreground">{error}</p></div>;
  }

  if (books.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="text-4xl mb-3">🗺️</div>
        <p className="text-muted-foreground font-fraunces text-lg">No books found nearby</p>
        <p className="text-muted-foreground text-sm mt-1">Try a different address or be the first to create a shelf!</p>
      </div>
    );
  }

  const available = books.filter((b) => b.status === "available").length;

  return (
    <div>
      <p className="text-muted-foreground text-sm mb-5">
        <span className="font-medium text-foreground">{books.length}</span> books across{" "}
        <span className="font-medium text-foreground">{totalShelves}</span> shelf{totalShelves !== 1 ? "ves" : ""} —{" "}
        <span className="text-green-600 font-medium">{available} available</span>
      </p>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {books.map((book) => {
          const rating = book.isbn ? ratings[book.isbn] : null;
          const isAvailable = book.status === "available";
          const distLabel = book._distKm != null
            ? book._distKm < 1
              ? `${Math.round(book._distKm * 1000)}m away`
              : `${book._distKm.toFixed(1)}km away`
            : null;

          return (
            <Link key={book.id} to={`/book/${book.id}`}>
              <div className="group bg-card border border-border rounded-xl overflow-hidden hover:shadow-md transition-shadow h-full flex flex-col">
                {/* Cover */}
                <div className="relative aspect-[2/3] bg-accent overflow-hidden">
                  {book.cover_image ? (
                    <img
                      src={book.cover_image}
                      alt={book.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-4xl">📖</div>
                  )}
                  {/* Status badge */}
                  <div className={`absolute top-2 right-2 text-xs font-medium px-2 py-0.5 rounded-full ${
                    isAvailable ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
                  }`}>
                    {isAvailable ? "Available" : "Out"}
                  </div>
                </div>

                {/* Info */}
                <div className="p-3 flex flex-col gap-1 flex-1">
                  <p className="text-sm font-medium leading-snug line-clamp-2">{book.title}</p>
                  {book.author && (
                    <p className="text-xs text-muted-foreground line-clamp-1">by {book.author}</p>
                  )}

                  {/* Rating */}
                  {rating ? (
                    <div className="flex items-center gap-1 mt-0.5">
                      <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                      <span className="text-xs font-medium">{rating.rating}</span>
                      <span className="text-xs text-muted-foreground">({rating.count?.toLocaleString()})</span>
                    </div>
                  ) : (
                    <div className="h-4" /> /* placeholder to keep consistent height */
                  )}

                  {/* Shelf + distance */}
                  <div className="mt-auto pt-1 border-t border-border/50 space-y-0.5">
                    {book._library && (
                      <p className="text-xs text-muted-foreground truncate">📚 {book._library.name}</p>
                    )}
                    {distLabel && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="w-3 h-3" />
                        {distLabel}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function getDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
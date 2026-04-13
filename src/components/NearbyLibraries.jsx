import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MapPin, BookOpen, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import LibraryMap from "./LibraryMap";

export default function NearbyLibraries({ address }) {
  const [libraries, setLibraries] = useState([]);
  const [books, setBooks] = useState([]); // all books from nearby libraries
  const [searchCoords, setSearchCoords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    findNearby();
  }, [address]);

  const findNearby = async () => {
    setLoading(true);
    setError(null);

    const geoRes = await base44.functions.invoke('geocode', { address });
    const { lat: searchLat, lng: searchLng, found } = geoRes.data;
    if (!found) {
      setError("Couldn't find that address. Try a different search.");
      setLoading(false);
      return;
    }

    setSearchCoords({ lat: searchLat, lng: searchLng });

    const allLibs = await base44.entities.Library.filter({ is_public: true });

    const nearby = allLibs
      .filter((lib) => lib.lat && lib.lng && getDistanceKm(searchLat, searchLng, lib.lat, lib.lng) <= 10)
      .sort((a, b) => getDistanceKm(searchLat, searchLng, a.lat, a.lng) - getDistanceKm(searchLat, searchLng, b.lat, b.lng));

    setLibraries(nearby);

    // Fetch all books from nearby libraries
    const allBooks = await Promise.all(nearby.map((lib) =>
      base44.entities.Book.filter({ library_id: lib.id })
    ));
    setBooks(allBooks.flat());
    setLoading(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 gap-3 text-muted-foreground">
        <Loader2 className="w-5 h-5 animate-spin" />
        Searching nearby shelves...
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-16">
        <p className="text-muted-foreground">{error}</p>
      </div>
    );
  }

  if (libraries.length === 0) {
    return (
      <div className="text-center py-16">
        <div className="text-4xl mb-3">🗺️</div>
        <p className="text-muted-foreground font-fraunces text-lg">No shelves found nearby</p>
        <p className="text-muted-foreground text-sm mt-1">Try a different address or be the first to create one!</p>
      </div>
    );
  }

  const availableBooks = books.filter((b) => b.status === "available");

  return (
    <div className="space-y-8">
      {/* Map */}
      <LibraryMap
        libraries={libraries}
        searchLat={searchCoords?.lat}
        searchLng={searchCoords?.lng}
      />

      {/* Shelves summary */}
      <div>
        <p className="text-muted-foreground text-sm mb-4">
          {libraries.length} shelf{libraries.length !== 1 ? "ves" : ""} found — {availableBooks.length} books available
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {libraries.map((lib) => {
            const libBooks = books.filter((b) => b.library_id === lib.id);
            const available = libBooks.filter((b) => b.status === "available").length;
            return (
              <Link key={lib.id} to={`/library/${lib.id}`}>
                <div className="bg-card border border-border rounded-xl p-5 hover:shadow-md transition-shadow cursor-pointer h-full">
                  <h3 className="font-fraunces text-lg font-medium mb-1">{lib.name}</h3>
                  <p className="text-xs text-muted-foreground mb-2">by {lib.owner_name || lib.owner_email}</p>
                  {lib.address && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mb-3">
                      <MapPin className="w-3 h-3" />
                      <span className="truncate">{lib.address}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-3 text-xs mb-3">
                    <span className="flex items-center gap-1 text-foreground">
                      <BookOpen className="w-3 h-3" />
                      {libBooks.length} books
                    </span>
                    <span className="text-green-600 font-medium">{available} available</span>
                  </div>
                  {/* Book title previews */}
                  {libBooks.slice(0, 4).length > 0 && (
                    <ul className="space-y-0.5">
                      {libBooks.slice(0, 4).map((b) => (
                        <li key={b.id} className="text-xs text-muted-foreground flex items-center gap-1.5">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${b.status === "available" ? "bg-green-400" : "bg-amber-400"}`} />
                          <span className="truncate">{b.title}</span>
                        </li>
                      ))}
                      {libBooks.length > 4 && (
                        <li className="text-xs text-muted-foreground pl-3">+{libBooks.length - 4} more…</li>
                      )}
                    </ul>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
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
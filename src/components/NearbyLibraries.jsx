import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { MapPin, BookOpen, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function NearbyLibraries({ address }) {
  const [libraries, setLibraries] = useState([]);
  const [bookCounts, setBookCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    findNearby();
  }, [address]);

  const findNearby = async () => {
    setLoading(true);
    setError(null);

    // Geocode the search address
    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`,
      { headers: { "User-Agent": "ShelfApp/1.0" } }
    );
    if (!geoRes.ok) {
      setError("Address lookup failed. Please try again.");
      setLoading(false);
      return;
    }
    const geoData = await geoRes.json();
    if (!geoData[0]) {
      setError("Couldn't find that address. Try a different search.");
      setLoading(false);
      return;
    }

    const searchLat = parseFloat(geoData[0].lat);
    const searchLng = parseFloat(geoData[0].lon);

    // Get all public libraries with coordinates
    const allLibs = await base44.entities.Library.filter({ is_public: true });

    // Filter by ~10km radius
    const nearby = allLibs.filter((lib) => {
      if (!lib.lat || !lib.lng) return false;
      const dist = getDistanceKm(searchLat, searchLng, lib.lat, lib.lng);
      return dist <= 10;
    });

    nearby.sort((a, b) => {
      const da = getDistanceKm(searchLat, searchLng, a.lat, a.lng);
      const db = getDistanceKm(searchLat, searchLng, b.lat, b.lng);
      return da - db;
    });

    setLibraries(nearby);

    // Fetch book counts
    const counts = {};
    await Promise.all(nearby.map(async (lib) => {
      const books = await base44.entities.Book.filter({ library_id: lib.id });
      counts[lib.id] = { total: books.length, available: books.filter(b => b.status === "available").length };
    }));
    setBookCounts(counts);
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

  return (
    <div>
      <p className="text-muted-foreground text-sm mb-5">{libraries.length} shelf{libraries.length !== 1 ? "ves" : ""} near <strong>{address}</strong></p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {libraries.map((lib) => (
          <Link key={lib.id} to={`/library/${lib.id}`}>
            <div className="bg-card border border-border rounded-xl p-5 hover:shadow-md transition-shadow cursor-pointer">
              <h3 className="font-fraunces text-lg font-medium mb-1">{lib.name}</h3>
              <p className="text-xs text-muted-foreground mb-2">by {lib.owner_name || lib.owner_email}</p>
              {lib.address && (
                <div className="flex items-center gap-1 text-xs text-muted-foreground mb-3">
                  <MapPin className="w-3 h-3" />
                  <span className="truncate">{lib.address}</span>
                </div>
              )}
              {lib.description && (
                <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{lib.description}</p>
              )}
              <div className="flex items-center gap-3 text-xs">
                <span className="flex items-center gap-1 text-foreground">
                  <BookOpen className="w-3 h-3" />
                  {bookCounts[lib.id]?.total || 0} books
                </span>
                <span className="text-green-600 font-medium">
                  {bookCounts[lib.id]?.available || 0} available
                </span>
              </div>
            </div>
          </Link>
        ))}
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
import { MapContainer, TileLayer, Marker, Popup, CircleMarker } from "react-leaflet";
import { Link } from "react-router-dom";
import "leaflet/dist/leaflet.css";
import L from "leaflet";

// Fix default marker icons for leaflet with bundlers
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

export default function LibraryMap({ libraries, searchLat, searchLng }) {
  if (!searchLat || !searchLng) return null;

  return (
    <MapContainer
      center={[searchLat, searchLng]}
      zoom={13}
      className="w-full h-72 rounded-xl overflow-hidden border border-border z-0"
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {/* Search location dot */}
      <CircleMarker
        center={[searchLat, searchLng]}
        radius={8}
        pathOptions={{ color: "#4285F4", fillColor: "#4285F4", fillOpacity: 1 }}
      >
        <Popup>Your search location</Popup>
      </CircleMarker>

      {/* Library markers */}
      {libraries.map((lib) =>
        lib.lat && lib.lng ? (
          <Marker key={lib.id} position={[lib.lat, lib.lng]}>
            <Popup>
              <div className="text-sm">
                <strong>{lib.name}</strong>
                {lib.address && <div className="text-xs text-gray-500 mt-0.5">{lib.address}</div>}
                <Link to={`/library/${lib.id}`} className="text-xs text-blue-600 underline mt-1 block">
                  View shelf →
                </Link>
              </div>
            </Popup>
          </Marker>
        ) : null
      )}
    </MapContainer>
  );
}
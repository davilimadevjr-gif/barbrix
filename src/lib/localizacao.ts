export type ModoRota = "driving" | "walking" | "bicycling" | "transit";

// Only HTTPS origins without credentials are sent to Google as a referrer.
export function origemPermiteMapa(url: string): boolean {
  try {
    const origem = new URL(url);
    return origem.protocol === "https:" && !origem.username && !origem.password;
  } catch {
    return false;
  }
}

export function linksLocalizacao(endereco: string, placeId?: string | null, modo: ModoRota = "driving") {
  const q = encodeURIComponent(endereco.trim());
  const place = placeId ? `&destination_place_id=${encodeURIComponent(placeId)}` : "";
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${q}${place}&travelmode=${modo}`,
    mapa: `https://www.google.com/maps/search/?api=1&query=${q}${placeId ? `&query_place_id=${encodeURIComponent(placeId)}` : ""}`,
    waze: `https://waze.com/ul?q=${q}&navigate=yes`,
    apple: `https://maps.apple.com/?daddr=${q}&dirflg=${modo === "walking" ? "w" : modo === "transit" ? "r" : "d"}`,
  };
}
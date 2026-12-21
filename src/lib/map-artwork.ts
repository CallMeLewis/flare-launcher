const images = import.meta.glob<string>("../assets/maps/*.webp", { eager: true, import: "default" });

export function mapArtwork(map: string, size: "wide" | "detail" | "launch") {
  const id = map === "chernarusplusgloom" || map === "enochgloom" ? map.slice(0, -5) : map;
  const image = images[`../assets/maps/${id}-${size}.webp`];
  return image ? { backgroundImage: `url("${image}")`, backgroundPosition: "center" } : undefined;
}

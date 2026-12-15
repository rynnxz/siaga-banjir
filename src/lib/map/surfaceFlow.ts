export interface FlowCell {
  id: string;
  name: string;
  code: string;
  height: number;
  score: number;
  point: [number, number];
  neighbors: FlowCell[];
}

// Only connect cells sharing an entire boundary edge; for simplified admin polygons fallback to nearest neighbors.
export function traceSurfaceFlow(
  grid: GeoJSON.FeatureCollection,
  center: [number, number],
  selected?: string,
) {
  const edges = new Map<string, FlowCell>();
  const cells: FlowCell[] = [];
  for (const feature of grid.features) {
    const p = feature.properties;
    if (!p || !Number.isFinite(p.elev_m)) continue;
    let ring: number[][] | null = null;
    if (feature.geometry.type === "Polygon") {
      ring = feature.geometry.coordinates[0].slice(0, -1);
    } else if (feature.geometry.type === "MultiPolygon" && feature.geometry.coordinates[0]?.[0]) {
      ring = feature.geometry.coordinates[0][0].slice(0, -1);
    }
    if (!ring || ring.length < 3) continue;
    const pt: [number, number] =
      Number.isFinite(p.centroid_lon) && Number.isFinite(p.centroid_lat)
        ? [Number(p.centroid_lon), Number(p.centroid_lat)]
        : [
            ring.reduce((s, v) => s + v[0], 0) / ring.length,
            ring.reduce((s, v) => s + v[1], 0) / ring.length,
          ];
    const cell: FlowCell = {
      id: String(p.h3 ?? p.unit_id ?? ""),
      name: String(p.kel || p.kec || p.kab || "Wilayah"),
      code: String(p.adm4 || p.kel_code || ""),
      height: Number(p.elev_m),
      score: Number(p.score ?? 0),
      neighbors: [],
      point: pt,
    };
    cells.push(cell);
    ring.forEach((vertex, i) => {
      const key = [vertex.join(","), ring![(i + 1) % ring!.length].join(",")]
        .sort()
        .join("|");
      const other = edges.get(key);
      if (other && other !== cell) {
        if (!cell.neighbors.includes(other)) cell.neighbors.push(other);
        if (!other.neighbors.includes(cell)) other.neighbors.push(cell);
      } else edges.set(key, cell);
    });
  }
  // Jika poligon batas administratif yang disederhanakan belum membentuk edge identik, sambungkan ke 6 tetangga terdekat
  const hasSharedEdges = cells.some((c) => c.neighbors.length > 0);
  if (!hasSharedEdges && cells.length > 1) {
    for (const c of cells) {
      const nearest = cells
        .filter((o) => o !== c)
        .map((o) => ({ o, d: Math.hypot(o.point[0] - c.point[0], o.point[1] - c.point[1]) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 6);
      c.neighbors = nearest.map((x) => x.o);
    }
  }
  const distance = (c: FlowCell) =>
    Math.hypot(c.point[0] - center[0], c.point[1] - center[1]);
  const focus =
    cells.find((c) => c.id === selected) ??
    [...cells].sort((a, b) => distance(a) - distance(b))[0];
  if (!focus) return null;
  const downhill = (c: FlowCell) =>
    c.neighbors
      .filter((n) => n.height < c.height)
      .sort((a, b) => a.height - b.height)[0];
  const path = [focus];
  // Extend upstream only when that neighbor also drains toward the selected cell.
  while (path.length < 4) {
    const previous = path[0].neighbors
      .filter((n) => !path.includes(n) && downhill(n) === path[0])
      .sort((a, b) => b.height - a.height)[0];
    if (!previous) break;
    path.unshift(previous);
  }
  while (path.length < 10) {
    const next = downhill(path[path.length - 1]);
    if (!next || path.includes(next)) break;
    path.push(next);
  }
  return { focus, path };
}

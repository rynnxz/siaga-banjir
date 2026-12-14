export interface FlowCell {
  id: string;
  name: string;
  code: string;
  height: number;
  score: number;
  point: [number, number];
  neighbors: FlowCell[];
}

// Only connect cells sharing an entire boundary edge, never across a grid gap.
export function traceSurfaceFlow(
  grid: GeoJSON.FeatureCollection,
  center: [number, number],
  selected?: string,
) {
  const edges = new Map<string, FlowCell>();
  const cells: FlowCell[] = [];
  for (const feature of grid.features) {
    const p = feature.properties;
    if (!p || !Number.isFinite(p.elev_m) || feature.geometry.type !== "Polygon")
      continue;
    const ring = feature.geometry.coordinates[0].slice(0, -1);
    if (ring.length < 3) continue;
    const cell: FlowCell = {
      id: p.h3,
      name: p.kel || p.kec || p.kab,
      code: p.kel_code,
      height: p.elev_m,
      score: p.score,
      neighbors: [],
      point: [
        ring.reduce((s, v) => s + v[0], 0) / ring.length,
        ring.reduce((s, v) => s + v[1], 0) / ring.length,
      ],
    };
    cells.push(cell);
    ring.forEach((vertex, i) => {
      const key = [vertex.join(","), ring[(i + 1) % ring.length].join(",")]
        .sort()
        .join("|");
      const other = edges.get(key);
      if (other) {
        cell.neighbors.push(other);
        other.neighbors.push(cell);
      } else edges.set(key, cell);
    });
  }
  const distance = (c: FlowCell) =>
    Math.hypot(c.point[0] - center[0], c.point[1] - center[1]);
  const focus =
    cells.find((c) => c.id === selected) ??
    cells.sort((a, b) => distance(a) - distance(b))[0];
  if (!focus) return null;
  const downhill = (c: FlowCell) =>
    c.neighbors
      .filter((n) => n.height < c.height)
      .sort((a, b) => a.height - b.height)[0];
  const path = [focus];
  // Extend upstream only when that neighbor also drains toward the selected cell.
  while (path.length < 4) {
    const previous = path[0].neighbors
      .filter((n) => downhill(n) === path[0])
      .sort((a, b) => b.height - a.height)[0];
    if (!previous) break;
    path.unshift(previous);
  }
  while (path.length < 10) {
    const next = downhill(path[path.length - 1]);
    if (!next) break;
    path.push(next);
  }
  return { focus, path };
}

export interface ClusterablePoint {
  id: string;
  coordinates: [number, number]; // [lon, lat]
}

export interface MarkerClusterItem<T extends ClusterablePoint> {
  type: "cluster";
  id: string;
  coordinates: [number, number];
  count: number;
  items: T[];
}

export interface MarkerSingleItem<T extends ClusterablePoint> {
  type: "single";
  item: T;
}

export type ClusteredMarkerEntry<T extends ClusterablePoint> =
  | MarkerClusterItem<T>
  | MarkerSingleItem<T>;

/**
 * Mengelompokkan marker peta berbasis grid spasial ketika jumlah titik besar
 * (mis. >40 sampai >300 laporan) pada zoom rendah/menengah agar DOM tetap ringan di mobile.
 */
export function clusterMarkersForViewport<T extends ClusterablePoint>(
  items: T[],
  zoom: number,
  options?: { activateAbove?: number; disableAtZoom?: number },
): ClusteredMarkerEntry<T>[] {
  const activateAbove = options?.activateAbove ?? 40;
  const disableAtZoom = options?.disableAtZoom ?? 15.5;

  if (items.length <= activateAbove || zoom >= disableAtZoom) {
    return items.map((item) => ({ type: "single", item }));
  }

  // Ukuran sel derajat mengecil seiring zoom membesar
  const cellDeg = 0.08 / Math.pow(2, Math.max(0, zoom - 10));
  const buckets = new Map<string, T[]>();

  for (const item of items) {
    const [lon, lat] = item.coordinates;
    const gx = Math.floor(lon / cellDeg);
    const gy = Math.floor(lat / cellDeg);
    const key = `${gx}:${gy}`;
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }

  const out: ClusteredMarkerEntry<T>[] = [];
  for (const [key, group] of buckets.entries()) {
    if (group.length === 1) {
      out.push({ type: "single", item: group[0] });
    } else {
      const avgLon = group.reduce((s, x) => s + x.coordinates[0], 0) / group.length;
      const avgLat = group.reduce((s, x) => s + x.coordinates[1], 0) / group.length;
      out.push({
        type: "cluster",
        id: `cluster-${key}`,
        coordinates: [avgLon, avgLat],
        count: group.length,
        items: group,
      });
    }
  }

  return out;
}

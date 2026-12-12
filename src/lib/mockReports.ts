export interface FloodMarkerItem {
  id: string;
  order: number;
  title: string;
  subtitleItalic: string;
  kecamatan: string;
  kelurahan: string;
  coordinates: [number, number]; // [lon, lat]
  kind: "point" | "line" | "polygon";
  depthClass: 1 | 2 | 3 | 4;
  lengthM?: number;
  areaM2?: number;
  affectedBuildingsEst?: number;
  timeAgoLabel: string;
  status: "active" | "receded";
  note: string;
  photoDataUri: string;
  isPreviewSample: boolean;
  sourceName: string;
  sourceDate: string;
  confidence: 1 | 2 | 3;
  sourceUrl: string;
}

/**
 * Menghasilkan ilustrasi SVG bersih bergaya sketsa editorial untuk pratinjau Fase 1
 * (menggantikan foto warga asli sebelum fitur upload foto wajib diaktifkan pada Fase 2).
 */
function makeEditorialThumb(bgTop: string, bgBottom: string, waterColor: string, accent: string, tag: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
    </defs>
    <rect width="160" height="160" fill="url(#g)"/>
    <rect x="14" y="42" width="38" height="58" rx="3" fill="#FFFDF7" stroke="#1E3A8A" stroke-width="2"/>
    <rect x="58" y="28" width="44" height="72" rx="3" fill="#F6EFE0" stroke="#1E3A8A" stroke-width="2"/>
    <rect x="108" y="48" width="38" height="52" rx="3" fill="#FFFDF7" stroke="#1E3A8A" stroke-width="2"/>
    <rect x="24" y="54" width="8" height="10" fill="${accent}" opacity="0.7"/>
    <rect x="36" y="54" width="8" height="10" fill="${accent}" opacity="0.7"/>
    <rect x="68" y="40" width="10" height="12" fill="${accent}" opacity="0.75"/>
    <rect x="84" y="40" width="10" height="12" fill="${accent}" opacity="0.75"/>
    <rect x="68" y="60" width="10" height="12" fill="${accent}" opacity="0.75"/>
    <rect x="84" y="60" width="10" height="12" fill="${accent}" opacity="0.75"/>
    <rect x="118" y="60" width="8" height="10" fill="${accent}" opacity="0.7"/>
    <path d="M0 98 Q40 88 80 98 T160 98 V160 H0 Z" fill="${waterColor}" opacity="0.92"/>
    <path d="M0 116 Q40 106 80 116 T160 116 V160 H0 Z" fill="#1E3A8A" opacity="0.22"/>
    <path d="M18 112 Q45 106 72 112" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.7"/>
    <path d="M90 124 Q118 118 144 124" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" fill="none" opacity="0.6"/>
    <rect x="14" y="132" width="132" height="20" rx="10" fill="#0E4A2E" opacity="0.88"/>
    <text x="80" y="146" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="10" font-weight="700">${tag}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * 6 titik pantau bersejarah & contoh visual Fase 1 (koordinat nyata Kota Medan,
 * merujuk kejadian terverifikasi pada data/flood_events.csv).
 * Di Fase 2 akan digantikan langsung oleh laporan warga live berfoto dari Supabase.
 */
export const PHASE1_PREVIEW_MARKERS: FloodMarkerItem[] = [
  {
    id: "preview-aur",
    order: 1,
    title: "Kampung Aur",
    subtitleItalic: "Sungai Deli",
    kecamatan: "Medan Maimun",
    kelurahan: "Aur",
    coordinates: [98.6806, 3.5819],
    kind: "polygon",
    depthClass: 4,
    areaM2: 14200,
    affectedBuildingsEst: 48,
    timeAgoLabel: "contoh uji · pinggang+",
    status: "active",
    note: "Bantaran rendah Sungai Deli (titik rawan berulang 2020–2026). Blok biru 3D ditampilkan sebagai contoh uji Fase 1 sebelum data laporan warga live aktif di Fase 2.",
    photoDataUri: makeEditorialThumb("#DCECFB", "#9CC3E8", "#0B2E9E", "#F0A818", "CONTOH · AUR"),
    isPreviewSample: true,
    sourceName: "BPBD Medan / Antara",
    sourceDate: "27 Nov 2024",
    confidence: 3,
    sourceUrl: "https://www.antaranews.com/berita/4499837/bpbd-kota-medan-24874-warga-terdampak-banjir-akibat-luapan-sungai",
  },
  {
    id: "preview-seimati",
    order: 2,
    title: "Jl. Brigjend Katamso",
    subtitleItalic: "Sei Mati",
    kecamatan: "Medan Maimun",
    kelurahan: "Sei Mati",
    coordinates: [98.6838, 3.5754],
    kind: "line",
    depthClass: 3,
    lengthM: 240,
    timeAgoLabel: "contoh uji · paha",
    status: "active",
    note: "Koridor jalan sepanjang ±240 m yang kerap tergenang saat luapan Sungai Deli (rekam BPBD Medan 2021, 2024, 2025, Des 2026).",
    photoDataUri: makeEditorialThumb("#E3F0FC", "#A9CBEB", "#1E6FE0", "#1E3A8A", "CONTOH · SEI MATI"),
    isPreviewSample: true,
    sourceName: "Metro TV / BNPB",
    sourceDate: "1 Des 2026",
    confidence: 3,
    sourceUrl: "https://www.metrotvnews.com/read/bD2C8gmp-banjir-surut-bpbd-kota-medan-sebagian-pengungsi-kembali-ke-rumah",
  },
  {
    id: "preview-kesawan",
    order: 3,
    title: "Jl. Ahmad Yani",
    subtitleItalic: "Kesawan",
    kecamatan: "Medan Barat",
    kelurahan: "Kesawan",
    coordinates: [98.6788, 3.5882],
    kind: "line",
    depthClass: 2,
    lengthM: 120,
    timeAgoLabel: "contoh uji · lutut",
    status: "active",
    note: "Segmen koridor drainase pusat kota di sekitar Lapangan Merdeka–Kesawan. Ditampilkan sebagai pratinjau koridor garis 3D (±120 m).",
    photoDataUri: makeEditorialThumb("#EDF5FD", "#BBD6F0", "#4FB3F5", "#0E4A2E", "CONTOH · KESAWAN"),
    isPreviewSample: true,
    sourceName: "detikSumut / BPBD",
    sourceDate: "27 Nov 2025",
    confidence: 3,
    sourceUrl: "https://www.detik.com/sumut/berita/d-8233658/bpbd-medan-1-839-orang-mengungsi-dan-645-dievakuasi-akibat-banjir",
  },
  {
    id: "preview-hamdan",
    order: 4,
    title: "Tepi Sungai Deli",
    subtitleItalic: "Kel. Hamdan",
    kecamatan: "Medan Maimun",
    kelurahan: "Hamdan",
    coordinates: [98.6754, 3.5852],
    kind: "point",
    depthClass: 2,
    timeAgoLabel: "contoh uji · lutut",
    status: "active",
    note: "Titik pantau pertemuan permukiman padat dekat Jl. Letjen Suprapto & Sungai Deli (tercatat terdampak Nov 2025 & Des 2026).",
    photoDataUri: makeEditorialThumb("#E6F1FC", "#9CC3E8", "#4FB3F5", "#F0A818", "CONTOH · HAMDAN"),
    isPreviewSample: true,
    sourceName: "detikSumut / BPBD",
    sourceDate: "27 Nov 2025",
    confidence: 3,
    sourceUrl: "https://www.detik.com/sumut/berita/d-8233658/bpbd-medan-1-839-orang-mengungsi-dan-645-dievakuasi-akibat-banjir",
  },
  {
    id: "preview-johor",
    order: 5,
    title: "Gedung Johor",
    subtitleItalic: "Medan Johor",
    kecamatan: "Medan Johor",
    kelurahan: "Gedung Johor",
    coordinates: [98.6769, 3.5535],
    kind: "point",
    depthClass: 3,
    timeAgoLabel: "contoh uji · paha",
    status: "active",
    note: "Salah satu kelurahan dengan frekuensi banjir luapan tertinggi di bagian selatan Kota Medan (2020, 2021, 2022, 2024, 2025, 2026).",
    photoDataUri: makeEditorialThumb("#DCECFB", "#A9CBEB", "#1E6FE0", "#0E4A2E", "CONTOH · JOHOR"),
    isPreviewSample: true,
    sourceName: "Kompas / BPBD Medan",
    sourceDate: "12 Nov 2021",
    confidence: 3,
    sourceUrl: "https://regional.kompas.com/read/2021/11/12/112207778/sejumlah-kawasan-di-kota-medan-dilanda-banjir?page=all",
  },
  {
    id: "preview-balaikota",
    order: 6,
    title: "Lapangan Merdeka",
    subtitleItalic: "Jl. Balai Kota",
    kecamatan: "Medan Barat",
    kelurahan: "Kesawan",
    coordinates: [98.6776, 3.5917],
    kind: "point",
    depthClass: 1,
    timeAgoLabel: "contoh uji · mata kaki",
    status: "receded",
    note: "Titik pantau genangan drainase permukaan di pusat Kota Medan (sudah surut pada contoh uji).",
    photoDataUri: makeEditorialThumb("#EFF7FE", "#BBD6F0", "#9BE7FF", "#1E3A8A", "CONTOH · MERDEKA"),
    isPreviewSample: true,
    sourceName: "detikSumut / BPBD",
    sourceDate: "3 Sep 2023",
    confidence: 2,
    sourceUrl: "https://www.detik.com/sumut/berita/d-6911423/hujan-deras-sejumlah-wilayah-di-medan-banjir",
  },
  {
    id: "preview-deliserdang",
    order: 7,
    title: "Sunggal & Tj. Morawa",
    subtitleItalic: "Kab. Deli Serdang",
    kecamatan: "Kab. Deli Serdang",
    kelurahan: "",
    coordinates: [98.813, 3.524],
    kind: "polygon",
    depthClass: 3,
    areaM2: 24500,
    affectedBuildingsEst: 85,
    timeAgoLabel: "contoh uji · paha",
    status: "active",
    note: "Koridor rawan luapan sungai dan tanggul jebol Kab. Deli Serdang (tercatat 108.955 warga terdampak pada 27 Nov 2025). Ditampilkan sebagai template regional Sumut.",
    photoDataUri: makeEditorialThumb("#DCECFB", "#9CC3E8", "#1B67D1", "#F0A818", "SUMUT · DELI SERDANG"),
    isPreviewSample: true,
    sourceName: "Antara / BPBD DS",
    sourceDate: "27 Nov 2025",
    confidence: 3,
    sourceUrl: "https://www.antaranews.com/berita/5272001/108955-warga-di-deli-serdang-terdampak-banjir",
  },
  {
    id: "preview-tebingtinggi",
    order: 8,
    title: "Bantaran Sungai Padang",
    subtitleItalic: "Kota Tebing Tinggi",
    kecamatan: "Kota Tebing Tinggi",
    kelurahan: "",
    coordinates: [99.1625, 3.3285],
    kind: "polygon",
    depthClass: 3,
    areaM2: 18400,
    affectedBuildingsEst: 62,
    timeAgoLabel: "contoh uji · paha",
    status: "active",
    note: "Kawasan langganan luapan Sungai Padang di Tebing Tinggi dan Serdang Bedagai (tercatat berulang Nov 2021 & Nov 2025).",
    photoDataUri: makeEditorialThumb("#E3F0FC", "#A9CBEB", "#1B67D1", "#0E4A2E", "SUMUT · TEBING TINGGI"),
    isPreviewSample: true,
    sourceName: "Antara Sumut",
    sourceDate: "27 Nov 2025",
    confidence: 3,
    sourceUrl: "https://sumut.antaranews.com/berita/646797/sergai-dan-tebing-tinggi-dikepung-banjir-ribuan-rumah-terendam",
  },
  {
    id: "preview-langkat",
    order: 9,
    title: "Stabat - Tanjung Pura",
    subtitleItalic: "Kab. Langkat",
    kecamatan: "Kab. Langkat",
    kelurahan: "",
    coordinates: [98.451, 3.758],
    kind: "point",
    depthClass: 4,
    timeAgoLabel: "contoh uji · pinggang+",
    status: "active",
    note: "Koridor rawan tanggul sungai jebol & banjir bandang di Kab. Langkat (Des 2025). Ditampilkan sebagai titik referensi regional Sumatera Utara.",
    photoDataUri: makeEditorialThumb("#DCECFB", "#9CC3E8", "#0D2C87", "#F0A818", "SUMUT · LANGKAT"),
    isPreviewSample: true,
    sourceName: "detikSumut / BPBD",
    sourceDate: "1 Des 2025",
    confidence: 3,
    sourceUrl: "https://www.detik.com/sumut/berita/d-8238344/11-orang-tewas-karena-banjir-bandang-di-langkat",
  },
  {
    id: "preview-tapteng",
    order: 10,
    title: "Pandan - Sarudik",
    subtitleItalic: "Kab. Tapanuli Tengah",
    kecamatan: "Kab. Tapanuli Tengah",
    kelurahan: "",
    coordinates: [98.826, 1.693],
    kind: "point",
    depthClass: 4,
    timeAgoLabel: "contoh uji · pinggang+",
    status: "active",
    note: "Koridor pantai barat Sumatera Utara rawan banjir bandang & longsor (tercatat 1.902 KK terdampak pada 24 Nov 2025).",
    photoDataUri: makeEditorialThumb("#E6F1FC", "#9CC3E8", "#0D2C87", "#0E4A2E", "SUMUT · TAPTENG"),
    isPreviewSample: true,
    sourceName: "Antara Sumut / BPBD",
    sourceDate: "24 Nov 2025",
    confidence: 3,
    sourceUrl: "https://sumut.antaranews.com/berita/646253/1902-kk-terdampak-banjir-di-tapanuli-tengah",
  },
];

/**
 * Pratinjau blok biru 3D Fase 1 (1 area poligon Kampung Aur + 1 koridor garis buffer ±4 m Jl. Ahmad Yani)
 * agar visual blok 3D (kedalaman × 8) dapat langsung diverifikasi lintas perangkat.
 */
export const PHASE1_PREVIEW_FLOOD_BLOCKS: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        id: "preview-aur",
        kind: "polygon",
        depth_class: 4,
        depth_m: 1.1,
        label: "Contoh Area · ±14.200 m²",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [98.6795, 3.5825],
            [98.6813, 3.5827],
            [98.6816, 3.5812],
            [98.6801, 3.5810],
            [98.6795, 3.5825],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "preview-seimati",
        kind: "line",
        depth_class: 3,
        depth_m: 0.75,
        label: "Contoh Koridor · ±240 m",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [98.6833, 3.5764],
            [98.6839, 3.5765],
            [98.6844, 3.5744],
            [98.6838, 3.5743],
            [98.6833, 3.5764],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "preview-kesawan",
        kind: "line",
        depth_class: 2,
        depth_m: 0.45,
        label: "Contoh Koridor · ±120 m",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [98.6783, 3.5889],
            [98.6788, 3.5890],
            [98.6792, 3.5877],
            [98.6787, 3.5876],
            [98.6783, 3.5889],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "preview-deliserdang",
        kind: "polygon",
        depth_class: 3,
        depth_m: 0.75,
        label: "Template Sumut · Deli Serdang",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [98.8112, 3.5254],
            [98.8148, 3.5255],
            [98.8150, 3.5226],
            [98.8114, 3.5225],
            [98.8112, 3.5254],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "preview-tebingtinggi",
        kind: "polygon",
        depth_class: 3,
        depth_m: 0.75,
        label: "Template Sumut · Sungai Padang",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [99.1608, 3.3298],
            [99.1642, 3.3299],
            [99.1643, 3.3272],
            [99.1609, 3.3271],
            [99.1608, 3.3298],
          ],
        ],
      },
    },
  ],
};

/**
 * 3 Insight utama + 2 Rekomendasi awal dari analisis 67 kejadian historis (2020–2026)
 * sesuai komponen minimal produk Guidebook AI & Coding Dashboard Challenge 2026.
 */
export const MEDAN_KEY_INSIGHTS = [
  {
    title: "Puncak musiman jelas di November–Desember",
    detail:
      "Dari 67 kejadian tercatat (2020–2026), lebih dari 70% gelombang banjir besar terjadi pada akhir Oktober hingga awal Desember saat hujan lokal + kiriman hulu Karo/Deli Serdang bersamaan.",
  },
  {
    title: "Dua pola geografis berbeda: luapan DAS vs rob pesisir",
    detail:
      "Medan Maimun (Aur, Sei Mati, Kampung Baru) & Medan Johor didominasi luapan Sungai Deli/Babura, sedangkan Medan Belawan–Marelan–Labuhan menghadapi banjir rob pasang laut.",
  },
  {
    title: "Konsentrasi berulang di kelurahan bantaran sungai",
    detail:
      "Kelurahan Aur, Sei Mati, Gedung Johor, dan Beringin muncul berulang di hampir setiap tahun banjir besar (2020, 2021, 2022, 2024, 2025, 2026).",
  },
];

export const MEDAN_RECOMMENDATIONS = [
  {
    title: "Prioritas mitigasi & sensor dini di 4 kelurahan berulang",
    detail:
      "Fokuskan pemasangan rambu ketinggian air, pompa bergerak, dan jalur evakuasi warga di Aur, Sei Mati, Gedung Johor, dan Belawan I menjelang puncak Oktober–Desember.",
  },
  {
    title: "Integrasi laporan warga berfoto + batas 24 jam ke posko BPBD",
    detail:
      "Verifikasi cepat berbasis foto bebas EXIF dan segmen jalan tergenang (blok 3D) membantu memetakan titik putus lalu lintas lebih presisi daripada rekap level kecamatan semata.",
  },
];

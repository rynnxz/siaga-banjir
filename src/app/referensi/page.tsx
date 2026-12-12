import Link from "next/link";
import { ExternalLink, PhoneCall, ShieldAlert } from "lucide-react";
import { getSourcesCatalog, type SourceCatalogItem } from "@/lib/server/historyData";
import { loadCalibrationMetrics } from "@/lib/server/scoresData";
import { AttributionFooter } from "@/components/layout/AttributionFooter";

export const dynamic = "force-dynamic";

const KIND_STYLES: Record<
  SourceCatalogItem["kind"],
  { label: string; badgeClass: string }
> = {
  pemerintah: {
    label: "Pemerintah",
    badgeClass: "bg-[#0E4A2E] text-white",
  },
  "open-data": {
    label: "Open Data",
    badgeClass: "bg-[#16326E] text-white",
  },
  berita: {
    label: "Berita",
    badgeClass: "bg-[#EEF4FB] text-[#16326E]",
  },
  warga: {
    label: "Warga",
    badgeClass: "bg-[#F0A818] text-slate-950",
  },
};

export default async function ReferensiPage() {
  const sources = await getSourcesCatalog();
  const calibration = loadCalibrationMetrics();
  const totalTaggedRecords = sources.reduce((acc, s) => acc + s.recordCount, 0);

  return (
    <main className="mx-auto min-h-dvh max-w-5xl px-4 pb-28 pt-5 md:pb-10 sm:px-6">
      <header className="border-b border-[#16326E]/15 pb-4">
        <span className="inline-block rounded-full bg-[#EEF4FB] px-2.5 py-0.5 text-[10px] font-bold text-[#16326E]">
          Peta Banjir Medan · Pratinjau Sumut (beta)
        </span>
        <h1 className="font-editorial mt-1.5 text-2xl font-bold text-[#16326E] sm:text-3xl">
          Data, Sumber &amp; Metodologi
        </h1>
        <p className="mt-1 max-w-xl text-xs text-slate-700 sm:text-sm">
          {sources.length} sumber terbuka terverifikasi ({totalTaggedRecords.toLocaleString("id-ID")} catatan terhubung). Semua angka bersifat indikatif.
        </p>
      </header>

      {/* Disclaimer singkat (formal & jernih sesuai K-8) */}
      <section
        aria-label="Disclaimer produk"
        className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#F0A818]/60 bg-[#FFF8E6] p-3.5 text-xs text-slate-900"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
        <p className="leading-relaxed">
          <strong>Skor &amp; peta bersifat indikatif</strong>, bukan peringatan resmi pemerintah. Untuk kondisi darurat, ikuti arahan <strong>BMKG</strong>, <strong>BNPB</strong>, dan <strong>BPBD Kota Medan</strong>.
        </p>
      </section>

      {/* A-10: Akses Darurat Resmi (hanya 112 nasional + tautan .go.id terverifikasi) */}
      <section
        aria-label="Kontak darurat resmi"
        className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-white p-3.5 shadow-xs"
      >
        <div className="min-w-0">
          <p className="text-xs font-extrabold text-[#16326E]">
            Akses Darurat Resmi
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Hubungi <strong>112</strong> (Layanan Darurat Nasional 24 jam) atau buka kanal resmi BPBD/BMKG.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="tel:112"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-red-700 px-3.5 text-xs font-extrabold text-white transition hover:bg-red-800"
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>Panggil 112</span>
          </a>
          <a
            href="https://bpbd.medan.go.id/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#EEF4FB] px-3 text-xs font-bold text-[#16326E] hover:bg-[#dcebfa]"
          >
            <span>bpbd.medan.go.id</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a
            href="https://www.bmkg.go.id/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#EEF4FB] px-3 text-xs font-bold text-[#16326E] hover:bg-[#dcebfa]"
          >
            <span>bmkg.go.id</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Ringkasan Permasalahan, Tujuan & Dataset (Komponen wajib Guidebook Hal. 9) */}
      <section
        aria-label="Permasalahan dan tujuan analisis"
        className="mt-4 grid gap-3 rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs md:grid-cols-3"
      >
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#16326E]">
            Permasalahan
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            Banjir sungai (DAS Deli, Babura, Belawan) dan rob pesisir Medan berulang tiap tahun, namun rekap riwayat, cuaca BMKG, elevasi DEM, dan kondisi genangan jalan terpisah tanpa peta terbuka.
          </p>
        </div>
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0E4A2E]">
            Tujuan Analisis
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            Menjawab: (1) kelurahan &amp; bulan mana paling berulang (2020-2026)? (2) seberapa akurat skor fisik H3 30 m memetakan risiko banjir secara transparan dan dapat diaudit?
          </p>
        </div>
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#B45309]">
            Dataset &amp; Cakupan
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            <strong>67 kejadian unik Kota Medan</strong> (21 kec / 151 kel) + 32 kejadian Pratinjau Sumut (beta), <strong>2.269 sel H3 res-9</strong> (Copernicus DEM 30 m + OSM), BMKG &amp; Open-Meteo.
          </p>
        </div>
      </section>

      {/* Metodologi & UU PDP dalam accordion terbuka untuk audit juri */}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <details open className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
            <h2 className="font-editorial text-base font-bold text-[#16326E]">
              Metodologi, Rumus &amp; Validasi ROC-AUC
            </h2>
            <span className="rounded-lg bg-[#EEF4FB] px-2.5 py-1 text-[11px] font-bold text-[#16326E]">
              Pelajari
            </span>
          </summary>

          <dl className="mt-3 space-y-3 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-700">
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">1. Definisi 1 Kejadian Banjir</dt>
              <dd className="mt-0.5">
                Kombinasi unik <code>(kelurahan, tanggal WIB)</code>. Laporan ganda pada kelurahan dan hari sama digabung agar tidak terhitung dua kali.
              </dd>
            </div>
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">2. Blok Biru 3D &amp; Buffer ±4 m</dt>
              <dd className="mt-0.5">
                Garis genangan dibuffer ±4 m di PostGIS. Tinggi ekstrusi 3D memakai 4 kelas kedalaman (0,10 / 0,45 / 0,75 / 1,10 m) × 8 dengan catatan terbuka &ldquo;skala vertikal dilebihkan&rdquo;.
              </dd>
            </div>
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">3. Flood Score H3 &amp; Kalibrasi Jujur</dt>
              <dd className="mt-0.5 space-y-2">
                <p>
                  Per sel H3 res-9 (~0,1 km²): 60% fisik (HAND DEM 30, sungai OSM 20, padat 10, datar 10) + 40% riwayat decay 5 thn, dikali pengali live hujan + laporan 500 m.
                </p>
                {calibration ? (
                  <div className="space-y-1.5 rounded-xl bg-[#EEF6F0] px-3 py-2 text-[11px] text-[#0E4A2E] tabular-nums">
                    <p>
                      <strong>Kalibrasi ({calibration.total_cells.toLocaleString("id-ID")} sel H3 Medan):</strong>{" "}
                      AUC hipotesis statis = <strong>{calibration.roc_auc_static_hypothesis.toFixed(3)}</strong> ·
                      AUC 5-fold CV = <strong>{calibration.roc_auc_static_cv_mean.toFixed(3)}</strong> (±
                      {calibration.roc_auc_static_cv_std.toFixed(3)})
                      {calibration.roc_auc_temporal_2025_2026 !== null ? (
                        <>
                          {" "}· AUC temporal 2025-2026 ={" "}
                          <strong>{calibration.roc_auc_temporal_2025_2026.toFixed(3)}</strong>
                        </>
                      ) : null}
                      .
                    </p>
                    <p className="text-slate-800">
                      <strong>Keterbatasan DEM 30 m &amp; centroid kelurahan:</strong>{" "}
                      Copernicus DEM GLO-30 (30 m) belum menangkap saluran drainase mikro dan label 67 kejadian historis masih di level centroid kelurahan. Pada regresi logistik 4 fitur fisik, 3/4 koefisien bernilai negatif sehingga bobot terkalibrasi didominasi jarak sungai (
                      {Math.round((calibration.learned_static_weights.dekat_sungai ?? 0) * 100)}%). Skor peta memakai bobot hipotesis multi-faktor dengan ketiga AUC ditampilkan terbuka.
                    </p>
                  </div>
                ) : null}
              </dd>
            </div>
          </dl>
        </details>

        <details className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
            <h2 className="font-editorial text-base font-bold text-[#16326E]">
              Privasi (UU PDP), Hak Cipta &amp; Batasan
            </h2>
            <span className="rounded-lg bg-[#EEF4FB] px-2.5 py-1 text-[11px] font-bold text-[#16326E]">
              Pelajari
            </span>
          </summary>

          <ul className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Anonim tanpa login:</strong> tidak mengumpulkan nama, HP, email, atau IP mentah. Token perangkat di-hash satu arah HMAC-SHA256.
            </li>
            <li>
              <strong>EXIF dihapus otomatis:</strong> GPS EXIF hanya dibaca lokal untuk cek jarak ≤300 m lalu gambar dirender ulang lewat Canvas sebelum diunggah.
            </li>
            <li>
              <strong>Hak cipta media:</strong> nol salin teks artikel berita; hanya fakta terstruktur dan <code>source_url</code> yang disimpan.
            </li>
            <li>
              <strong>Cakupan non-komersial:</strong> data inti lengkap untuk 151 kelurahan Kota Medan; wilayah lain pada Pratinjau Sumut (beta) masih terbatas pada arsip publik.
            </li>
          </ul>
        </details>
      </div>

      {/* Tabel 4 kolom ringkas (AUDIT §5: Nama, Jenis, Jumlah, Tautan) */}
      <section aria-label="Katalog sumber data" className="mt-4 rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <h2 className="font-editorial text-lg font-bold text-[#16326E]">
            Daftar Sumber ({sources.length})
          </h2>
          <Link
            href="/riwayat"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#EEF4FB] px-3.5 text-xs font-bold text-[#16326E] hover:bg-[#dcebfa]"
          >
            Buka Riwayat
          </Link>
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAF8F3] text-[11px] font-extrabold text-[#16326E] uppercase">
                <th className="px-3 py-2">Nama &amp; Lisensi</th>
                <th className="px-3 py-2">Jenis</th>
                <th className="px-3 py-2 text-right">Jumlah</th>
                <th className="px-3 py-2 text-right">Tautan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sources.map((s) => {
                const st = KIND_STYLES[s.kind];
                return (
                  <tr key={s.slug} className="hover:bg-[#FAF8F3]/70">
                    <td className="px-3 py-2.5">
                      <span className="block font-bold text-slate-900">{s.name}</span>
                      <span className="text-[11px] text-slate-600">{s.license}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="tabular-nums px-3 py-2.5 text-right font-extrabold text-[#0E4A2E]">
                      {s.recordCount.toLocaleString("id-ID")}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {s.url && s.url.startsWith("http") ? (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-bold text-[#16326E] hover:underline"
                        >
                          <span>Sumber</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-slate-500">Internal</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-2 md:hidden">
          {sources.map((s) => {
            const st = KIND_STYLES[s.kind];
            return (
              <article key={s.slug} className="rounded-xl border border-slate-200 bg-[#FAF8F3]/70 p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${st.badgeClass}`}>
                      {st.label}
                    </span>
                    <h3 className="mt-1 font-bold text-[#16326E]">{s.name}</h3>
                    <p className="text-[11px] text-slate-600">{s.license}</p>
                  </div>
                  <span className="tabular-nums shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-extrabold text-[#0E4A2E] ring-1 ring-slate-200">
                    {s.recordCount.toLocaleString("id-ID")}
                  </span>
                </div>
                {s.url && s.url.startsWith("http") ? (
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-11 items-center gap-1 font-bold text-[#16326E] underline"
                  >
                    <span>Buka tautan</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>

      <footer className="mt-5 flex justify-end">
        <AttributionFooter />
      </footer>
    </main>
  );
}

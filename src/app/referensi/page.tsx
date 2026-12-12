import Link from "next/link";
import { ExternalLink, ShieldAlert } from "lucide-react";
import { getSourcesCatalog, type SourceCatalogItem } from "@/lib/server/historyData";
import { loadCalibrationMetrics } from "@/lib/server/scoresData";
import { AttributionFooter } from "@/components/layout/AttributionFooter";

export const dynamic = "force-dynamic";

const KIND_STYLES: Record<
  SourceCatalogItem["kind"],
  { label: string; badgeClass: string; confidence: string }
> = {
  pemerintah: {
    label: "Pemerintah",
    badgeClass: "bg-[#0E4A2E] text-white",
    confidence: "●●● (3)",
  },
  "open-data": {
    label: "Open Data",
    badgeClass: "bg-[#16326E] text-white",
    confidence: "Konteks spasial/cuaca",
  },
  berita: {
    label: "Berita Kredibel",
    badgeClass: "bg-[#EEF4FB] text-[#16326E]",
    confidence: "●●○ (2) / ●○○ (1)",
  },
  warga: {
    label: "Laporan Warga",
    badgeClass: "bg-[#F0A818] text-slate-950",
    confidence: "●○○ -> ●●○ (verifikasi)",
  },
};

export default async function ReferensiPage() {
  const sources = await getSourcesCatalog();
  const calibration = loadCalibrationMetrics();
  const totalTaggedRecords = sources.reduce((acc, s) => acc + s.recordCount, 0);

  return (
    <main className="mx-auto min-h-dvh max-w-6xl px-4 pb-28 pt-5 md:pb-10 sm:px-6">
      <header className="border-b border-[#16326E]/15 pb-4">
        <h1 className="font-editorial text-2xl font-bold text-[#16326E] sm:text-3xl">
          Referensi Data, Lisensi &amp; Metodologi
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-700">
          Menjawab &ldquo;datanya dari mana?&rdquo; secara terbuka. Seluruh angka riwayat (33 Kab/Kota Sumut + pilot detail 151 kelurahan Kota Medan), cuaca BMKG, dan peta pada <strong>Siaga Banjir Sumut</strong> bersumber dari {sources.length} sumber terverifikasi dengan tautan langsung ke rujukan asli.
        </p>
      </header>

      {/* Disclaimer utama */}
      <section
        aria-label="Disclaimer produk"
        className="mt-4 flex items-start gap-3 rounded-2xl border border-[#F0A818]/60 bg-[#FFF8E6] p-4 text-xs text-slate-900"
      >
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B45309]" aria-hidden="true" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-extrabold text-[#16326E]">
            Peringatan Indikatif (Bukan Peringatan Resmi Pemerintah)
          </p>
          <p>
            Skor kerawanan banjir, heatmap, dan blok biru 3D bersifat <strong>indikatif</strong> untuk edukasi dan pemetaan warga. Untuk tindakan darurat dan evakuasi resmi, selalu ikuti arahan <strong>BMKG</strong>, <strong>BNPB</strong>, dan <strong>BPBD Kota Medan</strong>.
          </p>
        </div>
      </section>

      {/* Tabel / kartu seluruh sumber data */}
      <section aria-label="Katalog sumber data" className="mt-5 rounded-2xl border border-[#16326E]/12 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
          <div>
            <h2 className="font-editorial text-lg font-bold text-[#16326E]">
              Daftar Sumber &amp; Jumlah Catatan
            </h2>
            <p className="text-xs text-slate-600">
              Total {sources.length} sumber terdata ({totalTaggedRecords.toLocaleString("id-ID")} baris/hari rekaman terhubung).
            </p>
          </div>
          <Link
            href="/riwayat"
            className="inline-flex min-h-11 items-center rounded-xl bg-[#EEF4FB] px-3.5 text-xs font-bold text-[#16326E] hover:bg-[#dcebfa]"
          >
            Lihat Penggunaan di Riwayat
          </Link>
        </div>

        {/* Tampilan tabel untuk desktop & kartu bertumpuk untuk mobile */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAF8F3] text-[11px] font-extrabold text-[#16326E] uppercase">
                <th className="px-3 py-2.5">Sumber</th>
                <th className="px-3 py-2.5">Kelompok</th>
                <th className="px-3 py-2.5">Lisensi &amp; Atribusi</th>
                <th className="px-3 py-2.5 text-right">Catatan</th>
                <th className="px-3 py-2.5">Diperbarui</th>
                <th className="px-3 py-2.5">Status Audit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {sources.map((s) => {
                const st = KIND_STYLES[s.kind];
                return (
                  <tr key={s.slug} className="hover:bg-[#FAF8F3]/70">
                    <td className="px-3 py-3 font-bold text-slate-900">
                      {s.url && s.url.startsWith("http") ? (
                        <a
                          href={s.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#16326E] underline-offset-2 hover:underline"
                        >
                          <span>{s.name}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span>{s.name}</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-bold ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-700">{s.license}</td>
                    <td className="tabular-nums px-3 py-3 text-right font-extrabold text-[#0E4A2E]">
                      {s.recordCount.toLocaleString("id-ID")}
                    </td>
                    <td className="tabular-nums px-3 py-3 text-slate-600">{s.retrievedAt}</td>
                    <td className="px-3 py-3 text-slate-600">{s.statusNote}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-2.5 md:hidden">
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
                  </div>
                  <span className="tabular-nums shrink-0 rounded-lg bg-white px-2 py-1 text-[11px] font-extrabold text-[#0E4A2E] ring-1 ring-slate-200">
                    {s.recordCount.toLocaleString("id-ID")} data
                  </span>
                </div>
                <p className="mt-1.5 text-slate-700">
                  <strong>Lisensi:</strong> {s.license}
                </p>
                <p className="mt-0.5 text-slate-600">{s.statusNote}</p>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                  <span>Diperbarui: {s.retrievedAt}</span>
                  {s.url && s.url.startsWith("http") ? (
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-[#16326E] underline"
                    >
                      <span>Buka tautan</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Metodologi, Rumus & Privasi */}
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border border-[#16326E]/12 bg-white p-5 shadow-xs">
          <h2 className="font-editorial text-lg font-bold text-[#16326E]">
            Metodologi &amp; Definisi Data
          </h2>
          <dl className="mt-3 space-y-3 text-xs leading-relaxed text-slate-700">
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">1. Definisi 1 Kejadian Banjir</dt>
              <dd className="mt-0.5">
                Satu kejadian dihitung sebagai kombinasi unik <code>(kelurahan, tanggal WIB)</code>. Beberapa laporan pada kelurahan dan tanggal yang sama digabung agar tidak terjadi penghitungan ganda.
              </dd>
            </div>
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">2. Visualisasi Blok Biru 3D &amp; Buffer Garis</dt>
              <dd className="mt-0.5">
                Garis genangan sepanjang jalan dibuffer ±4 meter di server PostGIS. Tinggi ekstrusi 3D memakai 4 kelas kedalaman (0,10 m / 0,45 m / 0,75 m / 1,10 m) dikalikan eksagerasi vertikal ×8 dengan catatan terbuka &ldquo;skala vertikal dilebihkan&rdquo;.
              </dd>
            </div>
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">3. Rumus Flood Score v1 &amp; Kalibrasi Ilmiah (Indikatif)</dt>
              <dd className="mt-0.5 space-y-1.5">
                <p>
                  Per sel H3 res-9 (~0,1 km²): <code>static</code> (rendah relatif HAND DEM 30%, jarak sungai OSM 20%, kepadatan terbangun 10%, datar 10%) dikombinasikan 60% dengan <code>history</code> ber-decay 5 tahun (40%), lalu diperkuat pengali <code>live</code> hujan + laporan aktif radius 500 m.
                </p>
                {calibration ? (
                  <div className="space-y-2 rounded-xl bg-[#EEF6F0] px-3 py-2.5 text-[11px] text-[#0E4A2E] tabular-nums">
                    <p>
                      <strong>Hasil kalibrasi ({calibration.total_cells.toLocaleString("id-ID")} sel H3 Medan):</strong>{" "}
                      AUC hipotesis statis = <strong>{calibration.roc_auc_static_hypothesis.toFixed(3)}</strong> ·
                      AUC 5-fold CV fitur fisik = <strong>{calibration.roc_auc_static_cv_mean.toFixed(3)}</strong> (±
                      {calibration.roc_auc_static_cv_std.toFixed(3)})
                      {calibration.roc_auc_temporal_2025_2026 !== null ? (
                        <>
                          {" "}· Validasi temporal 2025-2026 ={" "}
                          <strong>{calibration.roc_auc_temporal_2025_2026.toFixed(3)}</strong>
                        </>
                      ) : null}
                      {" "}· Rata-rata skor koridor rawan BPBD = <strong>{calibration.sanity_check.high_risk_corridor_mean_score}</strong> vs wilayah lain{" "}
                      <strong>{calibration.sanity_check.other_kecamatan_mean_score}</strong>.
                    </p>
                    <p className="text-slate-800">
                      <strong>Keterbatasan metodologi (DEM 30 m &amp; centroid kelurahan):</strong>{" "}
                      Copernicus DEM GLO-30 beresolusi 30 m belum memetakan drainase mikro/gorong-gorong, dan label 67 kejadian historis masih diagregasi pada tingkat centroid/batas kelurahan sehingga AUC fisik hipotesis terbatas di{" "}
                      <strong>{calibration.roc_auc_static_hypothesis.toFixed(3)}</strong>. Pada regresi logistik 4 fitur fisik, 3 dari 4 koefisien mentah bernilai negatif sehingga bobot terkalibrasi didominasi jarak sungai (
                      {Math.round((calibration.learned_static_weights.dekat_sungai ?? 0) * 100)}%). Skor peta mempertahankan bobot hipotesis multi-faktor (60% fisik + 40% riwayat) agar faktor topografi, sungai, kepadatan, dan kemiringan tetap terbaca seimbang.
                    </p>
                  </div>
                ) : null}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-[#16326E]/12 bg-white p-5 shadow-xs">
          <h2 className="font-editorial text-lg font-bold text-[#16326E]">
            Etika, Hak Cipta &amp; Privasi (UU PDP)
          </h2>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Tanpa data pribadi:</strong> warga dapat melapor dan memberi suara tanpa login, nama, nomor HP, atau email. Token perangkat di-hash satu arah dengan HMAC-SHA256; alamat IP mentah tidak disimpan.
            </li>
            <li>
              <strong>Penghapusan EXIF otomatis:</strong> koordinat GPS EXIF hanya dibaca lokal di browser untuk mengecek kecocokan jarak ≤300 m, lalu gambar dikompres ulang via Canvas sehingga seluruh metadata EXIF terhapus sebelum diunggah.
            </li>
            <li>
              <strong>Hak cipta media:</strong> aplikasi tidak pernah menyalin teks artikel berita. Hanya fakta terstruktur (tanggal, lokasi, dampak) dan <code>source_url</code> yang disimpan.
            </li>
            <li>
              <strong>Keterbatasan data:</strong> data historis berasal dari pelaporan publik dan tidak mencakup seluruh genangan lokal yang tidak diberitakan.
            </li>
          </ul>
        </section>
      </div>

      <footer className="mt-6 flex justify-end">
        <AttributionFooter />
      </footer>
    </main>
  );
}

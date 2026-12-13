import Link from "next/link";
import { ArrowRight, BrainCircuit, Database, ExternalLink, PhoneCall, ShieldAlert, Sparkles } from "lucide-react";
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
    <main className="mx-auto min-h-dvh max-w-5xl px-3.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-5 md:pb-10">
      <header className="border-b border-[#16326E]/15 pb-4">
        <span className="inline-block rounded-full bg-[#EEF4FB] px-2.5 py-0.5 text-[10px] font-bold text-[#16326E]">
          Peta Banjir Medan · Pratinjau Sumut (beta)
        </span>
        <h1 className="font-editorial mt-1.5 text-2xl font-bold text-[#16326E] sm:text-3xl">
          Data, Arsitektur ML &amp; Metode
        </h1>
        <p className="mt-1 max-w-2xl text-xs text-slate-700 sm:text-sm">
          {sources.length} sumber terbuka terverifikasi ({totalTaggedRecords.toLocaleString("id-ID")} catatan terhubung), pipeline Data → ML → AI Grounded, batasan jujur, dan kepatuhan UU PDP.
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
            Banjir luapan sungai (DAS Deli, Babura, Belawan, Sunggal) dan rob pesisir Medan berulang tiap tahun, namun rekap historis, prakiraan BMKG, elevasi DEM 30 m, dan simulasi intervensi drainase masih terpisah tanpa analitik spasial terbuka.
          </p>
        </div>
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#0E4A2E]">
            Tujuan Analisis
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            Menjawab: (1) kelurahan &amp; bulan mana paling prioritas pra-Oktober (2020-2026)? (2) bagaimana performa 3 model ML (Hipotesis, Logistic Regression, Random Forest) pada 2.269 sel H3 beserta batasannya? (3) bagaimana dampak simulasi hujan, rob, &amp; drainase?
          </p>
        </div>
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#B45309]">
            Dataset &amp; Cakupan
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">
            <strong>134 kejadian unik lintas 30/33 Kab/Kota Sumut</strong> (67 Kota Medan + 67 Sumut &amp; Deli Serdang incl. Depan Unimed), <strong>3 grid H3 multi-resolusi</strong> (Medan 2.269 res-9, Mebidang 3.398 res-8, Sumut 1.690 res-6) dengan Copernicus DEM 30 m (HAND, lereng, D8 TWI &amp; cekungan), ESA WorldCover 10 m, OSM, serta BMKG &amp; Open-Meteo (hujan + kelembapan tanah live).
          </p>
        </div>
      </section>

      {/* Arsitektur End-to-End: Data -> ML -> AI Grounded */}
      <section
        aria-label="Arsitektur Data ke ML hingga AI Grounded"
        className="mt-4 rounded-2xl border border-[#16326E]/15 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0E4A2E]">
              Arsitektur Sistem Analitik
            </p>
            <h2 className="font-editorial text-lg font-bold text-[#16326E]">
              Alur Data → ML (scikit-learn) → AI Grounded
            </h2>
          </div>
          <Link
            href="/?panel=ai"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#F0A818] px-3.5 text-xs font-extrabold text-[#0E2250] hover:bg-[#e39b0e]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Coba AI Analis</span>
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative rounded-xl border border-[#16326E]/12 bg-[#EEF4FB]/70 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#16326E] px-2.5 py-1 text-[10px] font-extrabold text-white">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                1. Lapisan Data Terbuka
              </span>
              <ArrowRight className="hidden h-4 w-4 text-[#16326E]/50 md:block" aria-hidden="true" />
            </div>
            <p className="mt-2 text-xs font-bold text-slate-900">
              {sources.length} Sumber · Grid H3 Multi-Resolusi Sumut
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
              Copernicus DEM GLO-30 (30 m: elevasi, HAND, D8 TWI &amp; cekungan), ESA WorldCover 10 m (kedap air vs hijau), jaringan sungai/jalan OSM, 134 kejadian terverifikasi Sumut, serta BMKG &amp; Open-Meteo (hujan + kelembapan tanah).
            </p>
          </div>

          <div className="relative rounded-xl border border-[#0E4A2E]/20 bg-[#EEF6F0]/80 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E4A2E] px-2.5 py-1 text-[10px] font-extrabold text-white">
                <BrainCircuit className="h-3.5 w-3.5" aria-hidden="true" />
                2. Benchmark 3 Model ML
              </span>
              <ArrowRight className="hidden h-4 w-4 text-[#0E4A2E]/50 md:block" aria-hidden="true" />
            </div>
            <p className="mt-2 text-xs font-bold text-slate-900">
              Hipotesis · LogReg · Random Forest
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
              Validasi 5-fold StratifiedKFold (nol data leakage), audit spasial GroupKFold antar-kelurahan, uji temporal 2020-2024 ke 2025-2026, plus Simulator What-If DEM 30 m.
            </p>
          </div>

          <div className="rounded-xl border border-[#F0A818]/50 bg-[#FFF8E6]/85 p-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F0A818] px-2.5 py-1 text-[10px] font-extrabold text-[#0E2250]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              3. AI Analis Grounded
            </span>
            <p className="mt-2 text-xs font-bold text-slate-900">
              Gemini API Server-Side + Fallback Data
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
              Endpoint <code>POST /api/ai-analyst</code> dikunci 100% pada JSON nyata (KPI, Top-10, metrik ML, cuaca BMKG, sel H3, skenario What-If), tolak topik di luar banjir, dan rate-limit berbasis hash.
            </p>
          </div>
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
              <dt className="font-extrabold text-[#0E4A2E]">2. Simulator What-If 3D &amp; Skala Vertikal</dt>
              <dd className="mt-0.5">
                Skenario Curah Hujan (0-100 mm/jam), Pasang Rob (+0-2,5 m), dan Intervensi Drainase (0-50%) memodelkan kenaikan muka air indikatif pada 2.269 sel H3. Blok biru 3D memakai eksagerasi <code>×8</code> dengan catatan terbuka &ldquo;skala vertikal dilebihkan&rdquo;.
              </dd>
            </div>
            <div>
              <dt className="font-extrabold text-[#0E4A2E]">3. Benchmark 3 Model ML &amp; Batasan Jujur</dt>
              <dd className="mt-0.5 space-y-2">
                <p>
                  Per sel H3 (Medan res-9, Mebidang res-8, Sumut res-6): 60% 6 fitur fisik murni (HAND DEM 30 m, sungai OSM, cekungan &amp; D8 TWI DEM 30 m, kedap air ESA WorldCover 10 m, padat OSM, lereng datar) + 40% riwayat decay 5 thn, dikali pengali cuaca &amp; kejenuhan tanah live.
                </p>
                {calibration ? (
                  <div className="space-y-1.5 rounded-xl bg-[#EEF6F0] px-3 py-2 text-[11px] text-[#0E4A2E] tabular-nums">
                    <p>
                      <strong>Benchmark ({calibration.total_cells.toLocaleString("id-ID")} sel H3 Medan):</strong>{" "}
                      Hipotesis statis = <strong>{calibration.roc_auc_static_hypothesis.toFixed(3)}</strong> ·
                      Logistic Regression 5-fold CV = <strong>{calibration.roc_auc_static_cv_mean.toFixed(3)}</strong> (±
                      {calibration.roc_auc_static_cv_std.toFixed(3)})
                      {calibration.ml_benchmark?.models.find((m) => m.id === "random_forest") ? (
                        <>
                          {" "}· Random Forest 5-fold CV ={" "}
                          <strong>
                            {calibration.ml_benchmark.models
                              .find((m) => m.id === "random_forest")
                              ?.cv_roc_auc_mean.toFixed(3)}
                          </strong>{" "}
                          (PR-AUC{" "}
                          {calibration.ml_benchmark.models
                            .find((m) => m.id === "random_forest")
                            ?.cv_pr_auc_mean.toFixed(3)}
                          , Brier{" "}
                          {calibration.ml_benchmark.models
                            .find((m) => m.id === "random_forest")
                            ?.cv_brier_mean.toFixed(3)}
                          , F1{" "}
                          {calibration.ml_benchmark.models
                            .find((m) => m.id === "random_forest")
                            ?.cv_f1_mean.toFixed(3)}
                          , GroupKFold{" "}
                          {calibration.ml_benchmark.models
                            .find((m) => m.id === "random_forest")
                            ?.spatial_group_roc_auc_mean.toFixed(3)}
                          )
                        </>
                      ) : null}
                      {calibration.roc_auc_temporal_2025_2026 !== null ? (
                        <>
                          {" "}· Temporal hybrid 2025-2026 ={" "}
                          <strong>{calibration.roc_auc_temporal_2025_2026.toFixed(3)}</strong> (hipotesis) hingga{" "}
                          <strong>
                            {calibration.ml_benchmark?.models
                              .find((m) => m.id === "random_forest")
                              ?.temporal_hybrid_roc_auc?.toFixed(3) ?? "N/A"}
                          </strong>{" "}
                          (Random Forest).
                        </>
                      ) : null}
                    </p>
                    <p className="text-slate-800">
                      <strong>Keterbatasan DEM 30 m &amp; centroid kelurahan:</strong>{" "}
                      Copernicus DEM GLO-30 (30 m, diperkaya TWI &amp; cekungan) serta ESA WorldCover 10 m belum menangkap dimensi parit/gorong-gorong mikro dan label 67 kejadian historis masih di level centroid kelurahan. Penurunan ROC-AUC pada audit spasial StratifiedGroupKFold (
                      {calibration.ml_benchmark?.models
                        .find((m) => m.id === "random_forest")
                        ?.cv_roc_auc_mean.toFixed(3) ?? "N/A"}{" "}
                      ke{" "}
                      {calibration.ml_benchmark?.models
                        .find((m) => m.id === "random_forest")
                        ?.spatial_group_roc_auc_mean.toFixed(3) ?? "N/A"}
                      ) mencatat secara jujur pengaruh autokorelasi spasial antar-sel bertetangga.
                    </p>
                  </div>
                ) : null}
              </dd>
            </div>
          </dl>
        </details>

        <details open className="rounded-2xl border border-[#16326E]/12 bg-white p-4 shadow-xs">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2">
            <h2 className="font-editorial text-base font-bold text-[#16326E]">
              Privasi (UU PDP), Hak Cipta &amp; Kepatuhan
            </h2>
            <span className="rounded-lg bg-[#EEF4FB] px-2.5 py-1 text-[11px] font-bold text-[#16326E]">
              Pelajari
            </span>
          </summary>

          <ul className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-700">
            <li>
              <strong>Nol data pribadi (UU PDP):</strong> dashboard tidak memerlukan login, tidak mengumpulkan nama, HP, email, atau unggahan foto pengguna, dan tidak menyimpan alamat IP mentah.
            </li>
            <li>
              <strong>Keamanan AI Analis &amp; kunci server:</strong> <code>GEMINI_API_KEY</code> hanya dibaca di server Next.js (tidak pernah dikirim ke klien); rate-limit memakai hash SHA-256 sementara di memori dengan guardrail penolakan topik di luar data banjir.
            </li>
            <li>
              <strong>Hak cipta media &amp; tile peta:</strong> nol salin teks artikel berita (hanya fakta terstruktur + <code>source_url</code>); peta memakai tile vektor OpenFreeMap gratis (ODbL, tanpa server tile raster publik OSM).
            </li>
            <li>
              <strong>Lisensi non-komersial &amp; cakupan:</strong> Open-Meteo (CC BY 4.0 non-komersial), BMKG, dan Copernicus DEM (ESA/Airbus) diatribusikan terbuka; mencakup 134 kejadian banjir terverifikasi lintas 30 Kab/Kota Sumut (67 Medan + 67 Sumut &amp; Deli Serdang incl. Depan Unimed) serta grid H3 multi-resolusi (Sumut res-6, Mebidang res-8, Medan res-9).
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

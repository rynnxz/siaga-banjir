"use client";

interface MascotLogoProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Maskot vektor orisinal "Si Deli": berang-berang penjaga sungai Sumatera Utara
 * berjaket hujan kuning amber dengan emblem tetes air di tudung.
 */
export function MascotLogo({ size = "md", className = "" }: MascotLogoProps) {
  const dims =
    size === "sm"
      ? "h-9 w-9"
      : size === "lg"
        ? "h-14 w-14"
        : "h-11 w-11";

  return (
    <svg
      viewBox="0 0 64 64"
      className={`${dims} shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Latar medali bundar biru sungai */}
      <circle cx="32" cy="32" r="30" fill="#EAF2FA" stroke="#16326E" strokeWidth="2.4" />
      <path
        d="M6 46 Q20 40 32 46 T58 46 A28 28 0 0 1 6 46 Z"
        fill="#49ACEF"
        opacity="0.55"
      />

      {/* Tudung jas hujan amber */}
      <path
        d="M14 40 C13 20, 21 11, 32 11 C43 11, 51 20, 50 40 L53 50 C45 55, 19 55, 11 50 Z"
        fill="#F0A818"
        stroke="#16326E"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />

      {/* Telinga mungil menyembul dari tudung */}
      <circle cx="19" cy="18" r="4.5" fill="#B7793A" stroke="#16326E" strokeWidth="1.8" />
      <circle cx="45" cy="18" r="4.5" fill="#B7793A" stroke="#16326E" strokeWidth="1.8" />

      {/* Emblem tetes air biru di dahi tudung */}
      <path
        d="M32 13.5 C29.5 17, 28.5 18.6, 28.5 20.2 A3.5 3.5 0 0 0 35.5 20.2 C35.5 18.6, 34.5 17, 32 13.5 Z"
        fill="#1B67D1"
        stroke="#FFFFFF"
        strokeWidth="1.2"
      />

      {/* Wajah berang-berang hangat */}
      <ellipse cx="32" cy="33" rx="13.5" ry="11.5" fill="#C68B53" stroke="#16326E" strokeWidth="1.8" />
      <ellipse cx="32" cy="36.5" rx="9" ry="6.5" fill="#FAF4E8" />

      {/* Mata ramah & hidung */}
      <circle cx="26.5" cy="31" r="2.1" fill="#16326E" />
      <circle cx="37.5" cy="31" r="2.1" fill="#16326E" />
      <circle cx="27.2" cy="30.3" r="0.7" fill="#FFFFFF" />
      <circle cx="38.2" cy="30.3" r="0.7" fill="#FFFFFF" />
      <ellipse cx="32" cy="35" rx="2.8" ry="2" fill="#16326E" />
      <path
        d="M29.2 38.2 Q32 40.5 34.8 38.2"
        fill="none"
        stroke="#16326E"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Kumis tipis */}
      <path
        d="M20 35.5 L24 36 M20 38.2 L24 37.8 M44 35.5 L40 36 M44 38.2 L40 37.8"
        stroke="#16326E"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Syal hijau hutan siaga */}
      <path
        d="M19 44 Q32 49 45 44 L44 50 Q32 54 20 50 Z"
        fill="#0E4A2E"
        stroke="#16326E"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M35 47 L38 56 L32 55 L31 47 Z" fill="#0E4A2E" stroke="#16326E" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

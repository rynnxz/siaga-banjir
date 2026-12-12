import { redirect } from "next/navigation";

export default function PemerintahRedirectPage() {
  redirect("/riwayat?tab=instansi");
}

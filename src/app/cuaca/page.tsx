import { redirect } from "next/navigation";

export default function CuacaRedirectPage() {
  redirect("/?panel=cuaca");
}

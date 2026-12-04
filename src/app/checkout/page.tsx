import { CheckoutForm } from "./form";

export default async function Checkout({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  return <CheckoutForm m={q.m ?? ""} p={q.p ?? ""} pk={q.pk ?? "1"} ovc={q.ovc ?? ""} />;
}

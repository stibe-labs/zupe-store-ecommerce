import { redirect } from "next/navigation";

export default async function AccountOrderSwitchRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/checkout?mode=switch&orderId=${encodeURIComponent(id || "")}`);
}

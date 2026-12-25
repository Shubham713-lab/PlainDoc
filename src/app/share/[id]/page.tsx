import { SharedReportView } from "@/components/SharedReportView";

export default async function SharePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SharedReportView shareId={id} />;
}

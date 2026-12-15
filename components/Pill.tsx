import { STATUS_COLORS } from "@/lib/schema";

export default function Pill({ value }: { value: unknown }) {
  if (value === null || value === undefined || value === "") return null;
  const v = String(value);
  return <span className={`pill c-${STATUS_COLORS[v] || "plain"}`}>{v}</span>;
}

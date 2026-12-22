"use client";

interface ExpirySelectProps {
  value: string;
  onChange: (value: string) => void;
}

const OPTIONS = [
  { label: "Kein Ablauf", value: "" },
  { label: "1 Stunde", value: "1h" },
  { label: "24 Stunden", value: "24h" },
  { label: "7 Tage", value: "7d" },
  { label: "30 Tage", value: "30d" },
];

export function expiryToDate(value: string): string | undefined {
  if (!value) return undefined;
  const now = Date.now();
  const ms: Record<string, number> = {
    "1h": 60 * 60 * 1000,
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000,
  };
  return new Date(now + (ms[value] ?? 0)).toISOString();
}

export function ExpirySelect({ value, onChange }: ExpirySelectProps) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 rounded-md border border-input bg-background px-2 text-xs text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label="Ablaufdatum"
    >
      {OPTIONS.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

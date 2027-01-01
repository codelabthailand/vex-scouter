/** Totals of a team / season in one card: big number, label under it, three per row. null = not known (—). */
export function FactGrid({ facts }: { facts: [label: string, value: number | string | null][] }) {
  return (
    <dl className="app-card grid grid-cols-3 gap-x-2 gap-y-4 px-4 py-4 text-center">
      {facts.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-2xl font-bold leading-tight">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

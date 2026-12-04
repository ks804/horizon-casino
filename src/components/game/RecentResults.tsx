type Item = { label: string; highlight: boolean };

export default function RecentResults({ items }: { items: Item[] }) {
  return (
    <ol
      aria-label="최근 결과"
      className="flex flex-row gap-2 overflow-x-auto md:flex-col md:overflow-visible"
    >
      {items.slice(0, 10).map((it, i) => (
        <li
          key={i}
          className={`shrink-0 rounded border border-line px-3 py-1 font-mono text-sm ${
            it.highlight ? "font-bold text-accent" : "text-muted"
          }`}
        >
          {it.highlight ? "◆ " : ""}
          {it.label}
        </li>
      ))}
    </ol>
  );
}

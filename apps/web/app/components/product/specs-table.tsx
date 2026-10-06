export function SpecsTable({ specs }: { specs: { key: string; value: string }[] }) {
  if (specs.length === 0) return null;
  return (
    <table className="w-full overflow-hidden rounded-xl text-sm">
      <caption className="sr-only">Specifications</caption>
      <tbody>
        {specs.map((s, i) => (
          <tr key={s.key} className={i % 2 === 0 ? "bg-surface" : "bg-white"}>
            <th scope="row" className="w-2/5 px-4 py-3 text-left align-top font-medium text-muted">
              {s.key}
            </th>
            <td className="px-4 py-3 text-ink">{s.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

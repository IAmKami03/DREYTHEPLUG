import { useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, Download, FileUp } from "lucide-react";
import { PageHeader, Panel } from "~/components/admin/ui";
import { Alert } from "~/components/ui/alert";
import { Button } from "~/components/ui/button";
import { useImportCsv, type ImportResult } from "~/lib/admin-api";

const MAX_BYTES = 2 * 1024 * 1024;

export default function ImportProducts() {
  const importCsv = useImportCsv();
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    setPreview(null);
    setDone(null);
    setProblem(null);
    if (!f) return;
    if (f.size > MAX_BYTES)
      return setProblem("The file is larger than 2 MB. Split it into smaller files.");
    const csv = await f.text();
    setFile({ name: f.name, csv });
    try {
      setPreview(await importCsv.mutateAsync({ csv, dryRun: true }));
    } catch (err) {
      setProblem((err as Error).message);
    }
  }

  async function runImport() {
    if (!file) return;
    try {
      setDone(await importCsv.mutateAsync({ csv: file.csv, dryRun: false }));
      setPreview(null);
    } catch (err) {
      setProblem((err as Error).message);
    }
  }

  const result = done ?? preview;

  return (
    <>
      <Link
        to="/admin/products"
        className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Products
      </Link>
      <PageHeader title="Import products from CSV">
        One row per variant. Rows with the same slug (or name) become one product. Existing slugs
        are updated.
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel>
          <div className="space-y-4">
            <label
              htmlFor="csv-file"
              className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line px-6 py-10 text-center hover:border-secondary"
            >
              <FileUp className="size-8 text-secondary" aria-hidden="true" />
              <span className="font-semibold">{file ? file.name : "Choose a CSV file"}</span>
              <span className="text-xs text-muted">
                Up to 2 MB / 2,000 rows. We check it before anything is saved.
              </span>
            </label>
            <input
              id="csv-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />

            {problem && <Alert tone="error">{problem}</Alert>}
            {importCsv.isPending && <p className="text-sm text-muted">Checking…</p>}

            {result && (
              <div className="space-y-3">
                <Alert tone={result.errors.length ? "error" : "success"}>
                  {result.dryRun ? "Check complete: " : "Import complete: "}
                  {result.created} to create, {result.updated} to update
                  {result.errors.length ? `, ${result.errors.length} problem(s) to fix` : ""}.
                  {!result.dryRun && " "}
                </Alert>
                {result.errors.length > 0 && (
                  <div className="max-h-80 overflow-y-auto rounded-lg border border-line">
                    <table className="w-full text-sm">
                      <thead className="sticky top-0 bg-surface text-left text-xs text-muted uppercase">
                        <tr>
                          <th scope="col" className="px-3 py-2">
                            Row
                          </th>
                          <th scope="col" className="px-3 py-2">
                            Problem
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {result.errors.map((e, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2 font-mono">{e.row}</td>
                            <td className="px-3 py-2">{e.message}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {preview && preview.created + preview.updated > 0 && (
                  <Button onClick={runImport} loading={importCsv.isPending}>
                    Import {preview.created + preview.updated} product(s)
                    {preview.errors.length ? " and skip the rest" : ""}
                  </Button>
                )}
                {done && (
                  <Link
                    to="/admin/products"
                    className="inline-block text-sm font-semibold text-primary hover:underline"
                  >
                    View products
                  </Link>
                )}
              </div>
            )}
          </div>
        </Panel>

        <Panel title="Format">
          <ul className="space-y-2 text-sm text-muted">
            <li>
              <strong className="text-ink">Required:</strong> name, brand, category, sku, price,
              stock
            </li>
            <li>Brand and category must already exist (name or slug).</li>
            <li>Prices in naira, e.g. 850000 or ₦850,000.</li>
            <li>Condition: New, UK-used, US-used or Refurbished.</li>
            <li>Lists use “|”: tags, image_urls, and specs as “Name: value | Name: value”.</li>
            <li>status: active, draft or archived (default draft).</li>
          </ul>
          <a
            href="/api/v1/admin/products/import/template.csv"
            className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <Download className="size-4" aria-hidden="true" /> Download template
          </a>
        </Panel>
      </div>
    </>
  );
}

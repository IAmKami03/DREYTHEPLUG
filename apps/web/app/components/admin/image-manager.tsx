import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Link2, LoaderCircle, Trash2 } from "lucide-react";
import type { ProductImage } from "@dtp/shared";
import { ApiError, api } from "~/lib/api";
import { imageUrl } from "~/lib/images";
import { Alert } from "../ui/alert";
import { Button } from "../ui/button";
import { inputClass } from "./ui";

interface Signature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string;
  uploadUrl: string;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif"];

/** Uploads straight from the browser to Cloudinary using a short-lived signature from our API. */
async function uploadToCloudinary(file: File, sig: Signature): Promise<ProductImage> {
  const body = new FormData();
  body.append("file", file);
  body.append("api_key", sig.apiKey);
  body.append("timestamp", String(sig.timestamp));
  body.append("signature", sig.signature);
  body.append("folder", sig.folder);
  body.append("allowed_formats", sig.allowedFormats);
  const res = await fetch(sig.uploadUrl, { method: "POST", body });
  const json = (await res.json()) as {
    secure_url?: string;
    public_id?: string;
    width?: number;
    height?: number;
    error?: { message: string };
  };
  if (res.status === 401 || res.status === 403) {
    // Cloudinary rejected the store's API key (wrong secret, or a key without upload rights).
    throw new Error(
      "Cloudinary refused the upload: the store's Cloudinary API key isn't allowed to upload images. Use a key with upload permission in the CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET settings on the server.",
    );
  }
  if (!res.ok || !json.secure_url) throw new Error(json.error?.message ?? "Upload failed");
  return {
    url: json.secure_url,
    ...(json.public_id ? { publicId: json.public_id } : {}),
    ...(json.width ? { width: json.width } : {}),
    ...(json.height ? { height: json.height } : {}),
  };
}

interface Props {
  images: ProductImage[];
  onChange: (images: ProductImage[]) => void;
  folder?: "products" | "categories" | "brands";
  max?: number;
  error?: string;
}

export function ImageManager({ images, onChange, folder = "products", max = 12, error }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setProblem(null);
    const list = [...files].slice(0, max - images.length);
    const bad = list.find((f) => !ACCEPT.includes(f.type) || f.size > MAX_BYTES);
    if (bad) {
      setProblem(`"${bad.name}" must be a JPG, PNG, WebP or AVIF image under 10 MB.`);
      return;
    }
    let sig: Signature;
    try {
      sig = await api<Signature>("/admin/uploads/signature", { method: "POST", body: { folder } });
    } catch (err) {
      setProblem(
        err instanceof ApiError && err.code === "UPLOADS_NOT_CONFIGURED"
          ? "Uploads aren't set up yet (Cloudinary keys missing). You can add images by URL below."
          : (err as Error).message,
      );
      return;
    }
    setUploading(list.length);
    const added: ProductImage[] = [];
    for (const file of list) {
      try {
        added.push(await uploadToCloudinary(file, sig));
      } catch (err) {
        setProblem(`Could not upload "${file.name}": ${(err as Error).message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    onChange([...images, ...added]);
    if (fileInput.current) fileInput.current.value = "";
  }

  function addUrl() {
    const trimmed = url.trim();
    if (!/^https:\/\/\S+$/.test(trimmed)) {
      setProblem("Enter a full https:// image link.");
      return;
    }
    setProblem(null);
    onChange([...images, { url: trimmed }]);
    setUrl("");
  }

  const move = (from: number, to: number) => {
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {(problem || error) && <Alert tone="error">{problem ?? error}</Alert>}
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {images.map((img, i) => (
          <li
            key={`${img.url}-${i}`}
            className="group relative overflow-hidden rounded-lg border border-line bg-white"
          >
            <img
              src={imageUrl(img.url, 240)}
              alt={img.alt ?? ""}
              className="aspect-square w-full object-contain"
            />
            {i === 0 && (
              <span className="absolute top-1 left-1 rounded bg-brand px-1.5 py-0.5 text-[10px] font-bold text-white">
                Main
              </span>
            )}
            <div className="flex justify-between border-t border-line bg-card p-1">
              <button
                type="button"
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
                className="inline-flex size-7 items-center justify-center rounded hover:bg-surface disabled:opacity-30"
                aria-label={`Move image ${i + 1} earlier`}
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChange(images.filter((_, j) => j !== i))}
                className="inline-flex size-7 items-center justify-center rounded text-danger hover:bg-danger/10"
                aria-label={`Remove image ${i + 1}`}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={i === images.length - 1}
                onClick={() => move(i, i + 1)}
                className="inline-flex size-7 items-center justify-center rounded hover:bg-surface disabled:opacity-30"
                aria-label={`Move image ${i + 1} later`}
              >
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </li>
        ))}
        {Array.from({ length: uploading }, (_, i) => (
          <li
            key={`up-${i}`}
            className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-line"
          >
            <LoaderCircle className="size-6 animate-spin text-secondary" aria-label="Uploading" />
          </li>
        ))}
      </ul>

      {images.length < max && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPT.join(",")}
            multiple
            className="sr-only"
            id={`upload-${folder}`}
            // The visible button opens this; keep it out of the tab order but named.
            tabIndex={-1}
            aria-label="Choose images to upload"
            onChange={(e) => void onFiles(e.target.files)}
          />
          <Button
            variant="outline"
            onClick={() => fileInput.current?.click()}
            loading={uploading > 0}
          >
            <ImagePlus className="size-4" aria-hidden="true" /> Upload images
          </Button>
          <div className="flex flex-1 gap-2">
            <label htmlFor={`image-url-${folder}`} className="sr-only">
              Image URL
            </label>
            <input
              id={`image-url-${folder}`}
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="…or paste an https:// image link"
              className={inputClass}
            />
            <Button variant="ghost" onClick={addUrl} aria-label="Add image from link">
              <Link2 className="size-4" aria-hidden="true" /> Add
            </Button>
          </div>
        </div>
      )}
      <p className="text-xs text-muted">
        JPG, PNG, WebP or AVIF, up to 10 MB each. The first image is the main photo.
      </p>
    </div>
  );
}

import { cloudinary, cloudinaryConfigured } from "../../config/cloudinary.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";

export const PROOF_MAX_BYTES = 5 * 1024 * 1024;

export interface StoredProof {
  publicId: string;
  resourceType: string;
  format: string;
}

export type ProofContentType = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";

/**
 * Identifies the file from its first bytes rather than trusting the file name
 * or the browser-supplied content type.
 */
export function sniffProofType(buf: Buffer): ProofContentType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  )
    return "image/webp";
  if (buf.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  return null;
}

const FORMAT: Record<ProofContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/**
 * Stores a transfer proof as a *private* Cloudinary asset: it has no public
 * URL, and staff view it through short-lived signed download links.
 */
export async function storeTransferProof(
  buf: Buffer,
  type: ProofContentType,
  reference: string,
): Promise<StoredProof> {
  if (!cloudinaryConfigured) {
    throw new AppError(
      503,
      "UPLOADS_NOT_CONFIGURED",
      "Uploads aren't available right now. Please send your receipt to us on WhatsApp instead.",
    );
  }
  const result = await new Promise<{ public_id: string; resource_type: string; format: string }>(
    (resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `${env.CLOUDINARY_UPLOAD_FOLDER}/transfer-proofs`,
          public_id: `${reference}-${Date.now()}`,
          type: "private",
          resource_type: "image", // Cloudinary stores PDFs as image resources too
          format: FORMAT[type],
          overwrite: false,
        },
        (err, res) => (err || !res ? reject(err ?? new Error("Upload failed")) : resolve(res)),
      );
      stream.end(buf);
    },
  );
  return { publicId: result.public_id, resourceType: result.resource_type, format: result.format };
}

/** A download link valid for 10 minutes. */
export function transferProofUrl(proof: StoredProof): { url: string; expiresAt: string } {
  const expiresAt = Math.round(Date.now() / 1000) + 10 * 60;
  const url = cloudinary.utils.private_download_url(proof.publicId, proof.format, {
    resource_type: proof.resourceType,
    type: "private",
    expires_at: expiresAt,
  });
  return { url, expiresAt: new Date(expiresAt * 1000).toISOString() };
}

import { cloudinary, cloudinaryConfigured } from "../../config/cloudinary.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";

export const UPLOAD_FOLDERS = ["products", "categories", "brands"] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

/** Formats Cloudinary will accept; signed, so the browser can't change it. */
const ALLOWED_FORMATS = "jpg,jpeg,png,webp,avif";

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string;
  uploadUrl: string;
}

/**
 * Signs a direct browser-to-Cloudinary upload. The file never passes through
 * this server; Cloudinary rejects the upload if any signed parameter changes.
 * Signatures are valid for one hour.
 */
export function signUpload(folder: UploadFolder): UploadSignature {
  if (!cloudinaryConfigured) {
    throw new AppError(
      503,
      "UPLOADS_NOT_CONFIGURED",
      "Image uploads are not configured. Set the CLOUDINARY_* variables, or add images by URL.",
    );
  }
  const timestamp = Math.round(Date.now() / 1000);
  const fullFolder = `${env.CLOUDINARY_UPLOAD_FOLDER}/${folder}`;
  const params = { timestamp, folder: fullFolder, allowed_formats: ALLOWED_FORMATS };
  const signature = cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET!);
  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME!,
    apiKey: env.CLOUDINARY_API_KEY!,
    timestamp,
    signature,
    folder: fullFolder,
    allowedFormats: ALLOWED_FORMATS,
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
  };
}

/** Removes an uploaded image (only within our folder). */
export async function deleteUpload(publicId: string): Promise<void> {
  if (!cloudinaryConfigured) return;
  if (!publicId.startsWith(`${env.CLOUDINARY_UPLOAD_FOLDER}/`)) {
    throw new AppError(400, "BAD_REQUEST", "Can only delete images uploaded by this store.");
  }
  await cloudinary.uploader.destroy(publicId, { invalidate: true });
}

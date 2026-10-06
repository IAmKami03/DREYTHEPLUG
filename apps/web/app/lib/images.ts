/**
 * Cloudinary delivers resized, modern-format images on the fly when we insert
 * a transformation after "/upload/". Non-Cloudinary URLs are returned as-is.
 */
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/;

export function imageUrl(url: string, width: number): string {
  const m = CLOUDINARY_UPLOAD.exec(url);
  if (!m) return url;
  return `${m[1]}f_auto,q_auto,c_limit,w_${width}/${m[2]}`;
}

export function imageSrcSet(url: string, widths: number[]): string | undefined {
  if (!CLOUDINARY_UPLOAD.test(url)) return undefined;
  return widths.map((w) => `${imageUrl(url, w)} ${w}w`).join(", ");
}

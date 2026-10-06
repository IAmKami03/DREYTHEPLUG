import { Router } from "express";
import { z } from "zod";
import { validate } from "../../middleware/validate.js";
import { UPLOAD_FOLDERS, deleteUpload, signUpload, type UploadFolder } from "./uploads.service.js";

/** Mounted under /admin (staff or admin only). */
export function adminUploadsRouter(): Router {
  const router = Router();

  router.post(
    "/uploads/signature",
    validate({ body: z.object({ folder: z.enum(UPLOAD_FOLDERS) }) }),
    (req, res) => {
      res.json(signUpload((req.body as { folder: UploadFolder }).folder));
    },
  );

  router.post(
    "/uploads/delete",
    validate({ body: z.object({ publicId: z.string().min(1).max(200) }) }),
    async (req, res) => {
      await deleteUpload((req.body as { publicId: string }).publicId);
      res.status(204).end();
    },
  );

  return router;
}

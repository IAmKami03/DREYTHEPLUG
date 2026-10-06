import { type InferSchemaType, Schema, model } from "mongoose";

/**
 * One document per issued refresh token. Tokens rotate on every refresh; all
 * tokens descended from one sign-in share a `family`. Re-using a rotated token
 * revokes the whole family (likely theft).
 */
const sessionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    jti: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    revokedAt: { type: Date, default: null },
    userAgent: { type: String, maxlength: 300 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

// MongoDB deletes sessions automatically once they expire.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type Session = InferSchemaType<typeof sessionSchema>;
export const SessionModel = model("Session", sessionSchema);

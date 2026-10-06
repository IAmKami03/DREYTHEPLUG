import { type ClientSession, Schema, model } from "mongoose";

/** Gap-free sequences (receipt numbers). */
const counterSchema = new Schema({ _id: { type: String }, seq: { type: Number, default: 0 } });
export const CounterModel = model("Counter", counterSchema);

export async function nextSequence(name: string, session?: ClientSession): Promise<number> {
  const doc = await CounterModel.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", session },
  ).lean();
  return doc!.seq;
}

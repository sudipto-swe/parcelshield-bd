import mongoose, { type Document, Schema } from "mongoose";

export interface IWebhookEvent extends Document {
  provider: string;
  externalEventId: string;
  signatureValid: boolean;
  status: "PROCESSED" | "FAILED";
  payload: Record<string, unknown>;
  processedAt: Date;
  errorMessage?: string;
}

const webhookEventSchema = new Schema<IWebhookEvent>(
  {
    provider: { type: String, required: true },
    externalEventId: { type: String, required: true },
    signatureValid: { type: Boolean, default: true },
    status: { type: String, enum: ["PROCESSED", "FAILED"], default: "PROCESSED" },
    payload: { type: Schema.Types.Mixed, required: true },
    processedAt: { type: Date, default: Date.now },
    errorMessage: { type: String },
  },
  { timestamps: false },
);

webhookEventSchema.index({ provider: 1, externalEventId: 1 }, { unique: true });

export const WebhookEvent = mongoose.model<IWebhookEvent>("WebhookEvent", webhookEventSchema);

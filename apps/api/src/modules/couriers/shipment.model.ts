import mongoose, { type Document, Schema } from "mongoose";
import {
  COURIER_PROVIDERS,
  SHIPMENT_STATUSES,
  type CourierProvider,
  type ShipmentStatus,
} from "@parcelshield/shared";

export interface ITrackingEvent {
  status: ShipmentStatus;
  message: string;
  timestamp: Date;
}

export interface IShipment extends Document {
  tenantId: mongoose.Types.ObjectId;
  orderId: mongoose.Types.ObjectId;
  provider: CourierProvider;
  consignmentId: string;
  trackingCode: string;
  deliveryFeeBdt: number;
  codFeeBdt: number;
  currentStatus: ShipmentStatus;
  trackingHistory: ITrackingEvent[];
  idempotencyKey: string;
  createdAt: Date;
  updatedAt: Date;
}

const shipmentSchema = new Schema<IShipment>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    provider: { type: String, enum: COURIER_PROVIDERS, required: true },
    consignmentId: { type: String, required: true },
    trackingCode: { type: String, required: true },
    deliveryFeeBdt: { type: Number, required: true },
    codFeeBdt: { type: Number, required: true, default: 0 },
    currentStatus: { type: String, enum: SHIPMENT_STATUSES, default: "PICKUP_REQUESTED" },
    trackingHistory: [
      {
        status: { type: String, enum: SHIPMENT_STATUSES, required: true },
        message: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
    idempotencyKey: { type: String, required: true },
  },
  { timestamps: true },
);

shipmentSchema.index({ tenantId: 1, orderId: 1 }, { unique: true });
shipmentSchema.index({ consignmentId: 1 }, { unique: true });
shipmentSchema.index({ idempotencyKey: 1 }, { unique: true });

export const Shipment = mongoose.model<IShipment>("Shipment", shipmentSchema);

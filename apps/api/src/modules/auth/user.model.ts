import mongoose, { type Document, Schema } from "mongoose";

export interface IUser extends Document {
  email: string;
  passwordHash: string;
  fullName: string;
  googleId?: string;
  totpSecret?: string;
  isTotpEnabled: boolean;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, required: true, trim: true },
    googleId: { type: String, sparse: true },
    totpSecret: { type: String },
    isTotpEnabled: { type: Boolean, default: false },
    status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE" },
  },
  { timestamps: true },
);

export const User = mongoose.model<IUser>("User", userSchema);

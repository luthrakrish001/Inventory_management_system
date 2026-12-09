const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const storeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Store name is required"],
      trim: true,
      maxlength: [80, "Store name cannot exceed 80 characters"],
    },
    location: {
      type: String,
      trim: true,
      default: "",
      maxlength: [120, "Location cannot exceed 120 characters"],
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    hasMpin: {
      type: Boolean,
      default: false,
    },
    mpinHash: {
      type: String,
      default: "",
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

storeSchema.index({ user: 1, name: 1 });

storeSchema.methods.matchMpin = async function (enteredMpin) {
  if (!this.mpinHash) return false;
  return bcrypt.compare(String(enteredMpin), this.mpinHash);
};

storeSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.mpinHash;
  return obj;
};

module.exports = mongoose.model("Store", storeSchema);

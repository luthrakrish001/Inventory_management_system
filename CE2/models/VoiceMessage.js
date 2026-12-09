const mongoose = require("mongoose");

const voiceMessageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
      index: true,
    },
    store: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Store",
      required: false,
      index: true,
    },
    senderName: {
      type: String,
      trim: true,
      default: "Store User",
    },
    category: {
      type: String,
      enum: ["General Note", "Sale Update", "Reorder Request", "Help Needed"],
      default: "General Note",
    },
    audioData: {
      type: String,
      required: [true, "Audio recording data is required"],
    },
    mimeType: {
      type: String,
      trim: true,
      default: "audio/webm",
    },
    durationSeconds: {
      type: Number,
      min: 0,
      default: 0,
    },
    transcript: {
      type: String,
      trim: true,
      default: "",
    },
    actionType: {
      type: String,
      enum: ["none", "sale", "reorder"],
      default: "none",
    },
    actionSummary: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["New", "Reviewed"],
      default: "New",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("VoiceMessage", voiceMessageSchema);

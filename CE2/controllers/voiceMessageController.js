const VoiceMessage = require("../models/VoiceMessage");
const { applyStoreScope } = require("../middleware/storeMiddleware");

const ALLOWED_CATEGORIES = ["General Note", "Sale Update", "Reorder Request", "Help Needed"];
const ALLOWED_ACTION_TYPES = ["none", "sale", "reorder"];

/**
 * @desc    Save a newly recorded voice message
 * @route   POST /api/voice-messages
 * @access  Private (optionalAuth)
 */
const createVoiceMessage = async (req, res, next) => {
  try {
    const {
      audioData,
      mimeType,
      durationSeconds,
      transcript,
      category,
      senderName,
      actionType,
      actionSummary,
      status,
    } = req.body;
    const userId = req.user ? req.user._id : null;

    if (
      !audioData ||
      typeof audioData !== "string" ||
      (!audioData.startsWith("data:audio/") && !audioData.startsWith("data:video/webm"))
    ) {
      return res.status(400).json({
        success: false,
        error: "Valid audio recording data is required",
      });
    }

    const cleanCategory = ALLOWED_CATEGORIES.includes(category) ? category : "General Note";
    const cleanActionType = ALLOWED_ACTION_TYPES.includes(actionType) ? actionType : "none";
    const cleanStatus = ["New", "Reviewed"].includes(status) ? status : "New";
    const resolvedSender =
      (senderName && senderName.trim()) ||
      (req.user && req.user.name) ||
      "Store User";

    const voiceMessage = await VoiceMessage.create({
      user: userId,
      store: req.storeId || null,
      senderName: resolvedSender,
      category: cleanCategory,
      audioData,
      mimeType: typeof mimeType === "string" && mimeType ? mimeType : "audio/webm",
      durationSeconds: Math.max(0, Number(durationSeconds) || 0),
      transcript: typeof transcript === "string" ? transcript.trim() : "",
      actionType: cleanActionType,
      actionSummary: typeof actionSummary === "string" ? actionSummary.trim() : "",
      status: cleanStatus,
    });

    res.status(201).json({
      success: true,
      message: "Voice message recorded and saved",
      data: voiceMessage,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all recorded voice messages (newest first)
 * @route   GET /api/voice-messages
 * @access  Private (optionalAuth)
 */
const getVoiceMessages = async (req, res, next) => {
  try {
    const query = applyStoreScope({}, req);
    if (req.query.status && ["New", "Reviewed"].includes(req.query.status)) {
      query.status = req.query.status;
    }

    const messages = await VoiceMessage.find(query).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: messages.length,
      data: messages,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update voice message status or transcript
 * @route   PUT /api/voice-messages/:id
 * @access  Private (optionalAuth)
 */
const updateVoiceMessage = async (req, res, next) => {
  try {
    const { status, transcript } = req.body;
    const voiceMessage = await VoiceMessage.findById(req.params.id);

    if (!voiceMessage) {
      return res.status(404).json({
        success: false,
        error: "Voice message not found",
      });
    }

    if (status && ["New", "Reviewed"].includes(status)) {
      voiceMessage.status = status;
    }
    if (transcript !== undefined && typeof transcript === "string") {
      voiceMessage.transcript = transcript.trim();
    }

    await voiceMessage.save();

    res.status(200).json({
      success: true,
      message: "Voice message updated",
      data: voiceMessage,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete a voice message
 * @route   DELETE /api/voice-messages/:id
 * @access  Private (optionalAuth)
 */
const deleteVoiceMessage = async (req, res, next) => {
  try {
    const voiceMessage = await VoiceMessage.findById(req.params.id);

    if (!voiceMessage) {
      return res.status(404).json({
        success: false,
        error: "Voice message not found",
      });
    }

    await VoiceMessage.findByIdAndDelete(voiceMessage._id);

    res.status(200).json({
      success: true,
      message: "Voice message deleted",
      data: { id: req.params.id },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createVoiceMessage,
  getVoiceMessages,
  updateVoiceMessage,
  deleteVoiceMessage,
};

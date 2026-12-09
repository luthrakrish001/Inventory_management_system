const express = require("express");
const router = express.Router();
const {
  createVoiceMessage,
  getVoiceMessages,
  updateVoiceMessage,
  deleteVoiceMessage,
} = require("../controllers/voiceMessageController");
const { optionalAuth } = require("../middleware/authMiddleware");
const { attachStoreContext } = require("../middleware/storeMiddleware");

router.use(optionalAuth, attachStoreContext);

router
  .route("/")
  .get(getVoiceMessages)
  .post(createVoiceMessage);

router
  .route("/:id")
  .put(updateVoiceMessage)
  .delete(deleteVoiceMessage);

module.exports = router;

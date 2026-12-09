import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { parseVoiceCommand } from "../../utils/inventory";

const MAX_RECORDING_SECONDS = 60;
const TOPICS = ["General Note", "Sale Update", "Reorder Request", "Help Needed"];

function pickSupportedMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export default function VoiceMessageModal({
  isOpen,
  senderName,
  products = [],
  onClose,
  onSave,
}) {
  const { showToast } = useToast();

  const [category, setCategory] = useState("General Note");
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [mimeType, setMimeType] = useState("audio/webm");
  const [transcript, setTranscript] = useState("");
  const [micError, setMicError] = useState("");
  const [sending, setSending] = useState(false);

  // Detected or manually chosen inventory action
  const [actionType, setActionType] = useState("none"); // "none" | "sale" | "reorder"
  const [actionProductId, setActionProductId] = useState("");
  const [actionQuantity, setActionQuantity] = useState("1");
  const [actionError, setActionError] = useState("");
  const [manualOverride, setManualOverride] = useState(false);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const recognitionRef = useRef(null);
  const previewUrlRef = useRef("");
  const finalTranscriptRef = useRef("");

  const stopMediaTracks = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const resetRecording = useCallback(() => {
    stopMediaTracks();
    mediaRecorderRef.current = null;
    chunksRef.current = [];
    finalTranscriptRef.current = "";
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
    setIsRecording(false);
    setElapsedSeconds(0);
    setRecordedBlob(null);
    setPreviewUrl("");
    setTranscript("");
    setMicError("");
    setActionType("none");
    setActionProductId("");
    setActionQuantity("1");
    setActionError("");
    setManualOverride(false);
  }, [stopMediaTracks]);

  useEffect(() => {
    if (!isOpen) {
      resetRecording();
      setCategory("General Note");
    }
    return () => {
      stopMediaTracks();
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = "";
      }
    };
  }, [isOpen, resetRecording, stopMediaTracks]);

  // Auto-detect Sale or Reorder command from spoken/typed transcript
  useEffect(() => {
    if (manualOverride || !transcript.trim()) return;
    const parsed = parseVoiceCommand(transcript, products, category);
    if (parsed.actionType !== "none") {
      setActionType(parsed.actionType);
      setCategory(parsed.actionType === "sale" ? "Sale Update" : "Reorder Request");
    }
    if (parsed.productId) {
      setActionProductId(parsed.productId);
    }
    if (parsed.quantity > 0) {
      setActionQuantity(String(parsed.quantity));
    }
  }, [transcript, products, category, manualOverride]);

  if (!isOpen) return null;

  const selectedProduct = products.find((p) => p.id === actionProductId);
  const qtyNum = Number(actionQuantity) || 0;

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    stopMediaTracks();
    setIsRecording(false);
  };

  const startRecording = async () => {
    setMicError("");
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicError("Voice recording is not supported in this browser.");
      return;
    }

    resetRecording();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const chosenType = pickSupportedMimeType();
      const recorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      const actualMime = recorder.mimeType || chosenType || "audio/webm";
      setMimeType(actualMime);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: actualMime });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          previewUrlRef.current = url;
          setRecordedBlob(blob);
          setPreviewUrl(url);
        }
        stopMediaTracks();
        setIsRecording(false);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setElapsedSeconds(0);

      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = true;
          recognition.interimResults = true;
          recognition.lang = "en-US";
          finalTranscriptRef.current = "";

          recognition.onresult = (event) => {
            let interim = "";
            for (let i = event.resultIndex; i < event.results.length; i += 1) {
              const piece = event.results[i][0].transcript;
              if (event.results[i].isFinal) {
                finalTranscriptRef.current += `${piece} `;
              } else {
                interim += piece;
              }
            }
            setTranscript(`${finalTranscriptRef.current}${interim}`.trim());
          };

          recognition.onerror = () => {};
          recognition.start();
          recognitionRef.current = recognition;
        } catch {}
      }

      const startedAt = Date.now();
      timerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSeconds(secs);
        if (secs >= MAX_RECORDING_SECONDS) {
          stopRecording();
        }
      }, 250);
    } catch (err) {
      stopMediaTracks();
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setMicError("Microphone permission was denied. Please allow microphone access to record.");
      } else if (err?.name === "NotFoundError") {
        setMicError("No microphone was found on this device.");
      } else {
        setMicError(err?.message || "Could not start microphone recording.");
      }
    }
  };

  const handleTopicChange = (topic) => {
    setCategory(topic);
    if (topic === "Sale Update" && actionType === "none") {
      setActionType("sale");
    } else if (topic === "Reorder Request" && actionType === "none") {
      setActionType("reorder");
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!recordedBlob) return;

    setActionError("");
    if (actionType !== "none") {
      if (!actionProductId || !selectedProduct) {
        setActionError("Please select which product to update.");
        return;
      }
      if (!qtyNum || qtyNum <= 0) {
        setActionError("Please enter a quantity greater than 0.");
        return;
      }
      if (actionType === "sale" && qtyNum > selectedProduct.stock) {
        setActionError(`Only ${selectedProduct.stock} unit(s) left in stock.`);
        return;
      }
    }

    setSending(true);
    try {
      const audioData = await blobToDataUrl(recordedBlob);
      await onSave({
        voicePayload: {
          senderName: senderName || "Store User",
          category,
          audioData,
          mimeType,
          durationSeconds: Math.max(1, elapsedSeconds),
          transcript: transcript.trim(),
        },
        action:
          actionType !== "none"
            ? {
                type: actionType,
                product: selectedProduct,
                quantity: qtyNum,
              }
            : null,
      });
      onClose();
    } catch (err) {
      showToast(err.message || "Failed to send voice message.", "error");
    } finally {
      setSending(false);
    }
  };

  const submitLabel = sending
    ? "Processing..."
    : actionType === "sale"
      ? "Send & Mark Sold"
      : actionType === "reorder"
        ? "Send & Place Reorder"
        : "Send Voice Message";

  return (
    <div id="voiceMessageModal" className="modal-overlay">
      <div className="modal">
        <div className="modal-header">
          <h3>Voice Command &amp; Message</h3>
          <button type="button" className="modal-close" onClick={onClose}>
            &times;
          </button>
        </div>

        <form onSubmit={handleSend}>
          <p className="voice-helper-text">
            Speak naturally to mark an item sold, reorder stock, or leave a voice note.
            <br />
            Try saying: <em>&ldquo;Sold 3 Wireless Ergonomic Mouse&rdquo;</em> or{" "}
            <em>&ldquo;Reorder 20 Mechanical Gaming Keyboard&rdquo;</em>.
          </p>

          <div className="form-group">
            <label>Topic</label>
            <div className="voice-topic-pills">
              {TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  className={`voice-topic-pill ${category === topic ? "active" : ""}`}
                  onClick={() => handleTopicChange(topic)}
                  disabled={isRecording}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div className="voice-recorder-box">
            {!recordedBlob ? (
              <>
                <button
                  type="button"
                  className={`voice-record-circle ${isRecording ? "recording" : ""}`}
                  onClick={isRecording ? stopRecording : startRecording}
                  aria-label={isRecording ? "Stop recording" : "Start recording"}
                >
                  <span className="voice-record-icon">{isRecording ? "■" : "🎤"}</span>
                </button>
                <div className="voice-timer mono">
                  {formatDuration(elapsedSeconds)} / {formatDuration(MAX_RECORDING_SECONDS)}
                </div>
                <p className="voice-status-label">
                  {isRecording
                    ? "Listening... Tap the square button when you finish speaking."
                    : "Tap the microphone to start recording"}
                </p>
              </>
            ) : (
              <div className="voice-preview-box">
                <span className="voice-preview-ready">
                  Recorded ({formatDuration(Math.max(1, elapsedSeconds))})
                </span>
                <audio controls src={previewUrl} className="voice-audio-player" />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={resetRecording}
                >
                  Re-record
                </button>
              </div>
            )}

            {micError && <p className="error-text voice-error">{micError}</p>}
          </div>

          {(isRecording || recordedBlob || transcript) && (
            <div className="form-group">
              <label htmlFor="voiceTranscript">
                Spoken Transcript / Note
              </label>
              <textarea
                id="voiceTranscript"
                rows={2}
                placeholder='e.g. "Sold 2 Wireless Mouse" or "Reorder 15 Headphones"'
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                disabled={isRecording}
              />
            </div>
          )}

          {recordedBlob && (
            <div className="voice-action-card">
              <div className="voice-action-header">
                <span className="voice-action-title">
                  {actionType !== "none" ? "⚡ Detected Inventory Action" : "Inventory Action (Optional)"}
                </span>
              </div>

              <div className="voice-topic-pills">
                <button
                  type="button"
                  className={`voice-topic-pill ${actionType === "none" ? "active" : ""}`}
                  onClick={() => {
                    setManualOverride(true);
                    setActionType("none");
                    setActionError("");
                  }}
                >
                  Voice Note Only
                </button>
                <button
                  type="button"
                  className={`voice-topic-pill ${actionType === "sale" ? "active" : ""}`}
                  onClick={() => {
                    setManualOverride(true);
                    setActionType("sale");
                    setCategory("Sale Update");
                    setActionError("");
                  }}
                >
                  Mark Item Sold
                </button>
                <button
                  type="button"
                  className={`voice-topic-pill ${actionType === "reorder" ? "active" : ""}`}
                  onClick={() => {
                    setManualOverride(true);
                    setActionType("reorder");
                    setCategory("Reorder Request");
                    setActionError("");
                  }}
                >
                  Place Reorder
                </button>
              </div>

              {actionType !== "none" && (
                <div className="voice-action-fields">
                  <div className="form-group">
                    <label htmlFor="voiceActionProduct">Product *</label>
                    <select
                      id="voiceActionProduct"
                      value={actionProductId}
                      onChange={(e) => {
                        setManualOverride(true);
                        setActionProductId(e.target.value);
                        setActionError("");
                      }}
                    >
                      <option value="">-- Select a product --</option>
                      {products.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name} ({product.stock} in stock)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="voiceActionQuantity">Quantity *</label>
                    <input
                      type="number"
                      id="voiceActionQuantity"
                      min="1"
                      value={actionQuantity}
                      onChange={(e) => {
                        setManualOverride(true);
                        setActionQuantity(e.target.value);
                        setActionError("");
                      }}
                    />
                  </div>
                </div>
              )}

              {actionType === "reorder" && selectedProduct && qtyNum > 0 && (
                <p className="voice-action-bill">
                  Estimated Reorder Bill:{" "}
                  <strong>
                    ₹
                    {(qtyNum * (selectedProduct.costPrice || 0)).toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    })}
                  </strong>{" "}
                  (₹{selectedProduct.costPrice} / unit)
                </p>
              )}

              {actionError && <p className="error-text">{actionError}</p>}
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!recordedBlob || isRecording || sending}
            >
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}


import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";

import {
  getCaptures,
  getCaptureDetails,
} from "../services/captures";

import { createSocketConnection } from "../services/socket";
import {
  addCaptureIfMissing,
  getCaptureRows,
  mergeCaptureRows,
} from "../services/captureHistory";
import { startInspectorSocket } from "../services/inspectorSocket";
import { useAuth } from "../context/useAuth";

import "./EndpointDetails.css";

// Format date and time
function formatDate(date) {
  if (!date) return "Unknown time";

  return new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

// Format request body
function formatBody(body) {
  if (body === null || body === undefined || body === "") {
    return "No request body";
  }

  if (typeof body === "object") {
    return JSON.stringify(body, null, 2);
  }

  return String(body);
}

// JSON syntax highlighting
function JsonBlock({ value }) {
  const json = JSON.stringify(value ?? {}, null, 2);

  const regex =
    /("(?:\\.|[^"\\])*"\s*:)|("(?:\\.|[^"\\])*")|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g;

  const parts = [];
  let lastIndex = 0;
  let index = 0;

  for (const match of json.matchAll(regex)) {
    const start = match.index;

    if (start > lastIndex) {
      parts.push(json.slice(lastIndex, start));
    }

    let className = "json-number";

    if (match[1]) {
      className = "json-key";
    } else if (match[2]) {
      className = "json-string";
    } else if (match[4] === "null") {
      className = "json-null";
    } else if (match[4]) {
      className = "json-boolean";
    }

    parts.push(
      <span className={className} key={index++}>
        {match[0]}
      </span>
    );

    lastIndex = start + match[0].length;
  }

  if (lastIndex < json.length) {
    parts.push(json.slice(lastIndex));
  }

  return (
    <pre className="code-block">
      <code>{parts}</code>
    </pre>
  );
}

// Individual capture details
function CaptureInspector({ capture, onClose }) {
  if (!capture) return null;

  const isJsonBody =
    typeof capture.body === "object" &&
    capture.body !== null;

  return (
    <div className="capture-detail-panel">

      <div className="detail-header">
        <div>
          <span className="detail-eyebrow">
            REQUEST DETAILS
          </span>

          <h2>Capture Inspector</h2>
        </div>

        <button
          className="close-detail-button"
          onClick={onClose}
          aria-label="Close capture details"
        >
          ×
        </button>
      </div>

      <div className="detail-meta">
        <span
          className={`method-badge method-${capture.method?.toLowerCase()}`}
        >
          {capture.method || "UNKNOWN"}
        </span>

        <span className="detail-time">
          {formatDate(capture.receivedAt)}
        </span>
      </div>

      {/* Request information */}
      <div className="detail-section">
        <h3>Request Information</h3>

        <div className="info-row">
          <span>Content Type</span>

          <strong>
            {capture.contentType || "Not specified"}
          </strong>
        </div>

        <div className="info-row">
          <span>Capture ID</span>

          <strong className="capture-id">
            {capture._id || capture.id || "Not available"}
          </strong>
        </div>
      </div>

      {/* Headers */}
      <details
        className="detail-section collapsible-section"
        open
      >
        <summary>Headers</summary>

        <JsonBlock value={capture.headers || {}} />
      </details>

      {/* Query parameters */}
      <details
        className="detail-section collapsible-section"
        open
      >
        <summary>Query Parameters</summary>

        <JsonBlock value={capture.query || {}} />
      </details>

      {/* Request body */}
      <details
        className="detail-section collapsible-section"
        open
      >
        <summary>Request Body</summary>

        {isJsonBody ? (
          <JsonBlock value={capture.body} />
        ) : (
          <pre className="code-block request-body">
            {formatBody(capture.body)}
          </pre>
        )}
      </details>

    </div>
  );
}

export default function EndpointDetails() {
  const { id } = useParams();
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const [captures, setCaptures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [socketStatus, setSocketStatus] = useState("Connecting");
  const [selectedCapture, setSelectedCapture] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const historyRequestId = useRef(0);
  const isMounted = useRef(false);

  const reloadCaptureHistory = useCallback(async () => {
    const requestId = ++historyRequestId.current;

    try {
      const response = await getCaptures(id, 1);
      const rows = getCaptureRows(response);

      if (!isMounted.current || requestId !== historyRequestId.current) {
        return;
      }

      setCaptures((currentRows) => mergeCaptureRows(currentRows, rows));
      setError("");
    } catch (err) {
      console.error("Load captures error:", err);

      if (isMounted.current && requestId === historyRequestId.current) {
        setError(
          err.response?.data?.message || "Unable to load webhook captures."
        );
      }
    }
  }, [id]);

  useEffect(() => {
    let active = true;

    async function loadInitialCaptureHistory() {
      const requestId = ++historyRequestId.current;
      isMounted.current = true;
      setLoading(true);

      try {
        const response = await getCaptures(id, 1);
        const rows = getCaptureRows(response);

        if (active && requestId === historyRequestId.current) {
          setCaptures((currentRows) =>
            mergeCaptureRows(currentRows, rows)
          );
          setError("");
        }
      } catch (err) {
        console.error("Load captures error:", err);

        if (active && requestId === historyRequestId.current) {
          setError(
            err.response?.data?.message || "Unable to load webhook captures."
          );
        }
      } finally {
        if (active && requestId === historyRequestId.current) {
          setLoading(false);
        }
      }
    }

    loadInitialCaptureHistory();

    return () => {
      active = false;
      isMounted.current = false;
    };
  }, [id]);

  // Socket.IO real-time connection
  useEffect(() => {
    if (!token || !id) return;

    const cleanupSocket = startInspectorSocket(
      createSocketConnection,
      token,
      id,
      {
        reloadHistory: () => reloadCaptureHistory(),
        onStatus: setSocketStatus,
        onCapture: (capture) => {
          setCaptures((currentRows) =>
            addCaptureIfMissing(currentRows, capture)
          );
        },
        onAuthenticationError: () => {
          logout();
          navigate("/login", { replace: true });
        }
      }
    );

    return () => {
      cleanupSocket("unmount or endpoint/auth dependency change");
    };
  }, [id, token, logout, navigate, reloadCaptureHistory]);

  // Fetch individual capture details
  async function handleViewDetails(captureId) {
    try {
      setDetailLoading(true);
      setError("");

      // getCaptureDetails already returns response.data
      const data = await getCaptureDetails(id, captureId);

      console.log("Capture details API response:", data);

      const capture =
        data.capture ||
        data.data?.capture ||
        data.data;

      if (!capture || !(capture._id || capture.id)) {
        throw new Error(
          "Invalid capture response from server."
        );
      }

      setSelectedCapture(capture);
    } catch (err) {
      console.error("View details error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Unable to load capture details."
      );
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="inspector-page">
      <div className="inspector-container">

        {/* Top navigation */}
        <header className="inspector-topbar">
          <Link to="/dashboard" className="back-link">
            ← Back to Dashboard
          </Link>

          <div
            className={`live-status status-${socketStatus
              .toLowerCase()
              .replaceAll(" ", "-")}`}
          >
            <span className="status-dot"></span>
            {socketStatus}
          </div>
        </header>

        {/* Page heading */}
        <section className="inspector-heading">
          <div>
            <span className="section-eyebrow">
              WEBHOOK MONITORING
            </span>

            <h1>Capture Inspector</h1>

            <p>
              Monitor incoming requests and inspect their payloads
              in real time.
            </p>
          </div>

          <div className="capture-count">
            <span>{captures.length}</span>
            <small>Recent captures</small>
          </div>
        </section>

        {error && (
          <div className="inspector-error">
            {error}
          </div>
        )}

        {/* Main inspector layout */}
        <div className="inspector-layout">

          {/* Capture list */}
          <section className="capture-list-section">
            <div className="list-heading">
              <div>
                <h2>Incoming Requests</h2>

                <p>
                  Latest webhook events received by this endpoint.
                </p>
              </div>
            </div>

            {loading ? (
              <div className="inspector-state">
                <div className="loading-spinner"></div>
                <p>Loading captures...</p>
              </div>
            ) : captures.length === 0 ? (
              <div className="inspector-state empty-state">
                <div className="empty-icon">⌁</div>

                <h3>No requests received yet</h3>

                <p>
                  Send a request to your webhook URL. New captures
                  will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="capture-list">
                {captures.map((capture) => {
                  const captureId = capture._id || capture.id;

                  return (
                    <article
                      className={`capture-card ${
                        (selectedCapture?._id ||
                          selectedCapture?.id) === captureId
                          ? "capture-card-selected"
                          : ""
                      }`}
                      key={captureId}
                    >
                      <div className="capture-card-top">
                        <span
                          className={`method-badge method-${capture.method?.toLowerCase()}`}
                        >
                          {capture.method}
                        </span>

                        <span className="capture-date">
                          {formatDate(capture.receivedAt)}
                        </span>
                      </div>

                      <div className="capture-card-bottom">
                        <span className="capture-content-type">
                          {capture.contentType ||
                            "Unknown content type"}
                        </span>

                        <button
                          className="view-details-button"
                          onClick={() =>
                            handleViewDetails(captureId)
                          }
                          disabled={detailLoading}
                        >
                          View Details →
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Capture details */}
          <section className="capture-details-section">
            {detailLoading ? (
              <div className="inspector-state">
                <div className="loading-spinner"></div>
                <p>Loading request details...</p>
              </div>
            ) : selectedCapture ? (
              <CaptureInspector
                capture={selectedCapture}
                onClose={() => setSelectedCapture(null)}
              />
            ) : (
              <div className="inspector-state detail-placeholder">
                <div className="detail-placeholder-icon">⌕</div>

                <h3>Select a request</h3>

                <p>
                  Choose a capture from the list to inspect its
                  headers, query parameters and request body.
                </p>
              </div>
            )}
          </section>

        </div>
      </div>
    </div>
  );
}


import { useEffect, useState } from "react";
import { useAuth } from "../context/useAuth";
import { useNavigate, Link, useLocation } from "react-router-dom";
import {
  getEndpoints,
  createEndpoint,
  deleteEndpoint,
} from "../services/endpoints";
import "./Dashboard.css";

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [endpoints, setEndpoints] = useState([]);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState(null);

  const isEndpointsActive = location.hash === "#endpoints";

  // Load endpoints when the dashboard mounts
  useEffect(() => {
    let cancelled = false;

    const fetchEndpoints = async () => {
      try {
        const data = await getEndpoints();

        if (!cancelled) {
          setEndpoints(data.data || []);
          setError("");
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message || "Failed to load endpoints"
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchEndpoints();

    return () => {
      cancelled = true;
    };
  }, []);

  // Scroll to endpoint section when sidebar link is clicked
  useEffect(() => {
    if (location.hash === "#endpoints") {
      document.getElementById("endpoints")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [location.hash]);

  const handleCreate = async (e) => {
    e.preventDefault();

    if (!name.trim()) return;

    try {
      setCreating(true);
      setError("");

      const result = await createEndpoint(name.trim());

      setEndpoints((previous) => [
        result.endpoint,
        ...previous,
      ]);

      setName("");
    } catch (err) {
      setError(
        err.response?.data?.message || "Endpoint creation failed"
      );
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this endpoint and all its captures?")) {
      return;
    }

    try {
      setError("");
      await deleteEndpoint(id);

      setEndpoints((previous) =>
        previous.filter((endpoint) => endpoint.id !== id)
      );
    } catch (err) {
      setError(
        err.response?.data?.message || "Endpoint deletion failed"
      );
    }
  };

  const handleCopy = async (url, id) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);

      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError("Unable to copy webhook URL");
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="dashboard-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">W</div>
          <span>
            Webhook<span className="brand-highlight">Hub</span>
          </span>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-label">WORKSPACE</p>

          <Link
            to="/dashboard"
            className={`sidebar-link ${
              !isEndpointsActive ? "active" : ""
            }`}
          >
            <span>▦</span>
            Overview
          </Link>

          <Link
            to="/dashboard#endpoints"
            className={`sidebar-link ${
              isEndpointsActive ? "active" : ""
            }`}
          >
            <span>⌘</span>
            Endpoints
          </Link>
        </div>

        <div className="sidebar-bottom">
          <div className="user-profile">
            <div className="avatar">
              {user?.email?.charAt(0).toUpperCase() || "U"}
            </div>

            <div className="user-info">
              <strong>{user?.email || "User"}</strong>
              <span>Personal workspace</span>
            </div>
          </div>

          <button className="logout-button" onClick={handleLogout}>
            ↪ Logout
          </button>
        </div>
      </aside>

      {/* Main dashboard */}
      <main className="dashboard-main">
        <header className="topbar">
          <div>
            <p className="breadcrumb">Workspace / Overview</p>
            <span className="topbar-title">Developer Console</span>
          </div>

          <div className="connection-status">
            <span className="status-dot"></span>
            Backend connected
          </div>
        </header>

        <section className="dashboard-content">
          <div className="welcome-section">
            <div>
              <p className="eyebrow">YOUR WORKSPACE</p>
              <h1>Dashboard</h1>
              <p className="welcome-description">
                Manage your webhook endpoints and inspect incoming requests.
              </p>
            </div>

            <div className="date-label">
              ◷ Webhook monitoring
            </div>
          </div>

          {/* Statistics */}
          <section className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon purple">⌘</div>
              <p>Total endpoints</p>
              <h2>{loading ? "—" : endpoints.length}</h2>
              <span>Created in your workspace</span>
            </div>

            <div className="stat-card">
              <div className="stat-icon green">↗</div>
              <p>Workspace status</p>
              <h2 className="online-text">Active</h2>
              <span>Your workspace is ready</span>
            </div>
          </section>

          {/* Create endpoint */}
          <section className="create-section">
            <div className="section-heading">
              <div>
                <h2>Create an endpoint</h2>
                <p>
                  Generate a unique URL to start receiving webhooks.
                </p>
              </div>

              <div className="create-icon">＋</div>
            </div>

            <form className="create-form" onSubmit={handleCreate}>
              <input
                type="text"
                placeholder="e.g. GitHub Notifications"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                required
              />

              <button type="submit" disabled={creating}>
                {creating ? "Creating..." : "+ Create endpoint"}
              </button>
            </form>

            {error && <p className="dashboard-error">{error}</p>}
          </section>

          {/* Endpoints */}
          <section className="endpoints-section" id="endpoints">
            <div className="section-heading">
              <div>
                <h2>Your endpoints</h2>
                <p>
                  Manage and inspect your webhook destinations.
                </p>
              </div>

              <span className="endpoint-count">
                {endpoints.length} endpoints
              </span>
            </div>

            {loading ? (
              <div className="empty-state">
                Loading your endpoints...
              </div>
            ) : endpoints.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">⌘</div>
                <h3>No endpoints yet</h3>
                <p>
                  Create your first endpoint to start receiving webhooks.
                </p>
              </div>
            ) : (
              <div className="endpoint-grid">
                {endpoints.map((endpoint) => (
                  <article className="endpoint-card" key={endpoint.id}>
                    <div className="endpoint-card-header">
                      <div className="endpoint-icon">⌘</div>

                      <span className="endpoint-active">
                        <span className="status-dot"></span>
                        Active
                      </span>
                    </div>

                    <h3>{endpoint.name}</h3>

                    <p className="endpoint-created">
                      Created{" "}
                      {new Date(endpoint.createdAt).toLocaleDateString()}
                    </p>

                    <div className="webhook-url">
                      <span>{endpoint.webhookUrl}</span>
                    </div>

                    <div className="endpoint-actions">
                      <button
                        className="copy-button"
                        onClick={() =>
                          handleCopy(endpoint.webhookUrl, endpoint.id)
                        }
                      >
                        {copiedId === endpoint.id
                          ? "✓ Copied"
                          : "Copy URL"}
                      </button>

                      <Link
                        className="inspect-button"
                        to={`/endpoints/${endpoint.id}`}
                      >
                        Inspect →
                      </Link>

                      <button
                        className="delete-button"
                        onClick={() => handleDelete(endpoint.id)}
                        aria-label={`Delete ${endpoint.name}`}
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </section>
      </main>
    </div>
  );
}

export default Dashboard;

import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ThemeToggleButton from "../components/ThemeToggleButton";

export default function LandingPage() {
  const { user } = useAuth();

  useEffect(() => {
    document.body.className = "landing-body";
    document.title = "InventoryPilot | Smart Inventory & Demand Forecasting";
    return () => {
      document.body.className = "";
    };
  }, []);

  return (
    <>
      <header className="landing-nav">
        <Link to="/" className="brand landing-brand">
          <span className="brand-mark">IP</span>
          <span className="brand-name">
            Inventory<strong>Pilot</strong>
          </span>
        </Link>

        <nav className="landing-nav-links">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
        </nav>

        <div className="landing-nav-actions" id="landingNavActions">
          <ThemeToggleButton />
          {user ? (
            <Link to="/dashboard" className="btn btn-primary">
              Go to Dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost">
                Log In
              </Link>
              <Link to="/signup" className="btn btn-primary">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-glow" aria-hidden="true"></div>

        <div className="landing-hero-grid">
          <div className="landing-hero-copy">
            <span className="landing-eyebrow">Built for store owners</span>
            <h1 className="landing-title">
              Know what to restock,{" "}
              <span className="landing-title-accent">before you run out.</span>
            </h1>
            <p className="landing-subtitle">
              InventoryPilot tracks your stock, predicts daily demand from your sales history, and
              tells you exactly when to reorder — so you never lose a sale to an empty shelf again.
            </p>

            <div className="landing-hero-actions" id="landingHeroActions">
              {user ? (
                <Link to="/dashboard" className="btn btn-primary btn-lg">
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/signup" className="btn btn-primary btn-lg">
                    Create Free Account
                  </Link>
                  <Link to="/login" className="btn btn-ghost btn-lg">
                    Log In
                  </Link>
                </>
              )}
            </div>

            {user && (
              <p className="landing-welcome-back" id="landingWelcomeBack">
                Welcome back, {user.name} — pick up right where you left off.
              </p>
            )}

            <p className="landing-trust-line">
              No credit card required &middot; Set up your first product in under a minute
            </p>
          </div>

          <div className="landing-hero-preview" aria-hidden="true">
            <div className="preview-card">
              <div className="preview-card-header">
                <span className="preview-dot"></span>
                <span className="preview-dot"></span>
                <span className="preview-dot"></span>
              </div>

              <div className="preview-stats-row">
                <div className="preview-stat">
                  <span className="preview-stat-label">Total Products</span>
                  <span className="preview-stat-value">128</span>
                </div>
                <div className="preview-stat preview-stat-success">
                  <span className="preview-stat-label">Healthy</span>
                  <span className="preview-stat-value">104</span>
                </div>
                <div className="preview-stat preview-stat-danger">
                  <span className="preview-stat-label">Reorder</span>
                  <span className="preview-stat-value">24</span>
                </div>
              </div>

              <div className="preview-panel">
                <span className="preview-panel-title">Top Selling Products</span>
                <div className="preview-bar-row">
                  <span className="preview-bar-label">Wireless Mouse</span>
                  <div className="preview-bar-track">
                    <div className="preview-bar-fill" style={{ width: "92%" }}></div>
                  </div>
                </div>
                <div className="preview-bar-row">
                  <span className="preview-bar-label">USB-C Cable</span>
                  <div className="preview-bar-track">
                    <div className="preview-bar-fill" style={{ width: "71%" }}></div>
                  </div>
                </div>
                <div className="preview-bar-row">
                  <span className="preview-bar-label">Desk Lamp</span>
                  <div className="preview-bar-track">
                    <div className="preview-bar-fill" style={{ width: "54%" }}></div>
                  </div>
                </div>
              </div>

              <div className="preview-alert">
                <span className="preview-alert-icon">&#9888;</span>
                <span>3 products need reordering</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-header">
          <span className="landing-section-eyebrow">Features</span>
          <h2>Everything a small store needs to stay stocked</h2>
          <p>No spreadsheets, no guesswork — just a live picture of your inventory.</p>
        </div>

        <div className="feature-grid">
          <div className="feature-card">
            <span className="feature-icon">&#9635;</span>
            <h3>Live Inventory Dashboard</h3>
            <p>
              See total products, healthy vs. low stock, and total inventory value at a glance —
              updated the moment anything changes.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">&#128200;</span>
            <h3>Demand Forecasting</h3>
            <p>
              A moving average of your recent sales predicts daily demand per product, so restocking
              decisions are based on data, not guesswork.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">&#9888;</span>
            <h3>Automatic Reorder Alerts</h3>
            <p>
              Reorder point = demand × lead time + safety stock. The moment stock drops below it,
              that product shows up on your alerts page.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">&#128176;</span>
            <h3>Sales &amp; Profit Tracking</h3>
            <p>
              Record every sale in seconds, then see total units sold, revenue, and profit — plus
              which products are your top sellers.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">&#9636;</span>
            <h3>Custom Categories</h3>
            <p>
              Define your own product categories and filter your entire catalog by category with one
              click.
            </p>
          </div>

          <div className="feature-card">
            <span className="feature-icon">&#128241;</span>
            <h3>Private, Per-Account Data</h3>
            <p>
              Every account&apos;s products, sales, and categories are kept completely separate —
              your data is yours alone.
            </p>
          </div>
        </div>
      </section>

      <section className="landing-how" id="how-it-works">
        <div className="landing-section-header">
          <span className="landing-section-eyebrow">Getting started</span>
          <h2>Up and running in three steps</h2>
        </div>

        <div className="how-steps">
          <div className="how-step">
            <span className="how-step-number">1</span>
            <h3>Create your account</h3>
            <p>Sign up in seconds — no credit card, no setup fees.</p>
          </div>
          <div className="how-step">
            <span className="how-step-number">2</span>
            <h3>Add your products</h3>
            <p>
              Enter cost, price, stock, lead time, and safety stock for each product — or organize
              them by category.
            </p>
          </div>
          <div className="how-step">
            <span className="how-step-number">3</span>
            <h3>Let InventoryPilot watch your stock</h3>
            <p>
              Record sales as they happen, and get automatic reorder alerts before you ever run out.
            </p>
          </div>
        </div>
      </section>

      <section className="landing-cta-wrap">
        <div className="landing-cta">
          <h2>Ready to stop guessing what to restock?</h2>
          <p>It&apos;s free to get started — set up your first product in under a minute.</p>
          <Link
            to={user ? "/dashboard" : "/signup"}
            className="btn btn-primary btn-lg"
            id="landingFinalCta"
          >
            {user ? "Go to Dashboard" : "Create Free Account"}
          </Link>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="brand landing-brand">
          <span className="brand-mark">IP</span>
          <span className="brand-name">
            Inventory<strong>Pilot</strong>
          </span>
        </div>
      </footer>
    </>
  );
}

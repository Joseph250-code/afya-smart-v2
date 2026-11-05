
import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";

export default function AccessDenied() {
  return (
    <main className="access-page">
      <section className="access-card">
        <div className="access-icon access-icon-danger">
          <ShieldAlert size={34} />
        </div>

        <span className="access-eyebrow">ACCESS RESTRICTED</span>

        <h1>You do not have permission</h1>

        <p>
          Your account is not authorised to access this area of Afya Smart.
          Contact your hospital administrator if you believe this is an error.
        </p>

        <Link
          to="/dashboard"
          className="button button-primary access-button"
        >
          Go to my dashboard
        </Link>
      </section>
    </main>
  );
}

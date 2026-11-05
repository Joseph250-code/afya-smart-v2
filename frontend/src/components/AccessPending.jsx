
import { Link } from "react-router-dom";
import { Clock3, ShieldCheck } from "lucide-react";

export default function AccessPending({ status = "pending" }) {
  const rejected = status === "rejected";
  const blocked = status === "blocked";

  const title = rejected
    ? "Application not approved"
    : blocked
      ? "Account access unavailable"
      : "Your application is under review";

  const description = rejected
    ? "Your hospital administrator has not approved your professional registration. Contact the hospital for further information."
    : blocked
      ? "Your account is currently inactive or restricted. Contact your hospital administrator for assistance."
      : "Your professional account is awaiting verification and approval by the relevant hospital administrator.";

  return (
    <main className="access-page">
      <section className="access-card">
        <div className="access-icon">
          {blocked ? <ShieldCheck size={34} /> : <Clock3 size={34} />}
        </div>

        <span className="access-eyebrow">AFYA SMART ACCOUNT ACCESS</span>

        <h1>{title}</h1>

        <p>{description}</p>

        {!rejected && !blocked && (
          <div className="access-status">
            <span className="access-status-dot" />
            Pending administrator approval
          </div>
        )}

        <Link to="/login" className="button button-primary access-button">
          Return to sign in
        </Link>
      </section>
    </main>
  );
}

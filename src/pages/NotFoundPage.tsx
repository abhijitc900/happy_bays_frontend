import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-5xl font-bold">404</h1>

      <p className="text-slate-600">
        Page not found
      </p>

      <Link
        to="/calendar"
        className="rounded bg-blue-600 px-4 py-2 text-white"
      >
        Back to Dashboard
      </Link>
    </div>
  );
}
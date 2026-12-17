import { Navigate, Outlet } from "react-router-dom";
import { useRole } from "../hooks/useRole";

export default function NonContractorRoute() {
  const { isContractor } = useRole();

  if (isContractor) {
    return <Navigate to="/calendar" replace />;
  }

  return <Outlet />;
}

import { LogOutIcon, UserCircle, LockKeyhole } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { formatDate } from "../utils/date";
import { useAuth } from "../hooks/useAuth";
import { Menu } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useRole } from "../hooks/useRole";
import { useCalendarContext } from "../context/CalendarContext";
import RoleServiceSelector from "./roleServiceSelector/RoleServiceSelector";

const pageTitles = [
  { match: "/invoice/", title: "Invoice" },
  { match: "/appointment-details", title: "Day View" },
  { match: "/calendar", title: "Calendar" },
  { match: "/requests", title: "Requests" },
  { match: "/invoices", title: "Invoices and Quotes" },
  { match: "/customers", title: "Customers" },
  { match: "/settings", title: "Settings" },
  { match: "/new-appointment", title: "New Appointment" },
  { match: "/edit-appointment", title: "Edit Appointment" },
  { match: "/appointment-overview", title: "Appointments Details" },
  { match: "/messaging", title: "Messaging" },
  { match: "/review-booking-request", title: "New Appointment" },
  { match: "/quotes", title: "Invoices and Quotes" },
  { match: "/customers", title: "Customers" },
   { match: "/customer-details", title: "Customers" },
   { match: "/daily-brief", title: "Daily Brief" },


];

const Header = () => {
  const { isContractor } = useRole();
  const { setSelectedServiceId } = useCalendarContext();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [activeRole, setActiveRole] = useState("Admin");
  const [openMenu, setOpenMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const roles = ["Admin", "Employee", "Contractor"];

  const pageTitle =
    pageTitles.find(({ match }) => location.pathname.startsWith(match))
      ?.title ?? "Calendar";
  return (
    <div className="role-bar">
      <div className="d-flex gap-2">
        <button
          className="nav-bar d-lg-none"
          onClick={() => {
            document.body.classList.add("collapsed-mobile");
          }}
        >
          <Menu />
        </button>
        <h2 className="align-self-center">{pageTitle}</h2>
      </div>

      <div className="role-right">
        {/* <div className="role-tabs">
          {roles.map((role) => (
            <button
              key={role}
              className={activeRole === role ? "active" : ""}
              onClick={() => setActiveRole(role)}
            >
              {role}
            </button>
          ))}
        </div> */}

        {/* Commented for now */}
        {/* {isContractor && (
          <select
            className="serviceSelect"
            onChange={(e) => setSelectedServiceId(Number(e?.target?.value))}
          >
            <option key={1} value={1}>
              Car Detailing
            </option>
            <option key={2} value={2}>
              PPF
            </option>
            <option key={3} value={3}>
              Tinting
            </option>
          </select>
        )} */}
        {/* <RoleServiceSelector
          defaultRole="Contractor"
          defaultService="PPF"
          onRoleChange={(role) => {
            console.log("Role:", role);
          }}
          onServiceChange={(service) => {
            console.log("Service:", service);
          }}
        /> */}

        <time>{formatDate(new Date(), "MMM DD YYYY")}</time>

        <div className="avatar-wrapper" ref={menuRef}>
          <div
            className="user-dot"
            onClick={() => setOpenMenu((prev) => !prev)}
          >
            {user?.initials}
          </div>

          {openMenu && (
            <div className="profile-dropdown">
              <div className="dropdown-user">
                <div className="dropdown-avatar">{user?.initials}</div>

                <div>
                  <div className="username">{user?.fullName}</div>
                  <div className="email">{user?.email}</div>
                </div>
              </div>

              <div className="dropdown-divider" />

              <div
                className="dropdown-item"
                onClick={() => {
                  setOpenMenu(false);
                  navigate("/update-profile");
                }}
              >
                <UserCircle /> Profile
              </div>

              <div
                className="dropdown-item"
                onClick={() => {
                  setOpenMenu(false);
                  navigate("/change-password");
                }}
              >
                <LockKeyhole /> Change Password
              </div>

              <div className="dropdown-divider" />

              <div className="dropdown-item danger" onClick={logout}>
                <LogOutIcon /> Logout
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Header;

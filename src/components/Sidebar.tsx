import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useScreen } from "../hooks/useScreen";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Inbox,
  MessageCircle,
  FileText,
  Users,
  Settings,
  ListChecks,
  X,
} from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { useRole } from "../hooks/useRole";
import { apiCallWithToken } from "../axios/apiCall";

const NAV_ITEMS = [
  {
    to: "/calendar",
    label: "Calendar",
    icon: <CalendarDays />,
    badge: null,
    contractorOnly: true,
  },
  {
    to: "/requests",
    label: "Requests",
    icon: <Inbox />,
    badge: 5,
    contractorOnly: false,
  },
  {
    to: "/messaging",
    label: "Messaging",
    icon: <MessageCircle />,
    badge: null,
    contractorOnly: false,
  },
  {
    to: "/invoices",
    label: "Invoices",
    icon: <FileText />,
    badge: null,
    contractorOnly: false,
  },
  {
    to: "/customers",
    label: "Customers",
    icon: <Users />,
    badge: null,
    contractorOnly: false,
  },
   {
    to: "/daily-brief",
    label: "Daily Brief",
    icon: <ListChecks />,
    badge: null,
    contractorOnly: false,
  },
  {
    to: "/settings",
    label: "Settings",
    icon: <Settings />,
    badge: null,
    contractorOnly: false,
  },
];

const Sidebar = () => {
  const { user } = useAuth();
  const location = useLocation();
const isInvoicesActive =
  location.pathname === "/invoices" ||
  location.pathname.startsWith("/quotes/");
const isCustomersActive =
  location.pathname === "/customers" ||
  location.pathname === "/customer-details";
  const { isMobile } = useScreen();
  const [collapsed, setCollapsed] = useState(false);
  const { isContractor } = useRole();
  const [requestCount, setRequestCount] = useState(5);

  const visibleItems = isContractor
    ? NAV_ITEMS.filter((item) => item.contractorOnly)
    : NAV_ITEMS;

  const handleCollapse = () => {
    if (isMobile) {
      document.body.classList.remove("collapsed-mobile");
    }
  };

  const handleSidebarCollapse = () => {
    if (isMobile) {
      document.body.classList.remove("collapsed-mobile");
    } else {
      setCollapsed(true);
    }
  };

  const fetchRequests = async () => {
    try {
      const res = await apiCallWithToken({
        url: "/appointments-requests-counts",
      });

      setRequestCount(res?.data?.count);
    } catch (error: any) {}
  };

  useEffect(() => {
    if (isContractor) return;

    fetchRequests();

    const interval = setInterval(fetchRequests, 60 * 1000); // 1 minute

    return () => clearInterval(interval);
  }, [isContractor]);

  // Event for request count update
  useEffect(() => {
    const refresh = () => fetchRequests();

    window.addEventListener("requests-updated", refresh);

    return () => window.removeEventListener("requests-updated", refresh);
  }, []);

  useEffect(() => {
    if (isMobile) {
      return;
    }

    document.body.classList.remove("collapsed-desktop");

    if (collapsed) {
      document.body.classList.add("collapsed-desktop");
    }

    return () => {
      document.body.classList.remove("collapsed-desktop");
    };
  }, [collapsed, isMobile, isContractor]);

  return (
    <>
      <div className="sidebar-overlay"></div>

      <aside className={`sidebar`}>
        <div className="business-card">
          <div className="business-avatar">HB</div>

          <div className="business-info">
            <strong>HAPPY BAYS</strong>
            <span>CAR WASH & DETAIL</span>
          </div>

          <button className="collapse-btn" onClick={handleSidebarCollapse}>
            {!isMobile ? <ChevronLeft /> : <X />}
          </button>
        </div>

        {!isMobile && collapsed && (
          <div className="expand-container">
            <button className="expand-btn" onClick={() => setCollapsed(false)}>
              <ChevronRight />
            </button>
          </div>
        )}

        {/* <nav className="side-nav">
          <NavLink to="/calendar" className="nav-item">
            <span className="nav-icon">
              <CalendarDays />
            </span>
            <span className="nav-label">{"Calendar"}</span>
          </NavLink>

          <NavLink to="/requests" className="nav-item">
            <span className="nav-icon">
              <Inbox />
            </span>
            <span className="nav-label">
              {"Requests"}
              <b className="nav-badge">5</b>
            </span>
          </NavLink>

          <NavLink to="/messaging" className="nav-item">
            <span className="nav-icon">
              <MessageCircle />
            </span>
            <span className="nav-label">{"Messaging"}</span>
          </NavLink>

          <NavLink to="/invoices" className="nav-item">
            <span className="nav-icon">
              <FileText />
            </span>
            <span className="nav-label">{"Invoices"}</span>
          </NavLink>

          <NavLink to="/customers" className="nav-item">
            <span className="nav-icon">
              <Users />
            </span>
            <span className="nav-label">{"Customers"}</span>
          </NavLink>

          <NavLink to="/settings" className="nav-item">
            <span className="nav-icon">
              <Settings />
            </span>
            <span className="nav-label">{"Settings"}</span>
          </NavLink>
        </nav> */}

        <nav className="side-nav">
          {visibleItems.map((item) => {
            const badge = (item.to === "/requests" && requestCount > 0) ? requestCount : null;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                 className={({ isActive }) => {
  if (item.to === "/customers") {
    return isCustomersActive ? "nav-item active" : "nav-item";
  }

  if (item.to === "/invoices") {
    return isInvoicesActive ? "nav-item active" : "nav-item";
  }

  return isActive ? "nav-item active" : "nav-item";
}}
                title={collapsed ? item.label : ""}
                onClick={handleCollapse}
              >
                <span className="nav-icon">
                  {item.icon}

                  {collapsed && badge && badge > 0 && (
                    <b className="nav-badge-collapsed">{badge}</b>
                  )}
                </span>

                {!collapsed && (
                  <span className="nav-label">
                    {item.label}
                    {badge && badge > 0 && <b className="nav-badge">{badge}</b>}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="user-card-outer">
          <div className="user-card">
            <div className="user-avatar">{user?.initials}</div>
            <div className="user-info">
              <strong>{user?.fullName}</strong>
              <span>{user?.email}</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;

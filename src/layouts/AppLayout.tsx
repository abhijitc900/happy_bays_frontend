import { Outlet } from "react-router-dom";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { CalendarProvider } from "../context/CalendarContext";

const AppLayout = () => {
  return (
    <CalendarProvider>
      <div className="app-shell">
        <Sidebar />
        <main className="main">
          <Header />
          <Outlet />
        </main>
      </div>
    </CalendarProvider>
  );
};

export default AppLayout;

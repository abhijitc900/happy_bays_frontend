import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
} from "react-router-dom";
import RootLayout from "../layouts/RootLayout";
import AuthLayout from "../layouts/AuthLayout";
import AppLayout from "../layouts/AppLayout";
import PublicRoute from "./PublicRoute";
import ProtectedRoute from "./ProtectedRoute";

import CalendarPage from "../pages/CalenderPage";
import RequestsPage from "../pages/RequestsPage";
import InvoicesPage from "../pages/InvoicesPage";
import CustomersPage from "../pages/CustomersPage";
import DailyBrief from "../pages/DailyBrief";
import CustomerDetails from "../pages/CustomerDetails";
import SettingsPage from "../pages/SettingsPage";
import NotFoundPage from "../pages/NotFoundPage";
import LoginPage from "../pages/auth/LoginPage";
import ForgotPassword from "../pages/auth/ForgotPassword";
import ResetPassword from "../pages/auth/ResetPassword";
import NewAppointment from "../pages/appointment/NewAppointment";
import AppointmentDetails from "../pages/appointment/AppointmentDetails";
import AppointmentOverView from "../pages/appointment/AppointmentOverview";
import InvoicePage from "../pages/invoice/InvoicePage";
import NewQuote from "../pages/invoices-content/NewQuote";
import MessagingLayout from "../pages/messaging/MessagingLayout";
import UpdateProfile from "../pages/profile/UpdateProfile";
import ChangePassword from "../pages/profile/ChangePassword";
import NonContractorRoute from "./NonContractorRoute";
import QuoteView from "../pages/invoices-content/QuoteView";
import ReviewBookingRequest from "../pages/ReviewBookingRequest";

const router = createBrowserRouter(
  [
    {
      element: <RootLayout />,
      children: [
        {
          index: true,
          element: <Navigate to="/login" replace />,
        },
        {
          path: "/reset-password",
          element: <ResetPassword />,
        },
        {
          element: <PublicRoute />,
          children: [
            {
              element: <AuthLayout />,
              children: [
                {
                  path: "/login",
                  element: <LoginPage />,
                },
                {
                  path: "/forgot-password",
                  element: <ForgotPassword />,
                },
                // {
                //   path: "/reset-password",
                //   element: <ResetPassword />,
                // },
              ],
            },
          ],
        },

        {
          element: <ProtectedRoute />,
          children: [
            {
              element: <AppLayout />,
              children: [
                {
                  index: true,
                  element: <CalendarPage />,
                },
                {
                  path: "/calendar",
                  element: <CalendarPage />,
                },
                {
                  path: "/appointment-details",
                  element: <AppointmentDetails />,
                },
                {
                  path: "/appointment-overview",
                  element: <AppointmentOverView />,
                },
                {
                  path: "/update-profile",
                  element: <UpdateProfile />,
                },
                {
                  path: "/change-password",
                  element: <ChangePassword />,
                },

                // Routes for Admin and Employee role only
                {
                  element: <NonContractorRoute />,
                  children: [
                    {
                      path: "/requests",
                      element: <RequestsPage />,
                    },
                    {
                      path: "/invoices",
                      element: <InvoicesPage />,
                    },
                    {
                      path: "/customers",
                      element: <CustomersPage />,
                    },
                    {
                      path: "/daily-brief",
                      element: <DailyBrief />,
                    },
                    {
                      path: "/settings",
                      element: <SettingsPage />,
                    },
                    {
                      path: "/new-appointment",
                      element: <NewAppointment />,
                    },
                    {
                      path: "/edit-appointment",
                      element: <NewAppointment />,
                    },
                    {
                      path: "/invoice/:invoiceId",
                      element: <InvoicePage />,
                    },
                    {
                      path: "/customer-details",
                      element: <CustomerDetails />,
                    },
                    {
                      path: "/messaging",
                      element: <MessagingLayout />,
                    },
                    {
                      path: "/quotes/new",
                      element: <NewQuote />,
                    },
                    {
                      path: "/quotes/:id/edit",
                      element: <NewQuote />,
                    },
                    {
                      path: "/quotes/:id",
                      element: <QuoteView />,
                    },
                    {
                      path: "/review-booking-request",
                      element: <ReviewBookingRequest />,
                    },
                  ],
                },
              ],
            },
          ],
        },

        {
          path: "*",
          element: <NotFoundPage />,
        },
      ],
    },
  ],
  { basename: "/admin" },
);

const AppRouter = () => <RouterProvider router={router} />;

export default AppRouter;

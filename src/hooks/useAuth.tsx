import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { apiCallWithoutToken, apiCallWithToken, type ApiProps } from "../axios/apiCall";

type UserRoleType = {
  id: number;
  short_code: string;
  title: "Admin" | "Employee" | "Contractor";
};

type LoginResponse = {
  success: true;
  message: string;
  data: {
    token: string;
    user: {
      emp_id: string;
      emp_fname: string;
      emp_lname: string;
      emp_emailid: string;
      emp_phoneno: string;
      services: any[];
      user_role: UserRoleType;
      user_type: "A" | "E" | "C";
    };
  };
};

export interface User {
  id: string;
  fullName: string;
  fName: string;
  lName: string;
  email: string;
  contactNumber: string;
  userType: string;
  roleName: "Admin" | "Employee" | "Contractor";
  roleId: number;
  // photo: string;
  initials: string;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  loading: boolean;
  updateUserDetails: (user: any, token?: string) => void;
  login: (email: string, password: string,turnstileToken: string) => Promise<void>;

 logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);

  const [loading, setLoading] = useState(true);

  const navigate = useNavigate();

  useEffect(() => {
    const stored = localStorage.getItem("auth_user");

    if (stored) {
      setUser(JSON.parse(stored));
    }

    setLoading(false);
  }, []);

  const updateUserDetails = (user: any, token?: string) => {
    const userFullName = `${user.emp_fname} ${user.emp_lname}`;
    const userDetails: User = {
      id: user.emp_id,
      fullName: userFullName,
      fName: user.emp_fname,
      lName: user.emp_lname,
      email: user.emp_emailid,
      contactNumber: user.emp_phoneno,
      userType: user.user_type,
      roleName: user.user_role?.title,
      roleId: user.user_role.id,
      // photo: user.photo,
      initials: userFullName
        .split(" ")
        .map((part: string) => part[0])
        .join("")
        .toUpperCase(),
    };

    localStorage.setItem("auth_user", JSON.stringify(userDetails));

    if (token) localStorage.setItem("auth_token", token);

    setUser(userDetails);
  };

  const login = async (email: string, password: string ,turnstileToken: string,) => {
    if (!email.trim() || !password.trim()) return;

    const config: ApiProps = {
      url: "/login",
      method: "POST",
      data: { login: email, password ,"cf-turnstile-response": turnstileToken},
    };
    const response: LoginResponse = await apiCallWithoutToken(config);
    // console.log("Data", response);

    if (!response.success) {
      throw new Error("Invalid credentials");
    }

    const { user, token } = response?.data || {};
    // console.log("Response", user);
    updateUserDetails(user, token);

    navigate("/calendar", {
      replace: true,
    });
  };
const logout = async () => {
  try {
    await apiCallWithToken({ url: "/logout", method: "POST" });
  } catch (error) {
    console.error("Logout API failed", error);
  } finally {
    localStorage.removeItem("auth_user");
    localStorage.removeItem("auth_token");
    setUser(null);
    navigate("/login", { replace: true });
  }
};

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        updateUserDetails,
        loading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}

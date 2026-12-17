import { useAuth } from "./useAuth";

export const useRole = () => {
  const { user } = useAuth();

  return {
    roleId: user?.roleId,
    roleName: user?.roleName,
    isAdmin: user?.roleId === 1,
    isEmployee: user?.roleId === 2,
    isContractor: user?.roleId === 3,
  };
};

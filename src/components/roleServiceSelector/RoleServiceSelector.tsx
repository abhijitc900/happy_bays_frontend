import { useState } from "react";
import styles from "./roleServiceSelector.module.css";

type Role = "Admin" | "Employee" | "Contractor";
type Service = "Detailing" | "PPF" | "Tinting";

interface RoleServiceSelectorProps {
  defaultRole?: Role;
  defaultService?: Service;
  showService?: boolean;
  showEmployeeMode?: boolean;
  onRoleChange?: (role: Role) => void;
  onServiceChange?: (service: Service) => void;
}

const services: Service[] = [
  "Detailing",
  "PPF",
  "Tinting",
];

const RoleServiceSelector = ({
  defaultRole = "Admin",
  defaultService = "PPF",
  showService = true,
  showEmployeeMode = true,
  onRoleChange,
  onServiceChange,
}: RoleServiceSelectorProps) => {
  const [selectedRole, setSelectedRole] =
    useState<Role>(defaultRole);

  const [selectedService, setSelectedService] =
    useState<Service>(defaultService);

  const handleRoleChange = (role: Role) => {
    setSelectedRole(role);
    onRoleChange?.(role);
  };

  const handleServiceChange = (
    event: React.ChangeEvent<HTMLSelectElement>
  ) => {
    const service = event.target.value as Service;

    setSelectedService(service);
    onServiceChange?.(service);
  };

  return (
    <div className={styles.wrapper}>

      {/* Role Selector */}
      <div className={styles.roleSelector}>
        {(["Admin", "Employee", "Contractor"] as Role[]).map(
          (role) => (
            <button
              key={role}
              type="button"
              className={`${styles.roleButton} ${
                selectedRole === role
                  ? styles.activeRole
                  : ""
              }`}
              onClick={() =>
                handleRoleChange(role)
              }
            >
              {role}
            </button>
          )
        )}
      </div>

      {/* Service Dropdown */}
      {showService && (
        <div className={styles.serviceWrapper}>
          <select
            value={selectedService}
            onChange={handleServiceChange}
            className={styles.serviceSelect}
          >
            {services.map((service) => (
              <option
                key={service}
                value={service}
              >
                {service}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Employee Mode */}
      {showEmployeeMode &&
        (selectedRole === "Contractor"|| selectedRole === "Employee" )&& (
          <span className={styles.employeeMode}>
            ⚠ Employee mode
          </span>
        )}

    </div>
  );
};

export default RoleServiceSelector;
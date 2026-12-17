import { useEffect, useState } from "react";
import CustomTable, {
  type Pagination,
} from "../../components/table/CustomTable";
import { apiCallWithToken } from "../../axios/apiCall";
import styles from "./settings.module.css";
import { Edit2, Trash2, Search } from "lucide-react";
import EmployeeForm from "./EmployeeForm";
import ConfirmModal from "../../components/modal/ConfirmationModal";
import useDebounce from "../../hooks/useDebounce";
import PageLoader from "../../components/loader/PageLoader";
import { toast } from "sonner";
import { useRole } from "../../hooks/useRole";

type ModalInfoProps = {
  type: string;
  empId: number;
  isOpen: boolean;
  message?: string;
  modalTitle?: string;
  modalMessage?: string;
} | null;

export default function Employees() {
  const { isAdmin } = useRole();
  const [employees, setEmployees] = useState<any[]>([]);
  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,

    lastPage: 100,

    perPage: 15,

    total: 0,

    from: 1,

    to: 15,

    links: [],
  });
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState<any>({});
  const [formMode, setFormMode] = useState<"add" | "edit">("add");
  const [search, setSearch] = useState("");
  const [modalInfo, setModalInfo] = useState<ModalInfoProps>(null);
  const [toggleData, setToggleData] = useState({});
  const debouncedSearch = useDebounce(search, 500);

  const fetchEmployees = async (page = 1, signal?: AbortSignal) => {
    setLoading(true);

    try {
      const res = await apiCallWithToken({
        url: `/admin-users?per_page=15&page=${page}&search=${debouncedSearch}`,
        signal,
      });

      if (!res.success) {
        window.alert("Failed to fetch employees");

        return;
      }

      setEmployees(res.data?.data || []);

      const { data, ...rest } = res.data || {};
      // console.log("Ressssss", rest);
      const modRest = {
        // critical dont change
        currentPage: rest.current_page,
        lastPage: rest.last_page,
        perPage: rest.per_page,
        total: rest.total,
        from: rest.from,
        to: rest.to,
        links: rest.links?.filter(
          (link: any) =>
            typeof link.page === "number" && link.label.match(/^\d+$/),
        ),
      };
      setPagination(modRest);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching employees", error);
      }
    } finally {
      setTimeout(() => setLoading(false), 600);
    }
  };

  const handleEditClick = (employee: any) => {
    // console.log("Edit", employee);
    const editValues = {
      emp_status: employee.emp_status,
      emp_id: employee.emp_id,
      fullName: `${employee.emp_fname} ${employee.emp_lname}`,
      userName: employee?.emp_username ?? "",
      phone: employee.emp_phoneno,
      email: employee.emp_emailid,
      role: employee.user_role.short_code,
      assignedService: String(employee.services?.[0]?.service_id ?? ""),
    };
    setFormMode("edit");
    setFormData(editValues);
  };

  const handleDeleteClick = (row: any) => {
    // console.log(row);
    setModalInfo({
      type: "delete",
      empId: row.emp_id,
      isOpen: true,
    });
  };

  const handleToggleStatus = (row: any) => {
    setToggleData(row);
    setModalInfo({
      type: "status",
      empId: row.emp_id,
      isOpen: true,
      modalTitle: "Change User Status",
      modalMessage: "Are you sure you want to change status of this user?",
    });
  };

  const columns = [
    {
      key: "employee",
      label: "Employee",
      width: "150px",
      sortable: true,
      sortValue: (row: any) => {
        const value =
          `${row.emp_fname?.[0] ?? ""}${row.emp_lname?.[0] ?? ""}`.toUpperCase();
        return value;
      },
      render: (row: any) => {
        const initials =
          `${row.emp_fname?.[0] ?? ""}${row.emp_lname?.[0] ?? ""}`.toUpperCase();

        return (
          <div className={styles.employeeCell}>
            {row.emp_image ? (
              <img
                src={row.emp_image}
                alt={`${row.emp_fname} ${row.emp_lname}`}
                className={styles.employeeAvatar}
              />
            ) : (
              <div className={styles.employeeAvatar}>{initials}</div>
            )}

            <strong className={styles.employeeName}>
              {row.emp_fname} {row.emp_lname}
            </strong>
          </div>
        );
      },
    },

    {
      key: "emp_phoneno",
      label: "Phone",
      width: "110px",
      sortable: true,
    },

    {
      key: "emp_emailid",
      label: "Email / Username",
      width: "140px",
      sortable: true,
      render: (row: any) => (
        <div className={styles.usernameColumn}>
          <span className={styles.emailText} title={row.emp_emailid}>
            {row.emp_emailid}
          </span>
          <span className={styles.emailText} title={row.emp_username}>
            {row.emp_username}
          </span>
        </div>
      ),
    },

    {
      key: "user_role",
      label: "Role / Service",
      width: "120px",
      sortable: true,
      sortValue: (row: any) => row.user_role?.title,
      render: (row: any) => {
        const role = row.user_role?.title || "Employee";

        const isAdmin = role.toLowerCase() === "admin";

        return (
          <span
            className={`${styles.roleBadge} ${
              isAdmin ? styles.adminBadge : styles.employeeBadge
            }`}
          >
            {role}
          </span>
        );
      },
    },

    {
      key: "active",
      label: "Active",
      width: "100px",
      className: "inActivetd",
      sortable: true,
      sortValue: (row: any) => row.emp_status,
      render: (row: any) => {
        const isActive = row.emp_status == 1;

        return (
          <span
            className={`${styles.statusBadge} ${styles.statusBadgeSe} ${
              isActive ? styles.activeBadge : styles.inactiveBadge
            }`}
            onClick={() => handleToggleStatus(row)}
          >
            {isActive ? "Active" : "Inactive"}
          </span>
        );
      },
    },

    {
      key: "actions",
      label: "Options",
      width: "80px",
      render: (row: any) => {
        return (
          <div className={styles.actionIcons}>
            <Edit2 size={15} onClick={() => handleEditClick(row)} />
            {isAdmin && (
              <Trash2 size={15} onClick={() => handleDeleteClick(row)} />
            )}
          </div>
        );
      },
    },
  ];

  const handleSave = async (values: any) => {
    // console.log("Values ^^^^", values, formData);

    try {
      const config = {
        url:
          formMode == "edit"
            ? `/admin-users/${formData.emp_id}`
            : "/admin-users",
        method: formMode == "edit" ? "PUT" : "POST",
        data: {
          full_name: values.fullName,
          emp_username: values?.userName,
          ...(!!values.password ? { emp_password: values.password } : {}),
          emp_phoneno: values.phone,
          emp_emailid: values.email,
          user_type: values.role,
          emp_status: values.emp_status,
          ...(values.role == "C"
            ? { service_ids: values.assignedService }
            : {}),
        },
      };
      // console.log("Config ^^^^", config);
      const res = await apiCallWithToken(config as any);

      if (!res.success) {
        window.alert("Error...");
        return;
      }
      setFormData({});
      setFormMode("add");
      setFormData(null);
      toast.success(res.message);
      fetchEmployees(pagination.currentPage);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      throw error;
    } finally {
    }
  };

  const handleCancel = () => {
    setFormData({});
    setFormMode("add");
  };

  const handleCancelModal = () => {
    setModalInfo(null);
  };

  const confirmDelete = async () => {
    // console.log("Modal info", modalInfo);
    try {
      const res = await apiCallWithToken({
        url: `/admin-users/${modalInfo?.empId}`,
        method: "DELETE",
      });

      if (!res.success) {
        window.alert("Falied to delete employee");
        return;
      }

      setModalInfo(null);
      toast.success(res.message);
      fetchEmployees(pagination.currentPage);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      console.error("Falied to delete employee", error);
    }
  };

  const toggleStatus = async (row: any) => {
    try {
      const res = await apiCallWithToken({
        url: `/admin-users/${row?.emp_id}`,
        method: "PUT",
        data: {
          emp_status: row.emp_status == 0 ? 1 : 0,
        },
      });

      if (!res.success) {
        return;
      }
      toast.success(res.message);
      setModalInfo(null);
      fetchEmployees(pagination.currentPage);
    } catch (error: any) {
      const apiErrors =
        error?.response?.data?.errors || error?.data?.errors || error?.errors;

      if (apiErrors) {
        const firstError = Object.values(apiErrors)[0];

        toast.error(
          Array.isArray(firstError) ? firstError[0] : String(firstError),
        );
      }
      console.error("Falied to delete employee", error);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchEmployees(1, controller.signal);

    return () => {
      controller.abort();
    };
  }, [debouncedSearch]);

  return (
    <>
      <div className="row gx-2 gx-xl-3">
        {/* <PageLoader loading={loading} /> */}
        <div className="col-xl-9 col-lg-9 col-md-9 col-sm-6 col-12 package-col">
          <main className={styles.employeeContent}>
            <div className={styles.packageGroupHeaderOuter}>
              <div className={styles.employeeHeader}>
                <h3>Employees</h3>
                <label className={styles.employeeSearch}>
                  <span>
                    <Search size={16} />
                  </span>
                  <input
                    type="search"
                    placeholder="Search employees..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className={styles.employeeTableCard}>
              <CustomTable
                columns={columns}
                data={employees}
                loading={loading}
                pagination={pagination}
                totalLabel="employees"
                onPageChange={(page) => fetchEmployees(page)}
              />
            </div>
          </main>
        </div>
        <div className="col-xl-3 col-lg-3 col-md-3 col-sm-6 col-12 add-package-col">
          <aside className={styles.employeeFormCard}>
            <EmployeeForm
              mode={formMode}
              employeeId={formData?.emp_id}
              defaultValues={formData}
              onSave={handleSave}
              onCancel={handleCancel}
            />
          </aside>
        </div>
      </div>

      {modalInfo && modalInfo?.isOpen && (
        <ConfirmModal
          open={modalInfo.isOpen}
          title={modalInfo.modalTitle}
          message={modalInfo.modalMessage}
          onConfirm={() => {
            // console.log("^^^^", modalInfo);
            modalInfo?.type == "delete"
              ? confirmDelete()
              : toggleStatus(toggleData);
          }}
          onCancel={handleCancelModal}
          confirmText={
            modalInfo?.type == "delete" ? "Yes, Delete" : "Yes, Change"
          }
        />
      )}
    </>
  );
}

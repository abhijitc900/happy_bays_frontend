import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import CustomTable, { type Pagination } from "../components/table/CustomTable";
import { apiCallWithToken } from "../axios/apiCall";
import useDebounce from "../hooks/useDebounce";
import styles from "./setting-contents/settings.module.css";
import { useNavigate } from "react-router-dom";

type CustomerItem = {
  id?: number | string;
  customer_id?: string;
  name?: string;
  customer_name?: string;
  full_name?: string;
  phone?: string;
  customer_phone?: string;
  email?: string | null;
  customer_email?: string | null;
  visits?: number | string;
  visits_count?: number | string;
  total_spent?: number | string;
  total_amount?: number | string;
};

const getInitials = (name: string) => {
  return name
    .split(" ")
    .filter(Boolean)
    .map((item) => item[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
};

const getCustomerId = (row: CustomerItem) => {
  return row.customer_id || row.id || "—";
};

const getCustomerName = (row: CustomerItem) => {
  return row.customer_name || row.full_name || row.name || "—";
};

const getCustomerPhone = (row: CustomerItem) => {
  return row.customer_phone || row.phone || "—";
};

const getCustomerEmail = (row: CustomerItem) => {
  return row.customer_email || row.email || "—";
};

const getCustomerVisits = (row: CustomerItem) => {
  return row.visits_count ?? row.visits ?? 0;
};

const getCustomerTotalSpent = (row: CustomerItem) => {
  const amount = row.total_spent ?? row.total_amount ?? 0;
  const numericAmount = Number(amount);

  if (Number.isNaN(numericAmount)) {
    return "$0.00";
  }

  return `$${numericAmount.toFixed(2)}`;
};

export default function Customers() {
  const [customers, setCustomers] = useState<CustomerItem[] | null>(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  const [pagination, setPagination] = useState<Pagination>({
    currentPage: 1,
    lastPage: 1,
    perPage: 15,
    total: 0,
    from: 0,
    to: 0,
    links: [],
  });

  const debouncedSearch = useDebounce(search, 500);

  const fetchCustomers = async (page = 1, signal?: AbortSignal) => {
    setLoading(true);
    setHasFetched(false);

    try {
      const res = await apiCallWithToken({
        url: `/customers?search=${encodeURIComponent(
          debouncedSearch,
        )}&per_page=15&page=${page}`,
        signal,
      });

      if (!res.success) {
        setCustomers([]);
        setHasFetched(true);
        return;
      }

      const responseData = res.data || {};

      setCustomers(responseData.data || []);

      setPagination({
        currentPage: responseData.current_page || 1,
        lastPage: responseData.last_page || 1,
        perPage: responseData.per_page || 15,
        total: responseData.total || 0,
        from: responseData.from || 0,
        to: responseData.to || 0,
        links:
          responseData.links?.filter(
            (link: any) =>
              typeof link.page === "number" && link.label.match(/^\d+$/),
          ) || [],
      });

      setHasFetched(true);
    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error fetching customers", error);
        setCustomers([]);
        setHasFetched(true);
      }
    } finally {
      setTimeout(() => setLoading(false), 600);
    }
  };

  const navigate = useNavigate();

  const handleCustomerRowClick = (row: CustomerItem) => {
    navigate("/customer-details", {
      state: {
        phone: getCustomerPhone(row),
        customer_id: getCustomerId(row),
        customer_name: getCustomerName(row),
        customer: row,
      },
    });
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchCustomers(1, controller.signal);

    return () => {
      controller.abort();
    };
  }, [debouncedSearch]);

  const columns = [
    {
      key: "customer_id",
      label: "Customer ID",
      width: "120px",
      sortable: true,
      sortValue: (row: CustomerItem) => String(getCustomerId(row)),
      render: (row: CustomerItem) => (
        <span className={`${styles.mono} ${styles.bold} ${styles.customerDetailsId}`}>C-{getCustomerId(row)}</span>
      ),
    },
    {
      key: "name",
      label: "Name",
      width: "180px",
      sortable: true,
      sortValue: (row: CustomerItem) => getCustomerName(row),
      render: (row: CustomerItem) => {
        const name = getCustomerName(row);
        const initials = getInitials(name);

        return (
          <div className={styles.employeeCell}>
            <div className={styles.employeeAvatar}>{initials}</div>
            <strong className={styles.employeeName}>{name}</strong>
          </div>
        );
      },
    },
    {
      key: "phone",
      label: "Phone",
      width: "130px",
      sortable: true,
      sortValue: (row: CustomerItem) => getCustomerPhone(row),
      render: (row: CustomerItem) => (
        <span className={styles.mono}>{getCustomerPhone(row)}</span>
      ),
    },
    {
      key: "email",
      label: "Email",
      width: "180px",
      sortable: true,
      sortValue: (row: CustomerItem) => getCustomerEmail(row),
      render: (row: CustomerItem) => (
        <span className="d-flex align-items-center">
          <span
            className={styles.emailText}
            title={String(getCustomerEmail(row))}
          >
            {getCustomerEmail(row)}
          </span>
        </span>
      ),
    },
    {
      key: "visits_count",
      label: "Visits",
      width: "90px",
      sortable: true,
      sortValue: (row: CustomerItem) => Number(getCustomerVisits(row)),
      render: (row: CustomerItem) => (
        <span className={styles.statusBadge}>{getCustomerVisits(row)}</span>
      ),
    },
    {
      key: "total_spent",
      label: "Total Spent",
      width: "120px",
      sortable: true,
      sortValue: (row: CustomerItem) =>
        Number(row.total_spent ?? row.total_amount ?? 0),
      render: (row: CustomerItem) => (
        <strong className={styles.money}>{getCustomerTotalSpent(row)}</strong>
      ),
    },
  ];

  return (
    <div className="page active">
      <div className="row gx-2 gx-xl-3">
        <div className="col-12">
          <main className={styles.employeeContent}>
            <div className={styles.packageGroupHeaderOuter}>
              <div className={styles.employeeHeader}>
                <div>
                  <h3>Customers</h3>
                  <p className="mb-0">{pagination.total} records</p>
                </div>

                <label className={styles.employeeSearch}>
                  <span>
                    <Search size={16} />
                  </span>

                  <input
                    type="search"
                    placeholder="Search name or phone..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
            </div>

            <div className={styles.employeeTableCard}>
              <CustomTable
                columns={columns}
                data={customers}
                loading={loading || !hasFetched}
                pagination={pagination}
                totalLabel="customers"
                onPageChange={(page) => fetchCustomers(page)}
                onRowClick={handleCustomerRowClick}
              />
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}

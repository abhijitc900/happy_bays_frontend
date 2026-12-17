const getFirstErrorMessage = (error: any): string => {
  const errors = error?.response?.data?.errors;

  if (!errors) {
    return error?.response?.data?.message || "Something went wrong";
  }

  for (const value of Object.values(errors)) {
    if (Array.isArray(value) && value.length > 0) {
      return value[0];
    }
  }

  return error?.response?.data?.message || "Something went wrong";
};

const normalizePhone = (phone: string) => {
  let digits = phone.replace(/\D/g, "");

  // Remove leading +1 / 1 if present
  if (digits.length === 11 && digits.startsWith("1")) {
    digits = digits.slice(1);
  }

  return digits;
};

export { getFirstErrorMessage, normalizePhone }

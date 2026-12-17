import { createContext, useContext, useState } from "react";

type CalendarContextType = {
  selectedServiceId: number;
  setSelectedServiceId: React.Dispatch<React.SetStateAction<number>>;
};

const CalendarContext = createContext<CalendarContextType | null>(null);

export const CalendarProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [selectedServiceId, setSelectedServiceId] = useState<number>(1);

  return (
    <CalendarContext.Provider
      value={{ selectedServiceId, setSelectedServiceId }}
    >
      {children}
    </CalendarContext.Provider>
  );
};

export const useCalendarContext = () => {
  const ctx = useContext(CalendarContext);

  if (!ctx) throw new Error("Must use inside CalendarProvider");

  return ctx;
};

import { Toaster } from "sonner";
import AppRouter from "./router/AppRouter";
import "./toast.css";

function App() {
  return (
    <>
      <Toaster
        position="top-center"
        closeButton
        duration={3500}
        visibleToasts={3}
        richColors={false}
        gap={10}
        offset={20}
        toastOptions={{
          classNames: {
            toast: "app-toast",
            title: "app-toast-title",
            description: "app-toast-description",
          },
        }}
      />
      <AppRouter />
    </>
  );
}

export default App;

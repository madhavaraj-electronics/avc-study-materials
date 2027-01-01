import { useEffect } from "react";
import { HashRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./components/authContext";
import { Portal } from "./components/portal";
import { initial, semesters } from "./lib/catalog";

function CatchAllPortal() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { isRecoveryMode } = useAuth();

  const segments = pathname
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (isRecoveryMode && pathname !== "/reset") {
      navigate("/reset", { replace: true });
    }
  }, [isRecoveryMode, pathname, navigate]);

  return (
    <Portal
      path={segments}
      departments={initial}
      terms={semesters}
    />
  );
}

export default function App() {
  return (
    <HashRouter>
      <AuthProvider>
        <Routes>
          <Route path="*" element={<CatchAllPortal />} />
        </Routes>
      </AuthProvider>
    </HashRouter>
  );
}

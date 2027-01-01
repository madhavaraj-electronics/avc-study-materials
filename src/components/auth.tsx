import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { Link } from "./Link";
import { type Department, semesters } from "../lib/catalog";
import { supabase } from "../lib/supabase";
import { Button } from "./ui/button";
import { useAuth } from "./authContext";

export const actions: Record<string, string> = {
  login: "Log in",
  register: "Register",
  forgot: "Send recovery email",
  reset: "Reset password",
};

const STUDENT_MIN_PASSWORD = 6;
const ADMIN_MIN_PASSWORD = 10;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const QUERY_ERRORS: Record<string, string> = {
  config: "Supabase credentials are not configured yet.",
  invalid_input: "Check your details and try again.",
  origin: "This request was rejected. Open the portal directly and try again.",
  rate_limit: "Too many attempts. Wait a minute and try again.",
  auth_failed: "Authentication failed. Check your credentials or try again.",
};

function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Incorrect email or password. Please check your credentials and try again.";
  }
  if (lower.includes("already registered") || lower.includes("already exists")) {
    return "An account with this email address already exists. Please log in instead.";
  }
  if (lower.includes("email not confirmed")) {
    return "Supabase still has email confirmation enabled for this project. Disable Confirm Email in Supabase Dashboard → Authentication → Providers → Email.";
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return "Too many attempts. Please wait a minute and try again.";
  }
  if (lower.includes("network") || lower.includes("fetch")) {
    return "Network error while contacting Supabase. Check your connection and try again.";
  }
  if (lower.includes("database error saving new user")) {
    return "Supabase created the auth user request, but the profile trigger failed. Verify that supabase/migrations/0001_initial_schema.sql and 0002_auth_profile_trigger.sql have been run in the SQL Editor.";
  }
  return message || "Authentication request failed. Please try again.";
}

export default function Auth({
  page,
  departments,
  adminMode = false,
}: {
  page: string;
  departments: Department[];
  available?: boolean;
  adminMode?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    authStatus,
    accessStatus,
    connection,
    isRecoveryMode,
    clearRecoveryMode,
    refreshProfile,
    verifyAdminAccess,
    signOut,
  } = useAuth();

  const resolvedInitialAction = adminMode
    ? "admin-login"
    : page === "verify"
      ? "login"
      : actions[page]
        ? page
        : "login";

  const [action, setAction] = useState(resolvedInitialAction);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "success" | "info">("info");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showOptional, setShowOptional] = useState(false);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [registerNumber, setRegisterNumber] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [semesterNumber, setSemesterNumber] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    setAction(resolvedInitialAction);
    setMessage("");
  }, [resolvedInitialAction]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const err = params.get("error");
    if (err && QUERY_ERRORS[err]) {
      setTone("error");
      setMessage(QUERY_ERRORS[err]);
    }
  }, [location.search]);

  // Surface clear error if someone opened /reset without a valid recovery session
  const recoverySessionInvalid =
    action === "reset" && authStatus !== "loading" && !isRecoveryMode && authStatus !== "authenticated";

  const minPw = adminMode || action === "admin-login" ? ADMIN_MIN_PASSWORD : STUDENT_MIN_PASSWORD;
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const title =
    action === "admin-login"
      ? "Admin Portal Login"
      : actions[action] || "Log in";

  const redirectTarget = () => {
    if (
      ["/login", "/register", "/verify", "/forgot", "/reset"].includes(
        location.pathname,
      )
    ) {
      return "/dashboard";
    }
    return location.pathname + location.search;
  };

  return (
    <div className="panel stack max-w-md mx-auto">
      <div className="stack gap-1">
        <div className="row gap-2">
          {adminMode && <ShieldCheck className="accent" size={24} />}
          <h2>{title}</h2>
        </div>
        {adminMode ? (
          <p className="text-sm">
            Sign in with your authorized administrator email and password. Access is verified against the database before opening the Admin Portal.
          </p>
        ) : action === "register" ? (
          <p className="text-sm">
            Create your student account with your name, email, and a password ({STUDENT_MIN_PASSWORD}+ characters). No email confirmation required.
          </p>
        ) : action === "login" ? (
          <p className="text-sm">
            Log in to read study materials online and manage your student profile.
          </p>
        ) : action === "forgot" ? (
          <p className="text-sm">
            Enter your registered email address to receive a password recovery link.
          </p>
        ) : action === "reset" ? (
          <p className="text-sm">
            Choose a new password for your student account.
          </p>
        ) : null}
      </div>

      {adminMode && (
        <div
          role="note"
          className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200"
        >
          Administrator accounts cannot be created through public registration. Contact your system administrator or assign the <code className="font-mono">admin</code> role in Supabase.
        </div>
      )}

      {!adminMode && connection && connection.status === "schema_missing" && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-950 dark:border-amber-600/70 dark:bg-amber-950/50 dark:text-amber-100 stack gap-1.5"
        >
          <p className="font-semibold text-amber-950 dark:text-amber-100">
            Database migrations pending in Supabase.
          </p>
          <p className="text-amber-900 dark:text-amber-200 leading-relaxed">
            Run <code className="font-mono text-xs">0001_initial_schema.sql</code> and then{" "}
            <code className="font-mono text-xs">0002_auth_profile_trigger.sql</code> in the Supabase SQL Editor before testing registration and profile creation.
          </p>
        </div>
      )}

      {!adminMode && !supabase && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-950 dark:border-amber-600/70 dark:bg-amber-950/50 dark:text-amber-100 stack gap-1"
        >
          <p className="font-semibold">Supabase client is not configured.</p>
          <p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your environment settings.</p>
        </div>
      )}

      {recoverySessionInvalid && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200 stack gap-1.5"
        >
          <p className="font-semibold">Recovery link invalid or expired.</p>
          <p>Request a fresh password reset email to continue.</p>
          <Link
            href="/forgot"
            className="text-xs font-semibold underline w-fit"
            onClick={(e) => {
              e.preventDefault();
              setAction("forgot");
              setMessage("");
            }}
          >
            Request new recovery link →
          </Link>
        </div>
      )}

      <form
        className="stack"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setMessage("");

          if (!supabase) {
            setTone("error");
            setMessage("Supabase is not configured in this environment.");
            return;
          }

          if (adminMode) {
            if (!emailValid) {
              setTone("error");
              setMessage("Please enter a valid administrator email address.");
              return;
            }
            if (!password) {
              setTone("error");
              setMessage("Please enter your password.");
              return;
            }
            setBusy(true);
            try {
              const { data, error } = await supabase.auth.signInWithPassword({
                email: email.trim().toLowerCase(),
                password,
              });

              if (error) {
                setTone("error");
                setMessage(friendlyAuthError(error.message));
                return;
              }

              if (!data.user || !data.session) {
                setTone("error");
                setMessage("Sign-in succeeded without an active session. Please try again.");
                return;
              }

              const loadedProfile = await refreshProfile(data.user);
              if (!loadedProfile) {
                await signOut();
                setTone("error");
                setMessage("Unable to verify your profile record in Supabase. Please contact the system administrator.");
                return;
              }

              if (loadedProfile.suspended) {
                await signOut();
                setTone("error");
                setMessage("This administrator account is suspended and cannot access the Admin Portal.");
                return;
              }

              if (!loadedProfile.approved) {
                await signOut();
                setTone("error");
                setMessage("This account is pending approval and cannot access the Admin Portal.");
                return;
              }

              // Database-level privilege verification via is_admin() RPC
              const dbAllowed = await verifyAdminAccess(data.user);
              if (loadedProfile.role !== "admin" || !dbAllowed) {
                await signOut();
                setTone("error");
                setMessage("Access denied. This account does not have administrator privileges.");
                return;
              }

              navigate("/admin/dashboard", { replace: true });
            } catch (err) {
              setTone("error");
              setMessage(friendlyAuthError((err as Error).message));
            } finally {
              setBusy(false);
            }
            return;
          }

          // Forgot password
          if (action === "forgot") {
            if (!emailValid) {
              setTone("error");
              setMessage("Please enter a valid email address.");
              return;
            }
            setBusy(true);
            try {
              const redirectTo = `${window.location.origin}/#/reset`;
              const { error } = await supabase.auth.resetPasswordForEmail(
                email.trim().toLowerCase(),
                { redirectTo },
              );
              if (error) {
                setTone("error");
                setMessage(friendlyAuthError(error.message));
              } else {
                setTone("success");
                setMessage(
                  "If an account exists for that email, a password recovery link has been sent. Open the link to choose a new password.",
                );
              }
            } catch (err) {
              setTone("error");
              setMessage(friendlyAuthError((err as Error).message));
            } finally {
              setBusy(false);
            }
            return;
          }

          // Reset password
          if (action === "reset") {
            if (recoverySessionInvalid) {
              setTone("error");
              setMessage("Your recovery link is invalid or expired. Request a new recovery email.");
              return;
            }
            if (password.length < STUDENT_MIN_PASSWORD) {
              setTone("error");
              setMessage(`New password must be at least ${STUDENT_MIN_PASSWORD} characters.`);
              return;
            }
            if (confirmPassword && password !== confirmPassword) {
              setTone("error");
              setMessage("Passwords do not match.");
              return;
            }
            setBusy(true);
            try {
              const { error } = await supabase.auth.updateUser({ password });
              if (error) {
                setTone("error");
                setMessage(friendlyAuthError(error.message));
              } else {
                clearRecoveryMode();
                setPassword("");
                setConfirmPassword("");
                setTone("success");
                setMessage("Password updated successfully. Redirecting to your dashboard…");
                await refreshProfile();
                navigate("/dashboard", { replace: true });
              }
            } catch (err) {
              setTone("error");
              setMessage(friendlyAuthError((err as Error).message));
            } finally {
              setBusy(false);
            }
            return;
          }

          // Validate email & password for Login / Register
          if (action === "register" && fullName.trim().length < 2) {
            setTone("error");
            setMessage("Please enter your full name (at least 2 characters).");
            return;
          }
          if (!emailValid) {
            setTone("error");
            setMessage("Please enter a valid email address.");
            return;
          }
          if (password.length < minPw) {
            setTone("error");
            setMessage(`Password must be at least ${minPw} characters.`);
            return;
          }
          if (
            action === "register" &&
            registerNumber.trim() &&
            !/^[A-Za-z0-9\-]{4,32}$/.test(registerNumber.trim())
          ) {
            setTone("error");
            setMessage("Register number must be 4–32 letters, numbers, or hyphens.");
            return;
          }

          setBusy(true);
          try {
            if (action === "register") {
              const normalizedEmail = email.trim().toLowerCase();
              const cleanRegNo = registerNumber.trim().toUpperCase() || null;
              const cleanDeptId = UUID_REGEX.test(departmentId) ? departmentId : null;
              const cleanSemesterNumber =
                semesterNumber && /^[1-8]$/.test(semesterNumber)
                  ? Number(semesterNumber)
                  : null;

              const { data, error } = await supabase.auth.signUp({
                email: normalizedEmail,
                password,
                options: {
                  data: {
                    full_name: fullName.trim(),
                    register_number: cleanRegNo,
                    department_id: cleanDeptId,
                    semester_number: cleanSemesterNumber,
                  },
                },
              });

              if (error) {
                setTone("error");
                setMessage(friendlyAuthError(error.message));
                return;
              }

              // Supabase returns an empty identities array for duplicate existing emails
              if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                setTone("error");
                setMessage("An account with this email address already exists. Please log in instead.");
                return;
              }

              if (!data.user) {
                setTone("error");
                setMessage("Registration did not return a user account. Please try again.");
                return;
              }

              if (!data.session) {
                setTone("error");
                setMessage(
                  "Your account was created, but no session was started because email confirmation appears to be enabled in Supabase. Disable Confirm Email in Supabase Dashboard → Authentication → Providers → Email, then log in.",
                );
                return;
              }

              // Verify profile creation & account access status before routing
              const loadedProfile = await refreshProfile(data.user);
              if (!loadedProfile) {
                // Keep authenticated user on /dashboard so they see the diagnostic & Retry button
                navigate("/dashboard", { replace: true });
                return;
              }

              if (loadedProfile.suspended) {
                setTone("error");
                setMessage("This account is suspended. Please contact an administrator.");
                return;
              }

              if (!loadedProfile.approved) {
                setTone("info");
                setMessage("Your account is pending administrator approval.");
                navigate("/dashboard", { replace: true });
                return;
              }

              setTone("success");
              setMessage("Registration complete! Redirecting to your dashboard…");
              navigate("/dashboard", { replace: true });
              return;
            }

            // Student Login
            const { data, error } = await supabase.auth.signInWithPassword({
              email: email.trim().toLowerCase(),
              password,
            });

            if (error) {
              setTone("error");
              setMessage(friendlyAuthError(error.message));
              return;
            }

            if (!data.user || !data.session) {
              setTone("error");
              setMessage("Sign-in succeeded without an active session. Please try again.");
              return;
            }

            const loadedProfile = await refreshProfile(data.user);
            if (loadedProfile?.suspended) {
              setTone("error");
              setMessage("Your account has been suspended. Please contact an administrator.");
              navigate("/dashboard", { replace: true });
              return;
            }

            if (loadedProfile && !loadedProfile.approved) {
              setTone("info");
              setMessage("Your account is pending administrator approval.");
              navigate("/dashboard", { replace: true });
              return;
            }

            navigate(redirectTarget(), { replace: true });
          } catch (err) {
            setTone("error");
            setMessage(friendlyAuthError((err as Error).message));
          } finally {
            setBusy(false);
          }
        }}
      >
        {action === "register" && (
          <label>
            Full name
            <input
              className="field"
              name="full_name"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
              placeholder="e.g. Priya Sundaram"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>
        )}

        {action !== "reset" && (
          <label>
            Email address
            <input
              required
              className="field"
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}

        {action !== "forgot" && (
          <label>
            {action === "reset" ? "New password" : "Password"}
            <div className="relative flex items-center">
              <input
                type={showPassword ? "text" : "password"}
                className="field pr-11"
                name="password"
                minLength={minPw}
                maxLength={128}
                required
                autoComplete={
                  action === "login" || action === "admin-login"
                    ? "current-password"
                    : "new-password"
                }
                placeholder={`At least ${minPw} characters`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 p-1 text-slate-500 hover:text-blue-600"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <small>
              {adminMode
                ? `Minimum ${ADMIN_MIN_PASSWORD} characters for administrator accounts.`
                : `Minimum ${STUDENT_MIN_PASSWORD} characters.`}
            </small>
          </label>
        )}

        {action === "reset" && (
          <label>
            Confirm new password
            <input
              type={showPassword ? "text" : "password"}
              className="field"
              name="confirm_password"
              minLength={STUDENT_MIN_PASSWORD}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </label>
        )}

        {action === "register" && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
            <button
              type="button"
              onClick={() => setShowOptional((prev) => !prev)}
              className="flex w-full items-center justify-between text-sm font-semibold"
            >
              <span>Academic profile details (optional)</span>
              {showOptional ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </button>
            {showOptional && (
              <div className="stack mt-3">
                <label>
                  Register number <small className="font-normal">(optional)</small>
                  <input
                    name="register_number"
                    className="field"
                    pattern="[A-Za-z0-9\-]{4,32}"
                    placeholder="e.g. 820321104001"
                    value={registerNumber}
                    onChange={(e) => setRegisterNumber(e.target.value.toUpperCase())}
                  />
                </label>
                <label>
                  Department <small className="font-normal">(optional)</small>
                  <select
                    className="field"
                    name="department_id"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    <option value="">Select later…</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Semester <small className="font-normal">(optional)</small>
                  <select
                    name="semester"
                    className="field"
                    value={semesterNumber}
                    onChange={(e) => setSemesterNumber(e.target.value)}
                  >
                    <option value="">Select later…</option>
                    {semesters.map((n) => (
                      <option key={n} value={String(n)}>
                        Semester {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
        )}

        {message && (
          <p
            role={tone === "error" ? "alert" : "status"}
            className={
              "rounded-lg border px-3 py-2 text-sm " +
              (tone === "error"
                ? "border-red-300 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200"
                : tone === "success"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                  : "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-200")
            }
          >
            {message}
          </p>
        )}

        {authStatus === "authenticated" &&
          !adminMode &&
          action === "login" &&
          accessStatus === "suspended" && (
            <p className="text-xs text-red-600">
              Your signed-in account is suspended.
            </p>
          )}

        <Button type="submit" disabled={busy || recoverySessionInvalid}>
          {busy ? "Please wait…" : title}
        </Button>
      </form>

      {!adminMode ? (
        <div className="row flex-wrap justify-between gap-3 accent text-sm">
          {action !== "login" && (
            <Link
              prefetch={false}
              href="/login"
              onClick={(e) => {
                e.preventDefault();
                setAction("login");
                setMessage("");
              }}
            >
              Log in
            </Link>
          )}
          {action !== "register" && (
            <Link
              prefetch={false}
              href="/register"
              onClick={(e) => {
                e.preventDefault();
                setAction("register");
                setMessage("");
              }}
            >
              Create student account
            </Link>
          )}
          {action !== "forgot" && (
            <Link
              prefetch={false}
              href="/forgot"
              onClick={(e) => {
                e.preventDefault();
                setAction("forgot");
                setMessage("");
              }}
            >
              Forgot password?
            </Link>
          )}
        </div>
      ) : (
        <div className="row justify-between text-sm">
          <Link prefetch={false} className="muted" href="/">
            ← Back to Student Portal
          </Link>
          <Link prefetch={false} className="accent" href="/login">
            Student Login
          </Link>
        </div>
      )}
    </div>
  );
}

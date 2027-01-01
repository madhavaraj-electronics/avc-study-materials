import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Building2,
  ChevronRight,
  CodeXml,
  Cog,
  Cpu,
  GraduationCap,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  UserCircle2,
  Zap,
} from "lucide-react";
import { Link } from "./Link";
import { Button } from "./ui/button";
import { type Department, semesters } from "../lib/catalog";
import { fetchLiveDepartments, fetchLiveSemesters } from "./api";
import { useAuth } from "./authContext";
import Workspace from "./workspace";

export function SearchBox({ value = "" }: { value?: string }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState(value);

  return (
    <form
      className="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = query.trim();
        navigate(q ? `/materials?q=${encodeURIComponent(q)}` : "/materials");
      }}
    >
      <Search className="muted" size={21} />
      <input
        aria-label="Search materials"
        name="q"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        maxLength={90}
        placeholder="Search study materials..."
      />
      <Button type="submit">Search</Button>
    </form>
  );
}

export function Portal({
  path,
  departments: initialDepartments,
  terms: initialTerms = semesters,
}: {
  terms?: number[];
  path: string[];
  departments: Department[];
}) {
  const navigate = useNavigate();
  const { authStatus, user, profile, signOut } = useAuth();
  const [dark, setDark] = useState(false);
  const [open, setOpen] = useState(false);
  const [departments, setDepartments] = useState<Department[]>(initialDepartments);
  const [terms, setTerms] = useState<number[]>(initialTerms);

  const signed = authStatus === "authenticated";
  const refreshing = authStatus === "loading";

  function theme(on: boolean) {
    document.documentElement.classList.toggle("dark", on);
    setDark(on);
    try {
      localStorage.theme = on ? "dark" : "light";
    } catch {
      // Ignore storage access errors in restricted iframe contexts.
    }
  }

  useEffect(() => {
    let savedDark = false;
    try {
      savedDark = localStorage.theme === "dark";
    } catch {
      savedDark = false;
    }
    const frame = requestAnimationFrame(() => theme(savedDark));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchLiveDepartments(), fetchLiveSemesters()])
      .then(([liveDeps, liveTerms]) => {
        if (!active) return;
        if (liveDeps && liveDeps.length > 0) {
          setDepartments(
            liveDeps.map((d) => ({
              id: String(d.id),
              code: String(d.code),
              name: String(d.name),
            })),
          );
        }
        if (liveTerms && liveTerms.length > 0) {
          setTerms(liveTerms);
        }
      })
      .catch(() => {
        // Keep initial catalog fallback silently.
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await signOut();
    setOpen(false);
    navigate("/", { replace: true });
  }

  const [page, id, sem] = path;
  const dep = departments.find((d) => d.id === id);
  const links = [
    ["", "Home"],
    ["departments", "Departments"],
    ["bookmarks", "Bookmarks"],
    ["announcements", "Announcements"],
    ...(signed ? [["dashboard", "Dashboard"]] : []),
  ];
  const isAdmin = page === "admin" && id !== "login";
  const displayName =
    profile?.full_name ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email ||
    "Profile";

  return (
    <div className="min-h-screen flex flex-col">
      <header>
        <div className="wrap">
          <Link href="/" className="brand" onClick={() => setOpen(false)}>
            <span className="logo">
              <GraduationCap size={31} />
            </span>
            <span>
              AVC Engineering<small>Study Materials Portal</small>
            </span>
          </Link>

          <nav className={open ? "open" : ""}>
            {links.map(([key, title]) => (
              <Link
                key={key}
                className={(page || "") === key ? "active" : ""}
                href={"/" + key}
                onClick={() => setOpen(false)}
              >
                {title}
              </Link>
            ))}
            {!signed && !refreshing && (
              <Link
                className="mobile-login"
                href="/login"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>
            )}
            {profile?.role === "admin" && (
              <Link
                className="mobile-login accent font-semibold"
                href="/admin/dashboard"
                onClick={() => setOpen(false)}
              >
                Admin Portal
              </Link>
            )}
          </nav>

          <div className="row">
            <Button
              aria-label="Toggle color theme"
              variant="ghost"
              size="icon"
              onClick={() => theme(!dark)}
            >
              {dark ? <Sun size={20} /> : <Moon size={20} />}
            </Button>

            {refreshing ? (
              <span className="text-xs muted px-2">Loading…</span>
            ) : signed ? (
              <div className="row gap-2">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold px-2 py-1 rounded-lg hover:bg-blue-50 dark:hover:bg-slate-800 max-w-[180px]"
                  title={user?.email || "Student Profile"}
                >
                  <UserCircle2 size={18} className="accent shrink-0" />
                  <span className="truncate">{displayName}</span>
                </Link>
                {profile?.role === "admin" && (
                  <Link
                    href="/admin/dashboard"
                    className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold accent px-2 py-1 rounded-lg border border-blue-200 dark:border-blue-800"
                  >
                    <ShieldCheck size={14} />
                    Admin
                  </Link>
                )}
                <Button
                  aria-label="Log out"
                  title="Log out"
                  variant="ghost"
                  size="icon"
                  onClick={handleLogout}
                >
                  <LogOut size={18} />
                </Button>
              </div>
            ) : (
              <>
                <Link className="hidden sm:block text-sm font-semibold px-2" href="/login">
                  Log in
                </Link>
                <Link
                  className="bg-blue-600 text-white hover:text-white! hover:bg-blue-700 text-sm font-semibold px-4 py-2.5 rounded-lg"
                  href="/register"
                >
                  Register
                </Link>
              </>
            )}

            <Button
              className="menu"
              aria-label="Navigation"
              aria-expanded={open}
              size="icon"
              variant="ghost"
              onClick={() => setOpen(!open)}
            >
              <Menu />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {!page && (
          <div className="hero">
            <div className="wrap">
              <article>
                <div className="eyebrow">
                  <BookOpen size={17} /> A.V.C. College of Engineering
                </div>
                <h1>
                  Study Materials <span className="accent">Portal</span>
                </h1>
                <p>
                  {signed && profile?.full_name
                    ? `Welcome back, ${profile.full_name}. Browse notes, question papers, and read materials online for free.`
                    : "Find notes, question papers, and more by subject or semester."}
                </p>
                <SearchBox />
              </article>
              <img
                className="art"
                alt="A.V.C. College of Engineering campus illustration"
                src="/campus.webp"
              />
            </div>
          </div>
        )}

        <section className={isAdmin ? "wrap-wide py-8" : "wrap"}>
          {!page || (page === "departments" && !id) ? (
            <>
              <h2>Browse by department</h2>
              <p className="mt-2">
                Choose your department to explore study materials.
              </p>
              <div className="gridcards">
                {departments.map((d) => {
                  const i = [
                    "ECE",
                    "CSE",
                    "EEE",
                    "MECH",
                    "CIVIL",
                    "AI & DS",
                  ].indexOf(d.code);
                  const Icon =
                    [Cpu, CodeXml, Zap, Cog, Building2, BrainCircuit][i] ||
                    BookOpen;
                  return (
                    <Link
                      className="card"
                      href={"/departments/" + d.id}
                      key={d.id}
                    >
                      <span
                        className="tile"
                        style={{
                          color:
                            [
                              "#2368ea",
                              "#7c3aed",
                              "#d88400",
                              "#0a9684",
                              "#e66630",
                              "#d13b91",
                            ][i] || "var(--blue)",
                        }}
                      >
                        <Icon size={31} strokeWidth={1.8} />
                      </span>
                      <div>
                        <h3>{d.code}</h3>
                        <p>{d.name}</p>
                      </div>
                      <ArrowRight size={19} />
                    </Link>
                  );
                })}
              </div>
              {!departments.length && <p>No active departments.</p>}
            </>
          ) : page === "departments" && dep && !sem ? (
            <>
              <Link className="accent" href="/departments">
                ← Departments
              </Link>
              <h1>{dep.name}</h1>
              <p>Select your semester</p>
              <div className="gridcards">
                {terms.map((s) => (
                  <Link
                    className="card"
                    href={"/departments/" + id + "/" + s}
                    key={s}
                  >
                    <h3>Semester {s}</h3>
                    <ChevronRight />
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <Workspace
              key={path.join("/")}
              departments={departments}
              path={path}
            />
          )}
        </section>
      </main>

      <footer>
        <div className="wrap flex flex-wrap items-center justify-between gap-4 muted">
          <span className="flex gap-2 items-center">
            <MapPin size={16} />
            Mayiladuthurai, Tamil Nadu
          </span>
          <div className="flex flex-wrap items-center gap-5">
            <span>Independent student resource • Unofficial</span>
            <Link
              href="/admin/login"
              className="inline-flex items-center gap-1.5 font-semibold accent hover:underline"
            >
              <ShieldCheck size={15} />
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, verifySupabaseConnection, type SupabaseConnectionState } from "../lib/supabase";
import type { ProfileRow } from "../lib/database.types";

export type AuthStatus = "loading" | "unauthenticated" | "authenticated";
export type ProfileStatus = "idle" | "loading" | "loaded" | "missing" | "error";
export type AccessStatus = "unknown" | "active" | "pending_approval" | "suspended";

export interface AuthContextValue {
  authStatus: AuthStatus;
  profileStatus: ProfileStatus;
  accessStatus: AccessStatus;
  user: User | null;
  session: Session | null;
  profile: ProfileRow | null;
  profileError: string | null;
  connection: SupabaseConnectionState | null;
  isRecoveryMode: boolean;
  clearRecoveryMode: () => void;
  refreshProfile: (targetUser?: User | null) => Promise<ProfileRow | null>;
  setProfileDirect: (next: ProfileRow) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deriveAccessStatus(profile: ProfileRow | null): AccessStatus {
  if (!profile) return "unknown";
  if (profile.suspended) return "suspended";
  if (!profile.approved) return "pending_approval";
  return "active";
}

function hasRecoveryParams(): boolean {
  if (typeof window === "undefined") return false;
  const hash = window.location.hash || "";
  const search = window.location.search || "";
  return (
    hash.includes("type=recovery") ||
    search.includes("type=recovery") ||
    hash.includes("/reset")
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authStatus, setAuthStatus] = useState<AuthStatus>(
    supabase ? "loading" : "unauthenticated",
  );
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>("idle");
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [connection, setConnection] = useState<SupabaseConnectionState | null>(null);
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(hasRecoveryParams);

  const mountedRef = useRef(true);
  const activeFetchIdRef = useRef(0);

  const clearUserState = useCallback(() => {
    setSession(null);
    setUser(null);
    setProfile(null);
    setProfileError(null);
    setProfileStatus("idle");
    setAuthStatus("unauthenticated");
  }, []);

  const refreshProfile = useCallback(
    async (targetUser?: User | null): Promise<ProfileRow | null> => {
      const currentUser = targetUser !== undefined ? targetUser : user;
      if (!supabase || !currentUser) {
        setProfile(null);
        setProfileError(null);
        setProfileStatus("idle");
        return null;
      }

      const fetchId = ++activeFetchIdRef.current;
      setProfileStatus("loading");
      setProfileError(null);

      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (!mountedRef.current || fetchId !== activeFetchIdRef.current) {
          return null;
        }

        if (error) {
          const schemaMissing =
            error.code === "PGRST205" || /schema cache|does not exist/i.test(error.message);
          setProfile(null);
          setProfileStatus("error");
          setProfileError(
            schemaMissing
              ? "The public.profiles table has not been created yet. Run supabase/migrations/0001_initial_schema.sql and 0002_auth_profile_trigger.sql in your Supabase SQL Editor."
              : error.message || "Unable to load your student profile.",
          );
          return null;
        }

        if (!data) {
          setProfile(null);
          setProfileStatus("missing");
          setProfileError(
            "Your authentication account exists, but no matching record was found in public.profiles. Ensure supabase/migrations/0002_auth_profile_trigger.sql has been executed in Supabase, then click Retry.",
          );
          return null;
        }

        setProfile(data);
        setProfileStatus("loaded");
        setProfileError(null);
        return data;
      } catch (err) {
        if (!mountedRef.current || fetchId !== activeFetchIdRef.current) {
          return null;
        }
        setProfile(null);
        setProfileStatus("error");
        setProfileError(
          (err as Error).message || "Network error while loading your student profile.",
        );
        return null;
      }
    },
    [user],
  );

  const setProfileDirect = useCallback((next: ProfileRow) => {
    setProfile(next);
    setProfileStatus("loaded");
    setProfileError(null);
  }, []);

  const signOut = useCallback(async () => {
    try {
      if (supabase) {
        await supabase.auth.signOut();
      }
    } finally {
      if (mountedRef.current) {
        setIsRecoveryMode(false);
        clearUserState();
      }
    }
  }, [clearUserState]);

  const clearRecoveryMode = useCallback(() => {
    setIsRecoveryMode(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    verifySupabaseConnection().then((state) => {
      if (mountedRef.current) setConnection(state);
    });

    if (!supabase) {
      setAuthStatus("unauthenticated");
      return;
    }

    let initialized = false;

    const handleSession = (nextSession: Session | null) => {
      if (!mountedRef.current) return;
      if (nextSession?.user) {
        setSession(nextSession);
        setUser(nextSession.user);
        setAuthStatus("authenticated");
        void refreshProfile(nextSession.user);
      } else {
        clearUserState();
      }
    };

    const { data: subscriptionData } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!mountedRef.current) return;
        if (event === "PASSWORD_RECOVERY") {
          setIsRecoveryMode(true);
        }
        if (event === "SIGNED_OUT") {
          setIsRecoveryMode(false);
          clearUserState();
          return;
        }
        handleSession(nextSession);
      },
    );

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!mountedRef.current || initialized) return;
        initialized = true;
        if (error) {
          clearUserState();
          return;
        }
        handleSession(data.session);
      })
      .catch(() => {
        if (mountedRef.current && !initialized) {
          initialized = true;
          clearUserState();
        }
      });

    return () => {
      mountedRef.current = false;
      subscriptionData.subscription.unsubscribe();
    };
    // Intentionally run once on mount to keep a single auth listener.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accessStatus = useMemo(() => deriveAccessStatus(profile), [profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      authStatus,
      profileStatus,
      accessStatus,
      user,
      session,
      profile,
      profileError,
      connection,
      isRecoveryMode,
      clearRecoveryMode,
      refreshProfile,
      setProfileDirect,
      signOut,
    }),
    [
      authStatus,
      profileStatus,
      accessStatus,
      user,
      session,
      profile,
      profileError,
      connection,
      isRecoveryMode,
      clearRecoveryMode,
      refreshProfile,
      setProfileDirect,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>.");
  }
  return ctx;
}

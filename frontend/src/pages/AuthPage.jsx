import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";
import api from "../api/client";
import { useAuth } from "../contexts/AuthContext";
import { useCollection } from "../hooks/useApi";
import LocationFields from "../components/LocationFields";
import ModernAuthLoader from "../components/ModernAuthLoader";
import BrandLogo from "../components/BrandLogo";
import { formatCountdown, useCountdown } from "../utils/countdown";
import BangladeshPhoneInput from "../components/BangladeshPhoneInput";
import { isValidBdPhone } from "../../../shared/phoneUtils";

const MIN_LOADING_TIME = 1500;

export default function AuthPage({ mode = "login" }) {
  const { user, logout, login, googleLogin, register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingStep, setLoadingStep] = useState(1);
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotOtpInfo, setForgotOtpInfo] = useState(null);
  const [sendingForgotOtp, setSendingForgotOtp] = useState(false);
  const [resendSeconds, setResendSeconds] = useCountdown(0);
  const [otpValidSeconds, setOtpValidSeconds] = useCountdown(0);
  const [otpPenaltyLocked, setOtpPenaltyLocked] = useState(false);
  const [lockSeconds, setLockSeconds] = useCountdown(0);
  const [location, setLocation] = useState({});
  const [shopCategories, setShopCategories] = useState([]);
  const googleButtonRef = useRef(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const redirectParam = params.get("redirect");
  const redirectTarget =
    redirectParam && redirectParam.startsWith("/") && !redirectParam.startsWith("//") && !redirectParam.startsWith("/\\")
      ? redirectParam
      : "/dashboard";
  const { register, handleSubmit, control, setError, clearErrors, formState: { errors } } = useForm({
    defaultValues: { role: params.get("role") === "owner" ? "owner" : "customer" },
  });
  const selectedRole = useWatch({ control, name: "role" });
  const categoryQuery = useCollection("/categories", { limit: 100 });
  const resetMode = mode === "forgot" || mode === "reset";
  const registerMode = mode === "register";

  useEffect(() => {
    if (user || mode !== "login" || !googleClientId || !googleButtonRef.current) return undefined;
    let disposed = false;
    const renderGoogleButton = () => {
      if (disposed || !window.google?.accounts?.id || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async ({ credential }) => {
          setBusy(true);
          setLoadingStep(1);
          const stepTimer = setTimeout(() => setLoadingStep(2), 1000);
          const minWait = new Promise((resolve) => setTimeout(resolve, 2000));
          try {
            const [result] = await Promise.all([
              googleLogin({ credential }).catch((err) => ({ error: err })),
              minWait,
            ]);
            if (result?.error) throw result.error;
            toast.success("Welcome to LocalSphere!");
            navigate(redirectTarget, { replace: true });
          } catch (error) {
            toast.error(error.message);
          } finally {
            clearTimeout(stepTimer);
            setBusy(false);
            setLoadingStep(1);
          }
        },
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline", size: "large", shape: "pill", width: Math.min(360, Math.max(260, window.innerWidth - 48)),
      });
    };
    let script = document.querySelector('script[data-google-identity="true"]');
    if (window.google?.accounts?.id) {
      renderGoogleButton();
    } else {
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentity = "true";
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderGoogleButton);
      script.addEventListener("error", () => toast.error("Google sign-in could not be loaded"));
    }
    return () => {
      disposed = true;
      script?.removeEventListener("load", renderGoogleButton);
    };
  }, [user, googleClientId, googleLogin, mode, navigate, redirectTarget]);

  // If user is already authenticated, do not permit re-signing in until they sign out
  if (user) {
    return (
      <div className="mx-auto max-w-lg px-5 py-24 text-center">
        <div className="rounded-3xl border border-forest/10 bg-white p-8 shadow-xl dark:bg-slate-900">
          <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-lime text-forest text-2xl font-black">
            {user.name?.slice(0, 1).toUpperCase()}
          </div>
          <h2 className="text-2xl font-black text-forest dark:text-white">
            আপনি ইতিমধ্যে সাইন ইন আছেন!
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            বর্তমানে <strong>{user.name}</strong> ({user.email}) অ্যাকাউন্টটি সক্রিয় রয়েছে। অন্য কোনো অ্যাকাউন্টে সাইন ইন বা রেজিস্ট্রেশন করতে প্রথমে বর্তমান অ্যাকাউন্ট থেকে সাইন আউট করুন।
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={() => navigate("/dashboard")}
              className="btn rounded-full bg-forest text-white hover:bg-forest/90 border-0"
            >
              ড্যাশবোর্ডে যান (Go to Dashboard)
            </button>
            <button
              onClick={async () => {
                try {
                  await logout();
                  toast.success("সফলভাবে সাইন আউট হয়েছেন");
                } catch (e) {
                  toast.error(e.message);
                }
              }}
              className="btn btn-outline rounded-full border-rose-500 text-rose-500 hover:bg-rose-500 hover:text-white"
            >
              সাইন আউট করুন (Sign Out)
            </button>
          </div>
        </div>
      </div>
    );
  }

  async function onSubmit(values) {
    if (user) {
      toast.error("আপনি ইতিমধ্যে সাইন ইন আছেন। অন্য অ্যাকাউন্টে প্রবেশ করতে প্রথমে সাইন আউট করুন।");
      return;
    }
    if (registerMode) {
      if (!location.district || !location.subDistrict || !location.area?.trim()) {
        toast.error("Choose your district, sub-district, and area");
        return;
      }
      if (selectedRole === "owner" && (!shopCategories.length || shopCategories.length > 10)) {
        toast.error("Choose between 1 and 10 business categories");
        return;
      }
    }
    if (mode === "reset" && !params.get("token")) {
      toast.error("Reset link is missing its token");
      return;
    }

    const waitDuration = mode === "login" ? 2000 : 1500;
    setFormError("");
    clearErrors();
    setBusy(true);
    setLoadingStep(1);
    const stepTimer = setTimeout(() => setLoadingStep(2), mode === "login" ? 1000 : 750);
    const minWait = new Promise((resolve) => setTimeout(resolve, waitDuration));

    try {
      if (mode === "login") {
        if (lockSeconds > 0) {
          throw new Error(`Too many repeated incorrect attempts. Wait ${formatCountdown(lockSeconds)}.`);
        }
        const [result] = await Promise.all([
          login(values).catch((err) => ({ error: err })),
          minWait,
        ]);
        if (result?.error) throw result.error;
        setLockSeconds(0);
        toast.success("Welcome back!");
        navigate(redirectTarget, { replace: true });
      } else if (registerMode) {
        const [result] = await Promise.all([
          createAccount({ ...values, ...location, shopCategories }).catch((err) => ({ error: err })),
          minWait,
        ]);
        if (result?.error) throw result.error;
        toast.success("Account created successfully! Please sign in.");
        const loginUrl = redirectParam
          ? `/login?redirect=${encodeURIComponent(redirectParam)}`
          : "/login";
        navigate(loginUrl, { replace: true });
      } else if (mode === "forgot") {
        if (!forgotOtpSent) {
          const targetEmail = String(values.email || forgotEmail || "").trim();
          const { data } = await api.post("/auth/forgot-password", { email: targetEmail });
          setForgotEmail(targetEmail);
          setForgotOtpSent(true);
          setForgotOtpInfo(data);
          setOtpValidSeconds(data.otpValidSeconds || 60);
          setResendSeconds(data.retryAfterSeconds || 60);
          setOtpPenaltyLocked(false);
          toast.success(data.message || "OTP sent to your email! (Valid for 1 min)");
        } else {
          if (!forgotOtp.trim()) throw new Error("Please enter the 6-digit OTP code from your email.");
          if (forgotNewPassword.length < 8) throw new Error("New password must be at least 8 characters.");
          const { data } = await api.post("/auth/reset-password", {
            email: forgotEmail,
            otp: forgotOtp.trim(),
            password: forgotNewPassword,
          });
          setNotice(data?.message || "Password updated successfully. You can now sign in.");
          setResendSeconds(0);
          setOtpValidSeconds(0);
          setOtpPenaltyLocked(false);
          toast.success("Password reset successfully!");
        }
      } else if (mode === "reset") {
        const token = params.get("token");
        const [result] = await Promise.all([
          api.post("/auth/reset-password", { token, password: values.password }).catch((err) => ({ error: err })),
          minWait,
        ]);
        if (result?.error) throw result.error;
        setNotice(result.data?.message || "Password updated successfully");
      }
    } catch (error) {
      const retry = error?.data?.retryAfterSeconds || 0;
      if (error?.data?.locked && retry > 0) {
        setLockSeconds(retry);
      } else if (mode === "forgot" && error?.data?.resendLocked && retry > 0) {
        setOtpPenaltyLocked(true);
        setOtpValidSeconds(0);
        setResendSeconds(retry);
      } else if (mode === "forgot" && retry > 0) {
        setResendSeconds(retry);
      }
      setFormError(error.message);
      if (error?.data?.field === "email" || String(error.message || "").toLowerCase().includes("email")) {
        setError("email", { type: "server", message: error.message });
      }
      toast.error(error.message, { id: "auth-submit-error" });
    } finally {
      clearTimeout(stepTimer);
      setBusy(false);
      setLoadingStep(1);
    }
  }

  async function handleResendForgotOtp() {
    if (sendingForgotOtp || resendSeconds > 0 || !forgotEmail) return;
    setFormError("");
    setSendingForgotOtp(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email: forgotEmail });
      setForgotOtpInfo(data);
      setOtpValidSeconds(data.otpValidSeconds || 60);
      setResendSeconds(data.retryAfterSeconds || 60);
      setOtpPenaltyLocked(false);
      toast.success(data.message || "New 1-minute OTP sent!");
    } catch (error) {
      const retry = error?.data?.retryAfterSeconds || 0;
      if (retry > 0) setResendSeconds(retry);
      setFormError(error.message);
      toast.error(error.message);
    } finally {
      setSendingForgotOtp(false);
    }
  }

  return <div className="mx-auto grid min-h-[75vh] max-w-7xl items-center gap-8 px-4 py-6 sm:gap-10 sm:px-5 sm:py-12 lg:grid-cols-2 lg:px-8">
    <div className="hidden overflow-hidden rounded-[32px] bg-forest p-10 text-white lg:block">
      <Link to="/" className="inline-flex items-center">
        <BrandLogo size="md" variant="dark" />
      </Link>
      <div className="mt-20 max-w-lg"><p className="text-xs font-bold uppercase tracking-[.2em] text-lime">Good things are closer</p><h1 className="mt-4 text-5xl font-extrabold leading-tight tracking-tight">{registerMode ? "Your next chapter is just around the corner." : "Your neighborhood, right where you left it."}</h1><p className="mt-5 leading-7 text-white/65">Meet the people, places, and independent businesses that make your local community feel like home.</p></div>
      <div className="mt-16 rounded-2xl bg-white/10 p-5"><p className="text-sm leading-6 text-white/85">“Found my new favorite bakery and booked a bike tune-up in one afternoon. Love having the neighborhood in one place.”</p><p className="mt-3 text-xs font-semibold text-lime">— Maya, LocalSphere neighbor</p></div>
    </div>
    <div className="mx-auto w-full max-w-md">
      <AnimatePresence>
        {busy && <ModernAuthLoader mode={mode} step={loadingStep} />}
      </AnimatePresence>
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500"><ArrowLeft size={16} /> Back to LocalSphere</Link>
      <p className="mt-5 sm:mt-8 text-xs font-bold uppercase tracking-[.18em] text-emerald-700">{resetMode ? "Account help" : registerMode ? "Join the neighborhood" : "Welcome back"}</p>
      <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-forest">{mode === "login" ? "Good to see you." : mode === "register" ? "Find your kind of local." : mode === "forgot" ? "Forgot your password?" : "Choose a new password"}</h2>
      <p className="mt-2 text-sm leading-6 text-slate-500">{mode === "login" ? "Sign in to pick up where you left off." : mode === "register" ? "Create an account and get to know your neighborhood." : "We'll help you get back into your account."}</p>
      {redirectParam?.includes("/messages") && (
        <div className="mt-6 rounded-2xl border border-emerald-300 bg-emerald-50/95 p-4 text-xs font-semibold text-emerald-900 shadow-sm flex items-center gap-2.5">
          <span className="text-base shrink-0">🔒</span>
          <span>Please log in to send a message to the shop owner. (দোকানদারকে মেসেজ পাঠাতে দয়া করে লগইন করুন)</span>
        </div>
      )}
      {notice ? (
        <div className="mt-7 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          {notice}
          {(mode === "reset" || mode === "forgot") && (
            <Link to="/login" className="mt-3 flex items-center gap-1 font-bold text-forest hover:underline">
              Sign in <ArrowRight size={14} />
            </Link>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-4">
        {formError && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 shadow-2xs">
            {formError}
            {lockSeconds > 0 && (
              <span className="mt-1 block font-mono text-xs text-rose-800">
                Try again in {formatCountdown(lockSeconds)}
              </span>
            )}
          </div>
        )}
        {registerMode && <><label className="form-control gap-2"><span className="text-sm font-semibold text-forest">Your name</span><input id="auth-name" autoComplete="name" className="input input-bordered w-full rounded-xl bg-white" placeholder="Alex Morgan" {...register("name", { required: "Please enter your name", minLength: { value: 2, message: "Name must be at least 2 characters" } })} />{errors.name && <span className="text-xs text-red-600">{errors.name.message}</span>}</label>
          <label className="form-control gap-2"><span className="text-sm font-semibold text-forest">I’m here as a</span><select id="auth-role" className="select select-bordered w-full rounded-xl bg-white" {...register("role")}><option value="customer">Neighbor — discover local businesses</option><option value="owner">Business owner — grow my local business</option></select></label>
          <label className="form-control gap-2">
            <span className="text-sm font-semibold text-forest">Phone number *</span>
            <Controller
              name="phone"
              control={control}
              defaultValue=""
              rules={{
                required: "Phone number is required",
                validate: (val) => isValidBdPhone(val) || "Enter 11 digits after +88",
              }}
              render={({ field }) => (
                <BangladeshPhoneInput
                  id="auth-phone"
                  name="phone"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  required
                  placeholder=""
                />
              )}
            />
            {errors.phone && <span className="text-xs text-red-600">{errors.phone.message}</span>}
          </label>
          <div className="rounded-2xl border border-slate-100 bg-white p-4">
            <p className="mb-1 text-sm font-bold text-forest">
              {selectedRole === "owner" ? "Your Fixed Business Location (Bangladesh)" : "Your Bangladesh location"}
            </p>
            {selectedRole === "owner" && (
              <p className="mb-3 text-[11px] text-slate-500">
                Type your location below to automatically pin it on the map. Your shops, products &amp; services will use this location (editable anytime in Profile Settings).
              </p>
            )}
            <LocationFields
              value={location}
              onChange={setLocation}
              addressRequired={selectedRole === "owner"}
              defaultMapOpen={selectedRole === "owner"}
            />
          </div>
          {selectedRole === "owner" && <fieldset className="rounded-2xl border border-slate-100 bg-white p-3.5 sm:p-4"><legend className="px-1 text-sm font-bold text-forest">Business categories (choose at least one)</legend>{categoryQuery.isLoading ? <p className="text-xs text-slate-500">Loading categories…</p> : categoryQuery.isError ? <p role="alert" className="text-xs text-red-700">{categoryQuery.error.message}</p> : <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">{(categoryQuery.data?.items || []).filter((item) => ["shop", "all"].includes(item.type)).slice().sort((a, b) => a.name.localeCompare(b.name)).map((category) => <label key={category._id} className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" className="checkbox checkbox-sm checkbox-success" checked={shopCategories.includes(category._id)} onChange={(event) => setShopCategories((current) => event.target.checked ? [...current, category._id] : current.filter((id) => id !== category._id))} />{category.name}</label>)}</div>}{shopCategories.length > 10 && <p className="mt-2 text-xs text-red-600">Select no more than 10 categories.</p>}</fieldset>}</>}
        {(mode === "login" || registerMode || (mode === "forgot" && !forgotOtpSent)) && <label className="form-control gap-2"><span className="text-sm font-semibold text-forest">Email address{registerMode ? " (unique per account)" : ""}</span><input id="auth-email" type="email" autoComplete="email" className="input input-bordered w-full rounded-xl bg-white" placeholder="you@example.com" {...register("email", { required: "Email is required", pattern: { value: /^\S+@\S+\.\S+$/, message: "Enter a valid email" } })} />{errors.email && <span className="text-xs text-red-600">{errors.email.message}</span>}</label>}
        {mode === "forgot" && forgotOtpSent && (
          <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-forest">OTP sent to {forgotEmail}</span>
              <button
                type="button"
                onClick={() => {
                  setForgotOtpSent(false);
                  setForgotOtp("");
                  setForgotNewPassword("");
                }}
                className="font-semibold text-emerald-700 hover:underline"
              >
                Change email
              </button>
            </div>
            <label className="form-control gap-1.5">
              <span className="text-xs font-semibold text-forest">
                6-digit Email OTP{" "}
                {otpPenaltyLocked && resendSeconds > 0
                  ? `(Resend locked: ${formatCountdown(resendSeconds)})`
                  : otpValidSeconds > 0
                    ? `(Valid for ${formatCountdown(otpValidSeconds)})`
                    : "(Expired — valid for 1 min each)"}
              </span>
              <input
                id="forgot-otp"
                name="otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                value={forgotOtp}
                onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="Enter 6-digit OTP"
                className="input input-bordered w-full rounded-xl bg-white font-mono tracking-[0.25em]"
              />
            </label>
            <label className="form-control gap-1.5">
              <span className="text-xs font-semibold text-forest">New password (at least 8 characters)</span>
              <span className="relative block">
                <input
                  id="forgot-new-password"
                  name="newPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="input input-bordered w-full rounded-xl bg-white pr-11"
                />
                <button
                  type="button"
                  aria-label="Toggle password visibility"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-forest transition"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </label>
            <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
              <span className="text-slate-500">
                Each OTP valid 1m · 2 wrong OTPs lock resend ({forgotOtpInfo?.nextPenaltyMinutes || 2}m)
              </span>
              <button
                type="button"
                onClick={handleResendForgotOtp}
                disabled={sendingForgotOtp || resendSeconds > 0}
                className="font-bold text-emerald-800 disabled:text-slate-400"
              >
                {sendingForgotOtp
                  ? "Sending..."
                  : resendSeconds > 0
                    ? `Resend in ${formatCountdown(resendSeconds)}`
                    : "Resend OTP (1m)"}
              </button>
            </div>
          </div>
        )}
        {(mode === "login" || registerMode || mode === "reset") && (
          <label className="form-control gap-2">
            <span className="text-sm font-semibold text-forest">Password</span>
            <span className="relative">
              <input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                className="input input-bordered w-full rounded-xl bg-white pr-12"
                placeholder={registerMode || mode === "reset" ? "At least 8 characters" : "Your password"}
                {...register("password", {
                  required: "Password is required",
                  ...(registerMode || mode === "reset"
                    ? { minLength: { value: 8, message: "Password must be at least 8 characters" } }
                    : {}),
                })}
              />
              <button type="button" className="absolute right-3 top-3 text-slate-400" aria-label="Toggle password visibility" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
            {errors.password && <span className="text-xs text-red-600">{errors.password.message}</span>}
          </label>
        )}
        {mode === "login" && <div className="text-right"><Link to="/forgot-password" className="text-xs font-semibold text-emerald-700">Forgot password?</Link></div>}
        <button
          disabled={busy || (mode === "login" && lockSeconds > 0)}
          className="btn relative w-full overflow-hidden rounded-xl border-0 bg-forest text-white transition hover:bg-forest/90"
        >
          {busy ? (
            <div className="flex items-center justify-center gap-2.5">
              <div className="flex h-4 items-center gap-1">
                <span className="inline-block h-3 w-1 rounded-full bg-lime animate-[pulse_0.6s_ease-in-out_infinite]" />
                <span className="inline-block h-5 w-1 rounded-full bg-emerald-300 animate-[pulse_0.6s_ease-in-out_0.15s_infinite]" />
                <span className="inline-block h-3.5 w-1 rounded-full bg-cyan-300 animate-[pulse_0.6s_ease-in-out_0.3s_infinite]" />
                <span className="inline-block h-4.5 w-1 rounded-full bg-lime animate-[pulse_0.6s_ease-in-out_0.45s_infinite]" />
              </div>
              <span className="text-sm font-semibold tracking-wide text-white">
                {mode === "login"
                  ? "Signing you in..."
                  : registerMode
                    ? "Creating your account..."
                    : "Processing..."}
              </span>
            </div>
          ) : (
            <>
              {mode === "login"
                ? lockSeconds > 0
                  ? `Locked (${formatCountdown(lockSeconds)})`
                  : "Sign in"
                : registerMode
                  ? "Create your account"
                  : mode === "forgot"
                    ? forgotOtpSent
                      ? "Verify OTP & Reset Password"
                      : "Send OTP Code"
                    : "Update password"}
              <ArrowRight size={17} />
            </>
          )}
        </button>
      </form>
      )}
      {mode === "login" && <div className="mt-5">
        {googleClientId
          ? <div ref={googleButtonRef} className="flex min-h-10 justify-center" />
          : <p className="text-center text-xs text-slate-400">Google sign-in is available after setting VITE_GOOGLE_CLIENT_ID.</p>}
      </div>}
      <p className="mt-6 text-center text-sm text-slate-500">{mode === "login" ? <>New to LocalSphere? <Link to={redirectParam ? `/register?redirect=${encodeURIComponent(redirectParam)}` : "/register"} className="font-bold text-forest">Create an account</Link></> : mode === "register" ? <>Already have an account? <Link to={redirectParam ? `/login?redirect=${encodeURIComponent(redirectParam)}` : "/login"} className="font-bold text-forest">Sign in</Link></> : mode === "forgot" ? <Link to="/login" className="font-bold text-forest">Back to sign in</Link> : null}</p>
    </div>
  </div>;
}

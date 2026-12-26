import { useRef, useState } from 'react';
import { ArrowLeft, Mail, ShieldCheck, Sparkles, X } from 'lucide-react';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';
import { AUTH_HERO_IMAGE } from '../utils/foodImages';
import type { UserInfo, UserProfile } from '../types';

interface Props {
  onAuth: (token: string, user: UserInfo, profile: UserProfile, isNewUser: boolean) => void;
}

export function AuthModal({ onAuth }: Props) {
  const { firebaseEnabled, signInWithGoogle, mfaResolver, mfaVerificationId, startSmsMfa, resolveSmsMfa, clearMfa } =
    useAuth();
  const [mfaCode, setMfaCode] = useState('');
  const [step, setStep] = useState<'phone' | 'otp' | 'email'>('phone');
  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [email, setEmail] = useState('demo@twiggy.in');
  const [password, setPassword] = useState('TwiggyDemo123!');
  const [name, setName] = useState('');
  const [isSignup, setIsSignup] = useState(false);

  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = phone.replace(/\D/g, '').slice(-10);
    if (cleaned.length !== 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.sendOtp(cleaned);
      setPhone(cleaned);
      setDemoOtp(res.demoOtp);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (codeOverride?: string) => {
    const code = codeOverride ?? otpDigits.join('');
    if (code.length !== 6) {
      setError('Enter the 6-digit OTP.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.verifyOtp(phone, code);
      onAuth(res.token, res.user, res.profile, res.isNewUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
    if (next.every((d) => d.length === 1)) {
      void handleVerifyOtp(next.join(''));
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isSignup) {
        const res = await api.signup({
          email,
          password,
          name: name || 'Foodie',
          diet: 'veg',
          allergens: [],
          city: 'Bengaluru',
          defaultBudget: 500,
        });
        onAuth(res.token, res.user, res.profile, true);
      } else {
        const res = await api.login(email, password);
        onAuth(res.token, res.user, res.profile, false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleEmail.includes('@') || !googleName.trim()) {
      setError('Enter your name and Gmail address.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await api.googleLogin(googleEmail.trim(), googleName.trim());
      setShowGoogleModal(false);
      onAuth(res.token, res.user, res.profile, res.isNewUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const autofillDemoOtp = () => {
    if (!demoOtp) return;
    setOtpDigits(demoOtp.split(''));
    void handleVerifyOtp(demoOtp);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] flex flex-col lg:flex-row">
      {/* Left Hero Food Visual (just like Zomato/Swiggy onboarding) */}
      <div className="relative lg:w-1/2 min-h-[300px] lg:min-h-screen overflow-hidden bg-slate-950 flex items-end p-8 lg:p-14">
        <img
          src={AUTH_HERO_IMAGE}
          alt="Delicious Indian food spread"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/20" />

        <div className="relative z-10 text-white max-w-md space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-md border border-white/20 px-3 py-1 text-xs font-medium">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Powered by Twiggy Genie AI & MCP
          </div>
          <h1 className="text-3xl lg:text-5xl font-extrabold leading-tight tracking-tight">
            India&apos;s Smartest Food Delivery App
          </h1>
          <p className="text-sm lg:text-base text-white/80">
            Talk in English or Hinglish, get photo recommendations, and order safely with code-enforced diet &amp; allergen protection.
          </p>
          <div className="flex items-center gap-2 text-xs text-emerald-300 pt-1">
            <ShieldCheck className="h-4 w-4" />
            <span>120 restaurants • 3,000 dishes • 6 cities</span>
          </div>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-[420px] bg-white rounded-3xl shadow-xl shadow-slate-200/70 border border-slate-100 p-7 space-y-5">
          {step === 'phone' && (
            <>
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 text-2xl font-extrabold text-[#E23744] tracking-tight">
                  twiggy
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-100 text-violet-700">
                    Genie
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-500">Log in or sign up</p>
              </div>

              <form onSubmit={handleSendOtp} className="space-y-3">
                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/70 focus-within:border-[#E23744] focus-within:ring-2 focus-within:ring-[#E23744]/15 transition overflow-hidden">
                  <div className="px-3.5 py-3 text-sm font-semibold text-slate-700 border-r border-slate-200 bg-white flex items-center gap-1.5">
                    <span>🇮🇳</span>
                    <span>+91</span>
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="Enter Phone Number"
                    className="flex-1 bg-transparent px-3.5 py-3 text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none"
                  />
                </div>

                {error && (
                  <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {error}
                  </div>
                )}

                <button
                  disabled={loading}
                  type="submit"
                  className="w-full rounded-xl bg-[#E23744] hover:bg-[#cb2d3a] disabled:opacity-60 text-white font-semibold py-3 text-sm shadow-lg shadow-[#E23744]/25 transition"
                >
                  {loading ? 'Sending OTP...' : 'Continue'}
                </button>
              </form>

              <div className="flex items-center gap-3 text-xs text-slate-400">
                <div className="flex-1 h-px bg-slate-200" />
                <span>or</span>
                <div className="flex-1 h-px bg-slate-200" />
              </div>

              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    if (firebaseEnabled) {
                      setLoading(true);
                      try {
                        const idToken = await signInWithGoogle();
                        if (idToken) {
                          const res = await api.firebaseExchangeToken(idToken);
                          onAuth(res.token, res.user, res.profile, res.isNewUser);
                        }
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Firebase Google sign-in failed.');
                      } finally {
                        setLoading(false);
                      }
                    } else {
                      setShowGoogleModal(true);
                    }
                  }}
                  title="Continue with Google"
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition"
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Google
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep('email');
                  }}
                  title="Continue with Email"
                  className="flex items-center gap-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-5 py-2.5 text-sm font-medium text-slate-700 shadow-sm transition"
                >
                  <Mail className="h-4 w-4 text-[#E23744]" />
                  Email
                </button>
              </div>

              <button
                type="button"
                onClick={async () => {
                  setLoading(true);
                  setError(null);
                  try {
                    const res = await api.login('demo@twiggy.in', 'TwiggyDemo123!');
                    onAuth(res.token, res.user, res.profile, false);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Demo login failed.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold py-2.5 transition"
              >
                Quick Demo Login (demo@twiggy.in · Veg · Peanut-free)
              </button>

              <p className="text-[11px] text-center text-slate-400">
                By continuing, you agree to Twiggy&apos;s Terms of Service &amp; Privacy Policy.
              </p>
            </>
          )}

          {step === 'otp' && (
            <div className="space-y-5">
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>

              <div className="text-center space-y-1">
                <h2 className="text-xl font-bold text-slate-900">OTP Verification</h2>
                <p className="text-xs text-slate-500">
                  We have sent a verification code to <span className="font-semibold text-slate-800">+91-{phone}</span>
                </p>
              </div>

              {demoOtp && (
                <div className="rounded-2xl bg-emerald-50 border-2 border-emerald-300 px-3.5 py-2.5 text-xs text-emerald-900 shadow-sm space-y-1">
                  <div className="font-extrabold text-emerald-800">
                    ✓ Message sent! OTP received on +91-{phone}
                  </div>
                  <div className="flex items-center justify-between">
                    <span>
                      Code: <strong className="font-mono tracking-widest text-sm">{demoOtp}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={autofillDemoOtp}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 font-bold text-[11px] transition"
                    >
                      Auto-fill &amp; Verify
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-center gap-2.5">
                {otpDigits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      otpRefs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={d}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Backspace' && !d && i > 0) {
                        otpRefs.current[i - 1]?.focus();
                      }
                    }}
                    className="w-11 h-12 rounded-xl border-2 border-slate-200 bg-slate-50 text-center text-lg font-bold text-slate-900 focus:border-[#E23744] focus:bg-white focus:outline-none transition"
                  />
                ))}
              </div>

              {error && (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-center">
                  {error}
                </div>
              )}

              <button
                disabled={loading}
                onClick={() => handleVerifyOtp()}
                className="w-full rounded-xl bg-[#E23744] hover:bg-[#cb2d3a] text-white font-semibold py-3 text-sm transition"
              >
                {loading ? 'Verifying...' : 'Verify & Continue'}
              </button>
            </div>
          )}

          {step === 'email' && (
            <form onSubmit={handleEmailAuth} className="space-y-4">
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to phone login
              </button>

              <h2 className="text-xl font-bold text-slate-900">
                {isSignup ? 'Create your account' : 'Log in with Email'}
              </h2>

              {isSignup && (
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#E23744] focus:bg-white focus:outline-none"
                />
              )}
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#E23744] focus:bg-white focus:outline-none"
              />
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#E23744] focus:bg-white focus:outline-none"
              />

              {error && (
                <div className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              <button
                disabled={loading}
                type="submit"
                className="w-full rounded-xl bg-[#E23744] hover:bg-[#cb2d3a] text-white font-semibold py-3 text-sm transition"
              >
                {loading ? 'Please wait...' : isSignup ? 'Create Account' : 'Sign In'}
              </button>

              <p className="text-xs text-center text-slate-500">
                {isSignup ? 'Already have an account?' : 'New to Twiggy?'}{' '}
                <button
                  type="button"
                  onClick={() => setIsSignup(!isSignup)}
                  className="text-[#E23744] font-semibold hover:underline"
                >
                  {isSignup ? 'Log in' : 'Sign up'}
                </button>
              </p>
            </form>
          )}
        </div>
      </div>

      {/* Firebase SMS MFA Challenge Modal */}
      {mfaResolver && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Two-Factor SMS Verification</h3>
            <p className="text-xs text-slate-500">
              Your account has SMS MFA enabled. Verify your phone to continue.
            </p>
            <div id="firebase-mfa-recaptcha" />
            {!mfaVerificationId ? (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await startSmsMfa('firebase-mfa-recaptcha');
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to send MFA code.');
                  }
                }}
                className="w-full rounded-xl bg-[#E23744] text-white font-semibold py-2.5 text-sm"
              >
                Send SMS Code
              </button>
            ) : (
              <>
                <input
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="Enter 6-digit SMS code"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const idToken = await resolveSmsMfa(mfaCode);
                      const res = await api.firebaseExchangeToken(idToken);
                      onAuth(res.token, res.user, res.profile, res.isNewUser);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Invalid MFA code.');
                    }
                  }}
                  className="w-full rounded-xl bg-emerald-600 text-white font-semibold py-2.5 text-sm"
                >
                  Verify &amp; Sign In
                </button>
              </>
            )}
            <button
              type="button"
              onClick={clearMfa}
              className="w-full text-xs text-slate-500 hover:text-slate-800"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Google Sign-In Modal (demo fallback when VITE_FIREBASE_* not configured) */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleGoogleSubmit}
            className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl space-y-4 relative"
          >
            <button
              type="button"
              onClick={() => setShowGoogleModal(false)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#E23744] text-white font-extrabold flex items-center justify-center text-sm">
                T
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Sign in to Twiggy</h3>
                <p className="text-xs text-slate-500">with your Google account</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <input
                required
                value={googleName}
                onChange={(e) => setGoogleName(e.target.value)}
                placeholder="Your Name (e.g. Rakesh)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <input
                required
                type="email"
                value={googleEmail}
                onChange={(e) => setGoogleEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>

            <p className="text-[11px] text-slate-500">
              You&apos;ll share your name and email address with Twiggy Genie. Next, we&apos;ll ask your food &amp; allergy preferences.
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setShowGoogleModal(false)}
                className="flex-1 rounded-full border border-slate-200 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                disabled={loading}
                type="submit"
                className="flex-1 rounded-full bg-blue-600 hover:bg-blue-700 py-2 text-sm font-semibold text-white"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

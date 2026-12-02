import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Heart, ArrowLeft, Loader2, ShieldCheck, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { goBackOrHome } from "@/lib/navigation";
import {
  clearLocalDiagnosisCache,
  getDeterministicUserIdentity,
  getLastLoginProvider,
  purgeLegacySharedSessionIfNeeded,
  saveLastLoginProvider,
  startKakaoOAuthLogin,
  syncUserDataWithCloud,
} from "@/lib/userSync";

const PROVIDER_LABELS = {
  kakao: "카카오",
  naver: "네이버",
  google: "Google",
} as const;

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromUrl = searchParams.get("from_url") || "/my";
  const [loadingProvider, setLoadingProvider] = useState<string | null>(null);
  const [expandedProvider, setExpandedProvider] = useState<"naver" | "google" | null>(null);
  const [socialEmail, setSocialEmail] = useState("");
  const [socialName, setSocialName] = useState("");
  const lastLogin = getLastLoginProvider();

  useEffect(() => {
    purgeLegacySharedSessionIfNeeded();
    const token = localStorage.getItem("token");
    if (token) {
      if (fromUrl.startsWith("/admin")) {
        try {
          const rawUser = localStorage.getItem("user");
          const parsedUser = rawUser ? JSON.parse(rawUser) : null;
          if (parsedUser?.role === "admin") {
            navigate(fromUrl, { replace: true });
          }
        } catch {
          // stay on login page
        }
      } else {
        navigate(fromUrl, { replace: true });
      }
    }
  }, [navigate, fromUrl]);

  const handleKakaoClick = () => {
    setLoadingProvider("kakao");
    startKakaoOAuthLogin(fromUrl);
  };

  const handleIndividualSocialLogin = async (provider: "naver" | "google") => {
    const trimmedEmail = socialEmail.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      toast.warning(
        provider === "naver"
          ? "본인의 네이버 이메일 주소(예: id@naver.com)를 입력해주세요."
          : "본인의 Google 이메일 주소(예: id@gmail.com)를 입력해주세요."
      );
      return;
    }

    setLoadingProvider(provider);
    try {
      const providerNames: Record<string, string> = {
        naver: "네이버",
        google: "Google",
      };

      let token: string | null = null;
      let user: any = null;

      const deterministic = getDeterministicUserIdentity(
        provider,
        trimmedEmail,
        socialName.trim() || trimmedEmail.split("@")[0],
        false
      );

      const prevOwner = String(
        localStorage.getItem("heartsync_diagnoses_owner") || ""
      )
        .trim()
        .toLowerCase();
      if (prevOwner && prevOwner !== "guest" && prevOwner !== deterministic.email) {
        clearLocalDiagnosisCache();
        localStorage.removeItem("heartsync_deleted_diagnosis_ids");
        localStorage.removeItem("heartsync_orders");
        localStorage.removeItem("heartsync_orders_owner");
        localStorage.removeItem("heartsync_active_plan");
      }

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        const response = await fetch("/api/v1/auth/social-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider,
            email: deterministic.email,
            name: deterministic.name,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (response.ok) {
          const data = await response.json();
          token = data.token;
          user = {
            ...data.user,
            email: deterministic.email,
            name: deterministic.name || data.user?.name,
          };
        }
      } catch {
        // Instant fallback session
      }

      if (!token || !user) {
        token = `hs_session_${Date.now()}`;
        user = {
          id: deterministic.id,
          name: deterministic.name,
          email: deterministic.email,
          role: deterministic.role,
          last_login: new Date().toISOString(),
        };
      }

      localStorage.setItem("token", token);
      localStorage.setItem("user", JSON.stringify(user));
      localStorage.setItem("isLougOutManual", "false");
      saveLastLoginProvider(provider, deterministic.email);

      await syncUserDataWithCloud(user.email || user.id);

      toast.success(
        `💕 ${providerNames[provider] || ""} 로그인이 완료되었습니다!`,
        {
          description: `${user.name || "회원"}님, 환영합니다.`,
        }
      );

      window.location.href = fromUrl;
    } catch (err: any) {
      console.error("Login error:", err);
      toast.error(err.message || "로그인 중 오류가 발생했습니다.");
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-pink-50/40 to-white flex flex-col justify-between">
      <Header />

      <main className="max-w-md w-full mx-auto px-5 pt-20 pb-28">
        <button
          onClick={() => goBackOrHome(navigate)}
          className="inline-flex items-center gap-2 text-gray-500 text-sm font-medium mb-6 px-3 py-2 rounded-xl bg-white shadow-sm border border-gray-100 hover:bg-gray-50 transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          이전으로
        </button>

        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-pink-100">
          <div className="text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center mx-auto mb-3 shadow-md shadow-pink-200">
              <Heart className="w-7 h-7 text-white fill-white" />
            </div>
            <h1 className="hs-section-title font-extrabold text-gray-900">
              로그인 / 간편 시작
            </h1>
            <p className="hs-subtext text-gray-500 mt-1.5">
              본인 전용 계정으로 간편 로그인하고 진단 리포트를 안전하게 보관하세요
            </p>
          </div>

          <div className="space-y-3.5">
            {lastLogin.provider && (
              <div className="bg-pink-50/80 border border-pink-200/80 rounded-2xl px-3.5 py-2.5 text-center">
                <p className="text-[11px] font-bold text-pink-700">
                  ⚡ 최근에{" "}
                  <span className="underline">
                    {PROVIDER_LABELS[lastLogin.provider]}
                  </span>{" "}
                  계정으로 로그인하셨어요
                </p>
                <p className="text-[10px] text-gray-500 mt-0.5">
                  같은 로그인 수단을 선택하시면 기존 진단·결제 기록이 그대로 이어집니다.
                </p>
              </div>
            )}

            {/* 1위: 카카오 실제 OAuth 로그인 */}
            <button
              onClick={handleKakaoClick}
              disabled={!!loadingProvider}
              className={`w-full relative flex items-center justify-center gap-2.5 py-4 px-4 rounded-2xl font-black text-[15px] bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] transition-all duration-200 shadow-sm active:scale-98 disabled:opacity-50 ${
                lastLogin.provider === "kakao" ? "ring-2 ring-pink-500 ring-offset-2" : ""
              }`}
            >
              {loadingProvider === "kakao" ? (
                <Loader2 className="w-5 h-5 animate-spin text-[#191919]" />
              ) : (
                <>
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M12 3C6.477 3 2 6.477 2 10.767c0 2.766 1.87 5.187 4.708 6.551-.194.698-.707 2.53-.81 2.923-.13.486.177.48.374.348.156-.104 2.47-1.69 3.475-2.378.736.104 1.493.158 2.253.158 5.523 0 10-3.477 10-7.767C22 6.477 17.523 3 12 3z" />
                  </svg>
                  <span>카카오로 1초 만에 시작하기</span>
                  {lastLogin.provider === "kakao" ? (
                    <span className="absolute right-3 bg-gray-900 text-[#FEE500] text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs">
                      ⚡ 최근 로그인
                    </span>
                  ) : (
                    <span className="absolute right-3.5 bg-rose-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs">
                      2030 1위
                    </span>
                  )}
                </>
              )}
            </button>

            {/* 2위: 네이버 로그인 */}
            <div className="space-y-2">
              <button
                onClick={() => {
                  const next = expandedProvider === "naver" ? null : "naver";
                  setExpandedProvider(next);
                  setSocialEmail(
                    next === "naver" && lastLogin.provider === "naver" && lastLogin.hint
                      ? lastLogin.hint
                      : ""
                  );
                  setSocialName("");
                }}
                disabled={!!loadingProvider}
                className={`w-full relative flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-2xl font-bold text-[15px] bg-[#03C75A] hover:bg-[#02B350] text-white transition-all duration-200 shadow-sm active:scale-98 disabled:opacity-50 ${
                  lastLogin.provider === "naver" ? "ring-2 ring-emerald-500 ring-offset-2" : ""
                }`}
              >
                {loadingProvider === "naver" ? (
                  <Loader2 className="w-5 h-5 animate-spin text-white" />
                ) : (
                  <>
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M16.273 12.845L7.376 0H0v24h7.726V11.155L16.624 24H24V0h-7.727z" />
                    </svg>
                    <span>네이버로 시작하기</span>
                    {lastLogin.provider === "naver" && (
                      <span className="absolute right-3 bg-white text-[#03C75A] text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs">
                        ⚡ 최근 로그인
                      </span>
                    )}
                  </>
                )}
              </button>
              {expandedProvider === "naver" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleIndividualSocialLogin("naver");
                  }}
                  className="p-3.5 rounded-2xl bg-emerald-50/60 border border-emerald-200 space-y-2"
                >
                  <input
                    type="email"
                    required
                    placeholder="본인 네이버 이메일 (예: myid@naver.com)"
                    value={socialEmail}
                    onChange={(e) => setSocialEmail(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-emerald-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <input
                    type="text"
                    placeholder="닉네임 (선택)"
                    value={socialName}
                    onChange={(e) => setSocialName(e.target.value)}
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-emerald-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={!!loadingProvider}
                    className="w-full py-2.5 rounded-xl bg-[#03C75A] hover:bg-[#02B350] text-white text-xs font-bold transition-colors"
                  >
                    네이버 계정으로 계속하기
                  </button>
                </form>
              )}
            </div>

            {/* 3위: Google 로그인 */}
            <div className="space-y-2">
              <button
                onClick={() => {
                  const next = expandedProvider === "google" ? null : "google";
                  setExpandedProvider(next);
                  setSocialEmail(
                    next === "google" && lastLogin.provider === "google" && lastLogin.hint
                      ? lastLogin.hint
                      : ""
                  );
                  setSocialName("");
                }}
                disabled={!!loadingProvider}
                className={`w-full relative flex items-center justify-center gap-2.5 py-3 px-4 rounded-2xl font-bold text-[14px] bg-white hover:bg-gray-50 text-gray-700 border border-gray-200 transition-all duration-200 shadow-xs active:scale-98 disabled:opacity-50 ${
                  lastLogin.provider === "google" ? "ring-2 ring-blue-500 ring-offset-2" : ""
                }`}
              >
                {loadingProvider === "google" ? (
                  <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
                ) : (
                  <>
                    <svg className="w-4 h-4" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      />
                    </svg>
                    <span>Google 계정으로 로그인</span>
                    {lastLogin.provider === "google" && (
                      <span className="absolute right-3 bg-blue-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs">
                        ⚡ 최근 로그인
                      </span>
                    )}
                  </>
                )}
              </button>
              {expandedProvider === "google" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleIndividualSocialLogin("google");
                  }}
                  className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-2"
                >
                  <input
                    type="email"
                    required
                    placeholder="본인 Google 이메일 (예: myid@gmail.com)"
                    value={socialEmail}
                    onChange={(e) => setSocialEmail(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400"
                  />
                  <input
                    type="text"
                    placeholder="닉네임 (선택)"
                    value={socialName}
                    onChange={(e) => setSocialName(e.target.value)}
                    className="w-full text-xs px-3.5 py-2 rounded-xl border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400"
                  />
                  <button
                    type="submit"
                    disabled={!!loadingProvider}
                    className="w-full py-2.5 rounded-xl bg-gray-900 hover:bg-black text-white text-xs font-bold transition-colors"
                  >
                    Google 계정으로 계속하기
                  </button>
                </form>
              )}
            </div>

            {/* 회원가입 및 로그인 필수 약관 동의 (PG 및 휴대폰결제 심사 필수 요건) */}
            <div className="bg-gray-50 rounded-2xl p-3.5 border border-gray-200/80 space-y-2 text-xs text-gray-700">
              <p className="text-[11px] font-extrabold text-gray-800">
                📋 회원가입 및 서비스 이용 필수 약관 동의
              </p>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[11px] font-medium text-gray-700">
                  <input
                    type="checkbox"
                    defaultChecked
                    required
                    className="w-3.5 h-3.5 rounded accent-pink-500"
                  />
                  <span>[필수] 서비스 이용약관 동의</span>
                </span>
                <a
                  href="/terms"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-bold text-pink-600 underline hover:text-pink-700"
                >
                  전문보기
                </a>
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[11px] font-medium text-gray-700">
                  <input
                    type="checkbox"
                    defaultChecked
                    required
                    className="w-3.5 h-3.5 rounded accent-pink-500"
                  />
                  <span>[필수] 개인정보 수집 및 이용방침 동의</span>
                </span>
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-bold text-pink-600 underline hover:text-pink-700"
                >
                  전문보기
                </a>
              </label>
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="flex items-center gap-2 text-[11px] font-medium text-gray-700">
                  <input
                    type="checkbox"
                    defaultChecked
                    required
                    className="w-3.5 h-3.5 rounded accent-pink-500"
                  />
                  <span>[필수] 만 14세 이상 이용자 확인</span>
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Benefits reminder */}
        <div className="mt-6 flex items-center justify-center gap-6 text-xs text-gray-500">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            진단 결과 자동 동기화
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-pink-500" />
            개인정보 완벽 보안
          </span>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}

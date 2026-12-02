import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Heart, Loader2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import {
  clearLocalDiagnosisCache,
  saveLastLoginProvider,
  syncUserDataWithCloud,
} from "@/lib/userSync";

export default function KakaoCallbackPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const handledRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    async function completeKakaoLogin() {
      const code = searchParams.get("code");
      const oauthError = searchParams.get("error");
      const stateUrl = searchParams.get("state");
      const savedRedirect = localStorage.getItem("heartsync_oauth_redirect");
      const targetUrl =
        (stateUrl && stateUrl.startsWith("/") ? stateUrl : null) ||
        (savedRedirect && savedRedirect.startsWith("/") ? savedRedirect : null) ||
        "/my";

      if (oauthError || !code) {
        toast.info("카카오 로그인이 취소되었습니다.");
        navigate("/login", { replace: true });
        return;
      }

      try {
        const redirectUri = `${window.location.origin}/auth/kakao/callback`;
        const resp = await fetch("/api/kakao-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, redirectUri }),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data?.user?.email) {
          throw new Error(
            data?.error || "카카오 계정 인증에 실패했습니다. 다시 시도해주세요."
          );
        }

        const kakaoUser = data.user;
        const kakaoId = String(data.kakaoId || "").trim();
        const normalizedEmail = String(kakaoUser.email).trim().toLowerCase();

        // Wipe any previous different user's or legacy shared cache on this browser before syncing
        const prevOwner = String(
          localStorage.getItem("heartsync_diagnoses_owner") || ""
        )
          .trim()
          .toLowerCase();
        if (prevOwner && prevOwner !== "guest" && prevOwner !== normalizedEmail) {
          clearLocalDiagnosisCache();
          localStorage.removeItem("heartsync_deleted_diagnosis_ids");
          localStorage.removeItem("heartsync_orders");
          localStorage.removeItem("heartsync_orders_owner");
          localStorage.removeItem("heartsync_active_plan");
        } else if (!prevOwner) {
          localStorage.removeItem("heartsync_deleted_diagnosis_ids");
        }

        let appToken = `hs_kakao_${kakaoId}_${Date.now()}`;
        let finalUser = kakaoUser;

        // Best-effort sync with FastAPI backend with short timeout so Render sleep never delays login
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2500);
          const backendResp = await fetch("/api/v1/auth/social-login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              provider: "kakao",
              provider_id: kakaoId,
              email: normalizedEmail,
              name: kakaoUser.name,
            }),
            signal: controller.signal,
          });
          clearTimeout(timer);

          if (backendResp.ok) {
            const bData = await backendResp.json();
            if (bData?.token) appToken = bData.token;
            if (bData?.user?.email) {
              finalUser = {
                ...bData.user,
                email: normalizedEmail,
                name: kakaoUser.name || bData.user.name,
                kakao_id: kakaoId,
              };
            }
          }
        } catch {
          // Instant fallback token keeps Kakao login 100% reliable
        }

        localStorage.setItem("token", appToken);
        localStorage.setItem("user", JSON.stringify(finalUser));
        localStorage.setItem("isLougOutManual", "false");
        localStorage.removeItem("heartsync_oauth_redirect");
        saveLastLoginProvider("kakao", finalUser.name || undefined);

        await syncUserDataWithCloud(normalizedEmail);
        window.dispatchEvent(new Event("heartsync-auth-changed"));

        toast.success("💕 카카오 로그인이 완료되었습니다!", {
          description: `${finalUser.name || "회원"}님, 환영합니다.`,
        });

        window.location.replace(targetUrl);
      } catch (err: any) {
        console.error("Kakao OAuth error:", err);
        setErrorMsg(err?.message || "카카오 로그인 처리 중 오류가 발생했습니다.");
      }
    }

    void completeKakaoLogin();
  }, [searchParams, navigate]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-pink-50/40 to-white flex items-center justify-center px-5">
      <div className="max-w-sm w-full bg-white rounded-3xl p-8 shadow-xl border border-pink-100 text-center">
        {errorMsg ? (
          <>
            <div className="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-4">
              <AlertCircle className="w-6 h-6 text-red-500" />
            </div>
            <h2 className="text-lg font-extrabold text-gray-900 mb-2">
              카카오 로그인 오류
            </h2>
            <p className="text-xs text-gray-600 leading-relaxed mb-5">
              {errorMsg}
            </p>
            <button
              onClick={() => navigate("/login", { replace: true })}
              className="w-full py-3 rounded-xl bg-pink-500 hover:bg-pink-600 text-white text-sm font-bold transition-colors"
            >
              로그인 화면으로 돌아가기
            </button>
          </>
        ) : (
          <>
            <div className="w-14 h-14 rounded-2xl bg-[#FEE500] flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Heart className="w-7 h-7 text-[#191919] fill-[#191919]" />
            </div>
            <div className="flex items-center justify-center gap-2 text-gray-900 font-extrabold text-base mb-1.5">
              <Loader2 className="w-4 h-4 animate-spin text-pink-500" />
              <span>카카오 계정 인증 및 데이터 동기화 중...</span>
            </div>
            <p className="text-xs text-gray-500">
              본인 전용 안전 보관함을 연결하고 있습니다. 잠시만 기다려 주세요.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

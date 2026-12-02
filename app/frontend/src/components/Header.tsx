import { useState, useEffect } from "react";
import { ArrowLeft, Heart, User as UserIcon, LogIn, LogOut } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { createClient } from "@metagptx/web-sdk";
import LoginModal from "./LoginModal";
import { toast } from "sonner";
import { goBackOrHome } from "@/lib/navigation";
import {
  clearUserSessionOnLogout,
  isLegacySharedIdentity,
  purgeLegacySharedSessionIfNeeded,
} from "@/lib/userSync";

const client = createClient();

export default function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState<any>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const checkUser = async () => {
    try {
      purgeLegacySharedSessionIfNeeded();
      const isLoggedOut = localStorage.getItem("isLougOutManual") === "true";
      const token = localStorage.getItem("token");
      if (!token || isLoggedOut) {
        localStorage.removeItem("user");
        localStorage.removeItem("heartsync_user");
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const res = await client.auth.me();
        if (res?.data && !isLegacySharedIdentity(res.data.email) && !isLegacySharedIdentity(res.data.id)) {
          setUser(res.data);
          localStorage.setItem("user", JSON.stringify(res.data));
          setLoading(false);
          return;
        } else if (res?.data && (isLegacySharedIdentity(res.data.email) || isLegacySharedIdentity(res.data.id))) {
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          setUser(null);
          setLoading(false);
          return;
        }
      } catch {
        // Backend cold-starting or deploying, use cached user
      }
      const cached = localStorage.getItem("user");
      if (cached && token && !isLoggedOut) {
        try {
          setUser(JSON.parse(cached));
        } catch {
          setUser({ name: "회원", role: "user" });
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkUser();
    const onAuthChanged = () => checkUser();
    window.addEventListener("heartsync-auth-changed", onAuthChanged);
    return () => window.removeEventListener("heartsync-auth-changed", onAuthChanged);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await client.auth.logout();
    } catch (e) {
      console.error(e);
    }
    await clearUserSessionOnLogout();
    setUser(null);
    toast.success("로그아웃되었습니다.");
    if (location.pathname === "/my" || location.pathname === "/mypage") {
      window.location.reload();
    }
  };

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/85 backdrop-blur-md border-b border-pink-100 shadow-[0_2px_12px_rgba(244,63,94,0.04)] hs-safe-top" role="banner">
        <div className="max-w-lg mx-auto flex items-center justify-between px-4 sm:px-5 h-14 sm:h-16">
          <div className="flex items-center gap-2">
            {location.pathname !== "/" && (
              <button
                type="button"
                onClick={() => goBackOrHome(navigate)}
                className="w-9 h-9 rounded-full bg-gray-50 hover:bg-pink-50 border border-gray-200/80 flex items-center justify-center text-gray-700 hover:text-pink-600 active:scale-95 transition-all"
                aria-label="이전 페이지로 돌아가기"
                title="뒤로가기"
              >
                <ArrowLeft className="w-4 h-4 sm:w-[18px] sm:h-[18px]" aria-hidden="true" />
              </button>
            )}
            <button
              onClick={() => navigate("/")}
              className="flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 focus-visible:ring-offset-2 rounded-lg group"
              aria-label="HeartSync 홈으로 이동"
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
                <Heart className="w-4 h-4 text-white fill-white" aria-hidden="true" />
              </div>
              <span className="text-[18px] sm:text-[21px] font-extrabold text-gray-900 tracking-[-0.03em]">
                Heart<span className="text-pink-500">Sync</span>
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {location.pathname !== "/promo" && (
              <button
                onClick={() => navigate("/promo")}
                className="px-3 py-1.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 text-[13px] sm:text-[14px] font-semibold border border-rose-200/70 transition-colors"
                title="프로모션 캠페인 페이지 보기"
              >
                ✨ 캠페인
              </button>
            )}
            {!loading && (
              <>
                {user ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate("/my")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-pink-50 hover:bg-pink-100 border border-pink-200/60 text-pink-700 text-[13px] sm:text-[14px] font-semibold transition-all"
                      title="마이페이지로 이동"
                    >
                      <div className="w-4 h-4 rounded-full bg-pink-500 text-white flex items-center justify-center text-[10px] font-bold">
                        {user.name ? user.name[0] : "♥"}
                      </div>
                      <span className="max-w-[80px] sm:max-w-[100px] truncate">{user.name || "내 정보"}</span>
                    </button>
                    <button
                      onClick={handleLogout}
                      className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors"
                      title="로그아웃"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setIsLoginModalOpen(true)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 text-white text-[13.5px] sm:text-[14.5px] font-semibold shadow-sm shadow-pink-200 hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>간편 로그인</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onSuccess={() => {
          checkUser();
          window.dispatchEvent(new Event("heartsync-auth-changed"));
        }}
      />
    </>
  );
}
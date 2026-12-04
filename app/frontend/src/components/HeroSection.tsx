import { CheckCircle, ShieldCheck, ArrowRight, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BASE_DIAGNOSIS_COUNT,
  getTotalDiagnosisCount,
  syncServerDiagnosisCount,
} from "@/lib/diagnosisCounter";
import { KAKAO_CHANNEL_URL, addKakaoChannel } from "@/lib/kakaoShare";

const HERO_IMAGE = "https://mgx-backend-cdn.metadl.com/generate/images/922264/2026-03-12/455930b8-16a1-4334-8961-f2e16ae2fa9f.png";

export default function HeroSection() {
  const navigate = useNavigate();
  const [targetCount, setTargetCount] = useState<number>(() => getTotalDiagnosisCount());
  const [count, setCount] = useState<number>(() => getTotalDiagnosisCount());

  useEffect(() => {
    let isMounted = true;

    const refreshCount = () => {
      if (!isMounted) return;
      setTargetCount((prev) => Math.max(prev, getTotalDiagnosisCount()));
    };

    refreshCount();

    syncServerDiagnosisCount().then((serverTotal) => {
      if (isMounted && serverTotal >= BASE_DIAGNOSIS_COUNT) {
        setTargetCount((prev) => Math.max(prev, serverTotal));
      }
    });

    const handleCustomUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<{ totalCount?: number }>;
      if (customEvent.detail?.totalCount) {
        const nextTotal = customEvent.detail.totalCount;
        setTargetCount((prev) => Math.max(prev, nextTotal));
      } else {
        refreshCount();
      }
    };

    window.addEventListener("heartsync:diagnosis-count-updated", handleCustomUpdate);
    window.addEventListener("storage", refreshCount);
    window.addEventListener("focus", refreshCount);

    return () => {
      isMounted = false;
      window.removeEventListener("heartsync:diagnosis-count-updated", handleCustomUpdate);
      window.removeEventListener("storage", refreshCount);
      window.removeEventListener("focus", refreshCount);
    };
  }, []);

  useEffect(() => {
    if (count === targetCount) return;

    const diff = targetCount - count;
    if (diff <= 0) {
      setCount(targetCount);
      return;
    }

    const steps = Math.min(Math.max(diff, 1), 30);
    const stepValue = Math.max(1, Math.ceil(diff / steps));
    const intervalMs = Math.max(25, Math.floor(600 / steps));

    let current = count;
    const timer = setInterval(() => {
      current += stepValue;
      if (current >= targetCount) {
        setCount(targetCount);
        clearInterval(timer);
      } else {
        setCount(current);
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [targetCount, count]);

  return (
    <section className="relative pt-14 sm:pt-16 overflow-hidden" aria-label="히어로 배너">
      {/* Hero Background */}
      <div className="relative">
        <div className="absolute inset-0 bg-gradient-to-b from-pink-600/90 via-rose-500/85 to-pink-700/90 z-10" aria-hidden="true" />
        <img
          src={HERO_IMAGE}
          alt="커플이 함께 소통하는 따뜻한 일러스트"
          className="w-full h-[580px] sm:h-[620px] lg:h-[660px] object-cover"
        />

        {/* Content overlay */}
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center">
          <div className="animate-slide-up max-w-3xl mx-auto">
            <span className="inline-block px-4 py-1.5 bg-white/20 backdrop-blur-sm rounded-full text-white/95 text-[13px] sm:text-[14px] font-semibold tracking-[-0.01em] mb-4 border border-white/25">
              커플을 위한 AI 코칭
            </span>

            <h1 className="hs-hero-title text-white mb-4">
              AI가 커플 관계를
              <br />
              진단하고 개선하는
              <br />
              <span className="text-yellow-200">안전한 코칭 플랫폼</span>
            </h1>

            <div className="flex flex-col items-center">
              <button
                onClick={() => navigate("/diagnosis?fresh=true")}
                className="mt-2 inline-flex items-center gap-2 bg-white text-pink-600 hs-btn font-bold px-8 sm:px-10 py-3.5 sm:py-4 rounded-full shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-300 animate-pulse-glow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-pink-500"
              >
                무료 진단 시작하기
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
              </button>
              <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
                <button
                  onClick={() => navigate("/pricing")}
                  className="inline-flex items-center gap-1.5 text-white/90 text-[14.5px] sm:text-[15.5px] font-semibold hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-pink-500 rounded-lg px-2.5 py-1"
                >
                  요금제 보기 →
                </button>
                <span className="text-white/40 text-sm select-none" aria-hidden="true">|</span>
                <a
                  href="/user-guide.html"
                  className="inline-flex items-center gap-1.5 text-yellow-100 hover:text-white text-[14.5px] sm:text-[15.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-pink-500 rounded-lg px-2.5 py-1"
                >
                  📖 처음 오셨나요? 사용법 보기
                </a>
              </div>
              <a
                href={KAKAO_CHANNEL_URL}
                onClick={(e) => {
                  e.preventDefault();
                  void addKakaoChannel();
                }}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2.5 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FEE500] hover:bg-[#FDD800] text-[#191919] text-[13px] sm:text-[13.5px] font-extrabold shadow-md transition-all hover:scale-[1.03] active:scale-[0.98]"
                aria-label="카카오톡 공식 채널 추가하기"
              >
                <MessageCircle className="w-3.5 h-3.5 fill-[#191919]" aria-hidden="true" />
                <span>카카오톡 채널 추가 (@레드뱅크)</span>
              </a>
            </div>
          </div>

          {/* Feature badges */}
          <ul className="mt-6 space-y-2 animate-fade-in delay-300 list-none" aria-label="주요 특징">
            <li className="flex items-center gap-2.5 text-white/95 text-[15px] sm:text-[16.5px] font-medium leading-[1.5]">
              <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-green-300 flex-shrink-0" aria-hidden="true" />
              <span>50문항 진단 리포트 무료 제공</span>
            </li>
            <li className="flex items-center gap-2.5 text-white/95 text-[15px] sm:text-[16.5px] font-medium leading-[1.5]">
              <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-green-300 flex-shrink-0" aria-hidden="true" />
              <span>심층 상세검사 및 해결책 코칭</span>
            </li>
          </ul>

          {/* User count */}
          <div
            className="mt-6 flex items-center gap-2 bg-white/15 backdrop-blur-sm px-5 py-2.5 rounded-full border border-white/25 animate-fade-in delay-500"
            aria-live="polite"
            aria-atomic="true"
          >
            <ShieldCheck className="w-4 h-4 text-green-300" aria-hidden="true" />
            <span className="text-white/95 text-[13.5px] sm:text-[14.5px] font-medium">
              현재까지{" "}
              <span className="text-white font-bold text-[15px] sm:text-[16.5px] hs-num" aria-label={`${targetCount.toLocaleString()}명`}>
                {count.toLocaleString()}
              </span>
              명이 진단을 완료했습니다
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
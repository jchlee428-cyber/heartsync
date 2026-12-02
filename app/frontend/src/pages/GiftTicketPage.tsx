import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Heart,
  Sparkles,
  Gift,
  ArrowRight,
  Share2,
  Copy,
  Check,
  Shield,
  Calendar,
  User,
  Users,
  Loader2,
  XCircle,
  FileText,
  CheckCircle2,
} from "lucide-react";
import confetti from "canvas-confetti";
import { toast } from "sonner";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import BottomNav from "@/components/BottomNav";
import { getCurrentUserKey, syncUserDataWithCloud } from "@/lib/userSync";
import { shareViaKakaoTalk } from "@/lib/kakaoShare";
import { buildCoupleCrossSummary } from "@/lib/coupleCrossAnalysis";

interface GiftTicketData {
  ticketId: string;
  orderId?: string;
  senderName: string;
  recipientName: string;
  loveLetter: string;
  planType: string;
  planName: string;
  amount: number;
  method?: string;
  createdAt: string;
  expiresAt?: string;
  status: "ACTIVE" | "CANCELLED" | "USED";
  diagnoses?: Array<{
    id: string;
    userKey?: string;
    authorName?: string;
    scores?: Record<string, number> | string;
    total_score: number;
    created_at?: string;
  }>;
}

export default function GiftTicketPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState<GiftTicketData | null>(null);
  const [myCompletedDiagId, setMyCompletedDiagId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    let cancelled = false;

    async function loadTicket() {
      setLoading(true);
      const cleanId = String(ticketId || "").trim().replace(/^order_/, "");
      let localParsed: any = null;

      // Sync logged-in user's local diagnoses to cloud first so warm container always has latest progress
      const currentUserKey = getCurrentUserKey();
      if (currentUserKey) {
        try {
          await syncUserDataWithCloud(currentUserKey);
        } catch {
          // non-blocking
        }
      }

      if (cleanId) {
        const raw =
          localStorage.getItem(`heartsync_gift_ticket_${cleanId}`) ||
          localStorage.getItem(`heartsync_gift_${cleanId}`);
        if (raw) {
          try {
            localParsed = JSON.parse(raw);
          } catch {
            // ignore
          }
        }
      }

      let serverTicket: GiftTicketData | null = null;
      if (cleanId) {
        try {
          const res = await fetch(
            `/api/user-sync?giftTicketId=${encodeURIComponent(cleanId)}`
          );
          if (res.ok) {
            const json = await res.json();
            if (json?.ticket) {
              let serverDiags: any[] = Array.isArray(json.ticket.diagnoses)
                ? [...json.ticket.diagnoses]
                : [];

              let detectedMyDiagId: string | null = null;
              if (currentUserKey) {
                const matchedByUser = serverDiags.find(
                  (sd) =>
                    sd?.userKey &&
                    String(sd.userKey).trim().toLowerCase() === currentUserKey
                );
                if (matchedByUser?.id) {
                  detectedMyDiagId = String(matchedByUser.id);
                }
              }

              // Also check this device's localStorage diagnoses completed after ticket purchase
              try {
                const ticketCreatedMs = new Date(json.ticket.createdAt || 0).getTime() || 0;
                const diagOwner = String(
                  localStorage.getItem("heartsync_diagnoses_owner") || ""
                )
                  .trim()
                  .toLowerCase();
                const ownerMatchesDevice =
                  !diagOwner ||
                  diagOwner === "guest" ||
                  (currentUserKey && diagOwner === currentUserKey);

                const localList = ownerMatchesDevice
                  ? JSON.parse(localStorage.getItem("heartsync_local_diagnoses") || "[]")
                  : [];
                if (Array.isArray(localList)) {
                  for (const d of localList) {
                    if (!d || !d.id) continue;
                    const idMatch = String(d.id).match(/^local_(\d{13})/);
                    const dMs = idMatch ? Number(idMatch[1]) : 0;
                    const isEligible =
                      String(d.gift_ticket_id || "") === cleanId ||
                      (ticketCreatedMs > 0 && dMs >= ticketCreatedMs - 60000);
                    if (isEligible) {
                      if (!detectedMyDiagId) {
                        detectedMyDiagId = String(d.id);
                      }
                      if (!serverDiags.some((sd) => String(sd.id) === String(d.id))) {
                        serverDiags.push({
                          id: String(d.id),
                          userKey: currentUserKey || "",
                          total_score: Number(d.total_score) || 0,
                          created_at: d.created_at,
                        });
                        // Attach to server in background so partner's device also sees 1/2 completed
                        fetch("/api/user-sync", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "attach_gift_diagnosis",
                            ticketId: cleanId,
                            userKey: currentUserKey || "",
                            diagnosis: d,
                          }),
                        }).catch(() => {});
                      }
                    }
                  }
                }
              } catch {
                // ignore
              }

              if (!cancelled) {
                setMyCompletedDiagId(detectedMyDiagId);
              }

              serverTicket = {
                ticketId: json.ticket.ticketId || cleanId,
                orderId: json.ticket.orderId,
                senderName:
                  json.ticket.senderName || localParsed?.senderName || "소중한 사람",
                recipientName:
                  json.ticket.recipientName || localParsed?.recipientName || "사랑하는 연인",
                loveLetter:
                  json.ticket.loveLetter ||
                  localParsed?.loveLetter ||
                  localParsed?.message ||
                  "서로의 마음과 속마음을 더 깊이 이해하고 맞춰가고 싶어서 준비했어. 함께 진단해보자! ❤️",
                planType:
                  json.ticket.planType ||
                  localParsed?.planType ||
                  localParsed?.planId ||
                  "monthly_subscription",
                planName:
                  json.ticket.planName ||
                  localParsed?.planName ||
                  "커플 듀얼 매칭 패키지 (2인)",
                amount: Number(json.ticket.amount || localParsed?.amount || 29000),
                method: json.ticket.method,
                createdAt: json.ticket.createdAt || new Date().toISOString(),
                expiresAt: json.ticket.expiresAt,
                status: json.status === "CANCELLED" ? "CANCELLED" : "ACTIVE",
                diagnoses: serverDiags.slice(-2),
              };
            }
          }
        } catch {
          // fallback to local
        }
      }

      if (cancelled) return;

      const resolved: GiftTicketData = serverTicket || {
        ticketId: cleanId || "GIFT-COUPLE",
        senderName: localParsed?.senderName || "소중한 사람",
        recipientName: localParsed?.recipientName || "사랑하는 연인",
        loveLetter:
          localParsed?.loveLetter ||
          localParsed?.message ||
          "서로의 마음과 속마음을 더 깊이 이해하고 맞춰가고 싶어서 준비했어. 함께 진단해보자! ❤️",
        planType: localParsed?.planType || localParsed?.planId || "monthly_subscription",
        planName: localParsed?.planName || "커플 듀얼 매칭 패키지 (2인)",
        amount: Number(localParsed?.amount || 29000),
        createdAt: localParsed?.createdAt || new Date().toISOString(),
        status: "ACTIVE",
        diagnoses: [],
      };

      setTicket(resolved);
      setLoading(false);

      if (resolved.status === "ACTIVE") {
        try {
          confetti({
            particleCount: 35,
            spread: 70,
            origin: { y: 0.6 },
            colors: ["#ec4899", "#f43f5e", "#fda4af", "#f472b6"],
          });
        } catch {
          // ignore
        }
      }
    }

    void loadTicket();
    return () => {
      cancelled = true;
    };
  }, [ticketId]);

  const formatKorDate = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  };

  const handleShareToPartner = async () => {
    if (!ticket) return;
    const shareUrl = `${window.location.origin}/gift/${ticket.ticketId}`;
    await shareViaKakaoTalk({
      title: `🎁 [HeartSync] ${ticket.planName} 선물 도착`,
      description: `"${ticket.loveLetter}" — 링크를 열어 무료로 2인 커플 정밀 진단을 시작해보세요!`,
      url: shareUrl,
      buttonTitle: "선물 티켓 열고 진단하기",
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleClaimAndStartDiagnosis = async () => {
    if (!ticket || ticket.status === "CANCELLED") {
      toast.error("취소된 선물 티켓은 사용할 수 없습니다.");
      return;
    }

    setClaiming(true);
    try {
      const userKey = getCurrentUserKey() || "";
      const expiresAt =
        ticket.expiresAt ||
        new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

      let activatedPlan: any = {
        plan_type: ticket.planType || "monthly_subscription",
        plan_name: `[선물 이용권] ${ticket.planName}`,
        analyses_remaining: 2,
        is_active: true,
        expires_at: expiresAt,
        status: "paid",
        payment_method: "선물 티켓",
        paid_at: ticket.createdAt,
        gift_ticket_id: ticket.ticketId,
      };

      try {
        const res = await fetch("/api/user-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "claim_gift_ticket",
            ticketId: ticket.ticketId,
            userKey,
          }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.status === "CANCELLED") {
            toast.error("결제가 취소된 티켓입니다.");
            setTicket({ ...ticket, status: "CANCELLED" });
            setClaiming(false);
            return;
          }
          if (json?.activePlan) {
            activatedPlan = json.activePlan;
          }
        }
      } catch {
        // Keep local activation fallback
      }

      // Activate on this mobile browser immediately (works with or without login)
      localStorage.setItem("heartsync_claimed_gift_ticket", ticket.ticketId);
      localStorage.setItem("heartsync_active_plan", JSON.stringify(activatedPlan));
      localStorage.setItem("heartsync_active_test_plan", activatedPlan.plan_type);
      localStorage.setItem("heartsync_test_paid", "true");
      if (userKey) {
        localStorage.setItem("heartsync_orders_owner", userKey);
        void syncUserDataWithCloud(userKey);
      }

      toast.success("선물 이용권이 이 기기에 등록되었습니다! 🎉", {
        description: "50문항 진단을 완료하시면 유료 심층 리포트와 PDF가 즉시 열립니다.",
      });

      const params = new URLSearchParams({
        invite_from: ticket.senderName,
        partner_name: ticket.recipientName,
        gift_ticket: ticket.ticketId,
        type: "couple_match",
      });
      navigate(`/diagnosis?${params.toString()}`);
    } finally {
      setClaiming(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-rose-50 via-pink-50/50 to-white flex items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="w-10 h-10 text-pink-500 animate-spin mx-auto" />
          <p className="text-sm font-semibold text-gray-600">
            선물 티켓 결제 정보를 확인하고 있습니다...
          </p>
        </div>
      </div>
    );
  }

  if (!ticket) return null;

  const completedCount = ticket.diagnoses?.length || 0;

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-50 via-pink-50/50 to-white pb-28">
      <Header />

      <main className="max-w-md mx-auto px-5 pt-20">
        {/* Celebration Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-pink-100 text-pink-700 text-xs font-black mb-3 shadow-xs">
            <Gift className="w-3.5 h-3.5 text-pink-600 animate-bounce" />
            2인 커플 듀얼 매칭 모바일 선물권
          </div>
          <h1 className="text-2xl font-black text-gray-900 tracking-tight leading-snug">
            두 사람을 위한 특별한
            <br />
            <span className="text-pink-600">관계 정밀 진단 티켓</span>이 준비되었습니다
          </h1>
          <p className="text-xs text-gray-500 mt-2 leading-relaxed">
            <strong>보낸 분</strong>과 <strong>받는 연인</strong> 두 분 모두 각자의 휴대폰에서 이 페이지를 열어 무료로 진단하실 수 있습니다.
          </p>
        </div>

        {/* ── Romantic Ticket Card ── */}
        <div className="relative bg-white rounded-3xl shadow-xl border-2 border-pink-200 overflow-hidden mb-6">
          {/* Top Banner Ribbon */}
          <div className="bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 text-white p-4 text-center relative">
            <div className="flex items-center justify-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span className="text-xs font-black tracking-wider uppercase">
                HEARTSYNC VIP COUPLE PASS (2인권)
              </span>
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <p className="text-lg font-black mt-0.5">{ticket.planName}</p>
          </div>

          <div className="p-6 space-y-5">
            {/* Love Letter Section */}
            <div className="relative bg-gradient-to-br from-pink-50/60 to-rose-50/60 rounded-2xl p-5 border border-pink-100">
              <div className="flex items-center gap-2 mb-2.5">
                <span className="text-base">💌</span>
                <span className="text-xs font-black text-pink-700 tracking-wider">
                  FROM. {ticket.senderName}
                </span>
              </div>
              <p className="text-sm text-gray-800 leading-relaxed font-medium whitespace-pre-wrap">
                "{ticket.loveLetter}"
              </p>
              <div className="text-right mt-3 text-[11px] text-pink-500 font-bold">
                TO. {ticket.recipientName}
              </div>
            </div>

            {/* Couple Participation Status Banner */}
            <div className="bg-purple-50/80 border border-purple-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center flex-shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-purple-950">
                    커플 2인 진단 참여 현황 ({Math.min(completedCount, 2)} / 2명 완료)
                  </p>
                  <p className="text-[11px] text-purple-700 mt-0.5">
                    {completedCount >= 2
                      ? "두 분 모두 진단 완료! 아래 AI 커플 교차 해석이 완성되었습니다."
                      : completedCount === 1
                      ? "1명 진단 완료! 나머지 한 분만 완료하면 AI 커플 교차 해석이 완성됩니다."
                      : "두 분 모두 아래 버튼을 눌러 각자 50문항 진단을 시작하세요."}
                  </p>
                </div>
              </div>
            </div>

            {completedCount >= 2 && ticket.diagnoses && ticket.diagnoses.length >= 2 && (() => {
              const firstD = ticket.diagnoses[0];
              const secondD = ticket.diagnoses[1];
              const cross = buildCoupleCrossSummary(
                firstD.scores,
                firstD.total_score,
                secondD.scores,
                secondD.total_score,
                firstD.authorName || ticket.senderName || "파트너 A",
                secondD.authorName || ticket.recipientName || "파트너 B"
              );
              return (
                <div className="bg-gradient-to-br from-purple-50 via-pink-50/70 to-rose-50 rounded-2xl p-4 border border-purple-200 space-y-3 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-purple-700 bg-white px-2.5 py-0.5 rounded-full border border-purple-200">
                      🤖 AI 커플 시선 교차 해석 · 싱크로율 {cross.synchroRate}%
                    </span>
                    <span className="text-[11px] font-extrabold text-gray-700">
                      {firstD.total_score}점 vs {secondD.total_score}점
                    </span>
                  </div>
                  <p className="text-xs font-extrabold text-gray-900 leading-snug">
                    {cross.headline}
                  </p>
                  <ul className="space-y-1.5 text-[11px] text-gray-700 leading-relaxed">
                    {cross.threeLineGuide.map((line, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="font-black text-pink-600 flex-shrink-0">
                          {i + 1}.
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="bg-white/90 rounded-xl p-3 border border-pink-100">
                    <p className="text-[10px] font-extrabold text-pink-600 mb-1">
                      💬 오늘 저녁 바로 건네는 맞춤 대화 한마디
                    </p>
                    <p className="text-xs font-bold text-gray-800 italic">
                      "{cross.dinnerScript}"
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Ticket Info Details */}
            <div className="bg-gray-50/80 rounded-2xl p-4 space-y-2.5 text-xs text-gray-600 border border-gray-100">
              <div className="flex justify-between items-center">
                <span className="flex items-center gap-1.5 text-gray-400 font-medium">
                  <User className="w-3.5 h-3.5" />
                  결제 금액
                </span>
                <span className="font-extrabold text-pink-600">
                  ₩{Number(ticket.amount || 29000).toLocaleString()} ({ticket.method || "결제완료"})
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="flex items-center gap-1.5 text-gray-400 font-medium">
                  <Calendar className="w-3.5 h-3.5" />
                  결제 일자
                </span>
                <span className="font-medium text-gray-700">
                  {formatKorDate(ticket.createdAt)}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="flex items-center gap-1.5 text-gray-400 font-medium">
                  <Shield className="w-3.5 h-3.5 text-emerald-500" />
                  티켓 상태
                </span>
                {ticket.status === "CANCELLED" ? (
                  <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-black text-[10px] inline-flex items-center gap-1">
                    <XCircle className="w-3 h-3" /> 결제 취소됨
                  </span>
                ) : completedCount >= 2 ? (
                  <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-black text-[10px]">
                    2인 진단 모두 완료
                  </span>
                ) : completedCount === 1 ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-black text-[10px]">
                    전액 결제 완료 (1회 완료 · 연인 1회 남음)
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-black text-[10px]">
                    전액 결제 완료 (2인 무료 사용 가능)
                  </span>
                )}
              </div>
              <div className="pt-2 border-t border-gray-200/60 flex justify-between items-center text-[11px]">
                <span className="text-gray-400">티켓 번호</span>
                <span className="font-mono text-gray-600">{ticket.ticketId}</span>
              </div>
            </div>

            {/* Action CTA Buttons */}
            <div className="pt-1 space-y-2.5">
              {completedCount >= 2 ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetId =
                      myCompletedDiagId ||
                      ticket.diagnoses?.[ticket.diagnoses.length - 1]?.id;
                    if (targetId) {
                      navigate(`/result/${targetId}`);
                    } else {
                      navigate("/my");
                    }
                  }}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-purple-600 via-pink-600 to-rose-600 hover:from-purple-700 hover:to-rose-700 text-white font-black text-base shadow-lg shadow-purple-200 active:scale-98 transition-all flex items-center justify-center gap-2 group"
                >
                  <Users className="w-5 h-5" />
                  <span>두 사람의 시선 차이 비교 리포트 보기</span>
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
              ) : myCompletedDiagId ? (
                <>
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-xs text-emerald-800 font-bold flex items-center justify-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>이 휴대폰의 무료 진단(1회)이 완료되었습니다!</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleShareToPartner}
                    className="w-full py-4 rounded-2xl bg-[#FEE500] hover:bg-[#FDD835] text-[#381E1F] font-black text-sm flex items-center justify-center gap-2 transition-colors shadow-md"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>선물 티켓 링크 복사됨! (카톡에 붙여넣기)</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>연인 휴대폰으로 이 선물 티켓 보내기</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/result/${myCompletedDiagId}`)}
                    className="w-full py-3.5 rounded-2xl bg-white border-2 border-pink-200 hover:bg-pink-50 text-pink-700 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <FileText className="w-4 h-4" />
                    <span>완료한 내 진단 결과 · 리포트 보기</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={claiming || ticket.status === "CANCELLED"}
                    onClick={handleClaimAndStartDiagnosis}
                    className="w-full py-4 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-pink-600 hover:from-pink-600 hover:to-rose-700 disabled:bg-gray-300 text-white font-black text-base shadow-lg shadow-pink-200 active:scale-98 transition-all flex items-center justify-center gap-2 group"
                  >
                    {claiming ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>이용권 등록 중...</span>
                      </>
                    ) : (
                      <>
                        <Heart className="w-5 h-5 fill-current" />
                        <span>이 휴대폰에 등록하고 무료 진단 시작</span>
                        <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleShareToPartner}
                    className="w-full py-3.5 rounded-2xl bg-[#FEE500] hover:bg-[#FDD835] text-[#381E1F] font-extrabold text-sm flex items-center justify-center gap-2 transition-colors shadow-xs"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-700" />
                        <span>선물 티켓 링크 복사됨! (카톡에 붙여넣기)</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>연인 휴대폰으로 이 선물 티켓 보내기</span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <Footer className="pb-16 mt-8" />
      </main>
      <BottomNav />
    </div>
  );
}

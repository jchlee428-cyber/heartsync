import crypto from "crypto";
import fs from "fs";

const TMP_SYNC_FILE = "/tmp/heartsync_user_sync.json";
const TOSS_API_BASE = "https://api.tosspayments.com/v1";

const SUPABASE_URL = String(
  process.env.SUPABASE_URL || "https://qxkpjbcuxltacbrlwrzh.supabase.co"
)
  .trim()
  .replace(/\/+$/, "");

const SUPABASE_ANON_KEY = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF4a3BqYmN1eGx0YWNicmx3cnpoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2MjQ4OTAsImV4cCI6MjExMTIwMDg5MH0.LhwAbrPGvnV4LwzVqGzT66UK0In1rkbNGFUUpou_o9U"
).trim();

function deriveSupabaseRpcToken() {
  if (process.env.SUPABASE_RPC_TOKEN) {
    return String(process.env.SUPABASE_RPC_TOKEN).trim();
  }
  const secret = String(
    process.env.SOLAPI_API_SECRET ||
      process.env.TOSS_SECRET_KEY ||
      process.env.VITE_TOSS_SECRET_KEY ||
      process.env.TOSS_LIVE_SECRET_KEY ||
      ""
  )
    .trim()
    .replace(/^['"]|['"]$/g, "");
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret)
    .update("heartsync_supabase_rpc_v1")
    .digest("hex");
}

async function callSupabaseRpc(fnName, params = {}) {
  const rpcToken = deriveSupabaseRpcToken();
  if (
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    (!rpcToken && !process.env.SUPABASE_SERVICE_ROLE_KEY)
  ) {
    return { ok: false, data: null };
  }
  try {
    const resp = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fnName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        ...(rpcToken ? { "x-hs-rpc-token": rpcToken } : {}),
      },
      body: JSON.stringify({ p_token: rpcToken, ...params }),
    });
    if (!resp.ok) return { ok: false, data: null };
    const data = await resp.json().catch(() => null);
    return { ok: true, data };
  } catch {
    return { ok: false, data: null };
  }
}

const PLAN_META = {
  single_analysis: { name: "개인 정밀 분석 (1회권)", basePrice: 19900, days: 30, analyses: 1, tier: 1 },
  monthly_subscription: { name: "커플 듀얼 매칭 패키지 (2인)", basePrice: 29000, days: 60, analyses: 2, tier: 2 },
  couple_dual: { name: "커플 듀얼 매칭 패키지 (2인)", basePrice: 29000, days: 60, analyses: 2, tier: 2 },
  couple_premium: { name: "30일 관계 개선 올케어 패스", basePrice: 49000, days: 30, analyses: 999, tier: 3 },
  all_care_pass: { name: "30일 관계 개선 올케어 패스", basePrice: 49000, days: 30, analyses: 999, tier: 3 },
};

const LEGACY_SHARED_USER_KEYS = new Set([
  "anonymous_default",
  "kakao_member@heartsync.kr",
  "naver_member@heartsync.kr",
  "google_member@heartsync.kr",
  "usr_kakao_sync",
  "usr_naver_sync",
  "usr_google_sync",
  "demo@heartsync.co.kr",
  "jimin@heartsync.co.kr",
  "minjun@heartsync.co.kr",
]);

const OWNER_RESTORED_DIAGNOSES = [
  {
    "id": "local_1796105405764",
    "answers": "{\"1\":3,\"2\":3,\"3\":4,\"4\":4,\"5\":4,\"6\":4,\"7\":4,\"8\":4,\"9\":4,\"10\":4,\"11\":4,\"12\":3,\"13\":1,\"14\":1,\"15\":1,\"16\":2,\"17\":2,\"18\":2,\"19\":1,\"20\":2,\"21\":1,\"22\":2,\"23\":3,\"24\":4,\"25\":4,\"26\":4,\"27\":4,\"28\":1,\"29\":2,\"30\":2,\"31\":4,\"32\":3,\"33\":1,\"34\":3,\"35\":3,\"36\":3,\"37\":2,\"38\":2,\"39\":3,\"40\":3,\"41\":2,\"42\":2,\"43\":2,\"44\":2,\"45\":2,\"46\":2,\"47\":2,\"48\":2,\"49\":2,\"50\":4}",
    "scores": "{\"conflict\":22,\"intimacy\":19,\"trust\":37,\"values\":29,\"physical\":28}",
    "total_score": 135,
    "ai_report": "### 📊 종합 진단 결과\n현재 귀하의 관계는 위험 등급에 해당하며, 총점 135/250으로 전반적인 관계 상태에 개선이 필요한 상황입니다. 특히 정서적 친밀감이 낮아 관계의 근본적인 연결성이 부족한 것으로 보이며, 갈등 관리 측면에서도 부정적인 요소가 두드러집니다. 그러나 신뢰/애착 영역에서는 상대적으로 양호한 점수를 기록하고 있어, 이를 바탕으로 한 긍정적인 변화를 기대할 수 있습니다. 귀하의 주된 애착 역동은 경미한 회피형 경향으로, 이는 관계의 깊은 소통에 영향을 미칠 수 있는 요소입니다.\n\n### ⚡ 갈등 관리 분석 (22/50)\n**강점:** 귀하의 갈등 관리 능력에서 긍정적인 측면은 갈등 상황에 대한 인식이 있으며, 이로 인해 문제를 인식하고 해결하기 위한 노력을 할 수 있다는 것입니다.\n**개선점:** 그러나 비난, 경멸, 방어, 담쌓기·감정 억압, 회복 시도 실패 등의 갈등 독소가 활성화되어 있으며, 이는 갈등 상황에서 상대방의 말을 경청하기보다는 자신의 입장을 방어하는 경향이 있다는 것을 보여줍니다. 이는 대화의 흐름을 방해하고 신뢰를 약화시킬 수 있습니다.\n**실천 전략:** 1) 가트맨의 '부드러운 시작(Soft Start-up)' 기법을 활용하여 갈등 상황에서 부드럽고 긍정적인 언어로 대화를 시작해보세요. 2) 갈등 발생 시 '회복 시도(Repair Attempt)'를 통해 상대방에게 사과하거나 감정을 표현하며 대화를 이어나가도록 하세요. 3) 비난 대신 요청하기 기법을 통해 상대방의 행동에 대한 불만을 직접적으로 표현하기보다는 원하는 행동을 요청하는 방식으로 대화를 시도해보세요.\n\n### 💕 정서적 친밀감 분석 (19/50)\n**강점:** 귀하의 관계에서 상대방의 스트레스 요인에 대한 인식이 있다는 점은 긍정적으로 평가할 수 있습니다. 이는 기본적인 이해와 소통이 이루어지고 있음을 나타냅니다.\n**개선점:** 그러나 정서적 친밀감 문항에서 귀하가 느끼는 문제는 상대방과의 꿈과 목표에 대한 지지 부족, 의도적인 친밀감 결여, 취약성 공유의 부재 등으로 나타났습니다. 이는 서로에 대한 깊은 이해와 감정적 연결이 부족함을 의미합니다.\n**실천 전략:** 1) '사랑의 지도(Love Map)'를 업데이트하기 위해 서로의 꿈과 목표를 정기적으로 나누는 시간을 가져보세요. 2) '감정 은행 계좌'에 입금하기 위해 작은 배려나 긍정적인 피드백을 자주 주고받는 습관을 만들어보세요. 3) 브레네 브라운의 '취약성 공유'를 실천하여, 자신의 약점을 솔직하게 털어놓고 상대방과의 관계에서 더 깊은 연결을 시도해보세요.\n\n### 🤝 신뢰/애착 분석 (37/50)\n**강점:** 신뢰/애착 영역에서의 점수는 양호하며, 서로에 대한 신뢰와 관계의 투명성이 잘 유지되고 있음을 나타냅니다. 이는 관계의 안정성을 높이는 중요한 요소입니다.\n**개선점:** 그러나 경미한 회피형 애착 경향이 나타나며, 이는 상대방과의 정서적 연결을 강화하는 데 방해가 될 수 있습니다. 특히 불안형 애착 지수가 낮은 반면 회피형 애착 지수가 상대적으로 높아, 상대방과의 거리감을 느끼는 경향이 존재합니다.\n**실천 전략:** 1) 애착 안정화 전략으로 서로의 필요와 감정을 솔직하게 표현하는 대화를 정기적으로 시도해보세요. 2) 볼비의 '안전 기지(Secure Base)' 개념을 활용하여 서로에게 안정감을 주는 행동을 실천해보세요. 3) 신뢰 회복을 위해 일관성 있는 행동을 유지하고, 약속한 사항은 반드시 지키는 습관을 기르세요.\n\n### 🌟 가치관 분석 (29/50)\n**강점:** 귀하의 관계에서 가치관에 대한 논의가 이루어지고 있으며, 기본적인 이해는 존재한다고 볼 수 있습니다.\n**개선점:** 그러나 가치관 문항에서는 양가 가족에 대한 태도와 같은 문제로 갈등이 발생하고 있으며, 이는 영원한 문제로 분류될 가능성이 높습니다. 이러한 문제는 반복적으로 갈등을 일으킬 수 있습니다.\n**실천 전략:** 1) 가트맨의 '꿈 속의 꿈(Dreams Within Conflict)' 대화법을 활용하여 서로의 가치관과 꿈을 공유하는 시간을 가지세요. 2) 공유 의미 체계를 구축하기 위해 서로의 가치관에 대해 열린 마음으로 대화를 나누고, 이해를 깊이는 노력을 해보세요.\n\n### 🔥 신체적 만족도 분석 (28/50)\n**강점:** 신체적 만족도는 상대적으로 양호한 편이며, 기본적인 신체적 연결이 이루어지고 있음을 나타냅니다.\n**개선점:** 그러나 성적 소통과 비성적 스킨십의 부족이 눈에 띄며, 이는 두 사람 간의 정서적 연결을 약화시킬 수 있습니다.\n**실천 전략:** 1) 성적 소통을 향상시키기 위해 서로의 욕구와 기대에 대해 솔직하게 대화하는 시간을 가져보세요. 2) 일상적인 스킨십을 늘리기 위해 손을 잡거나 포옹하는 등의 작은 행동을 자주 시도해보세요. 3) 정서적 연결을 강화하기 위해 함께하는 활동 후 대화를 통해 서로의 기분을 나누는 습관을 기르세요.\n\n### 🎯 핵심 위험 요소 TOP 3\n1. **정서적 친밀감 부족**: 상대방의 꿈과 목표에 대한 지지 부족, 이는 서로 간의 깊은 이해와 연결을 방해하며, 장기적으로 관계의 고립감을 초래할 수 있습니다.\n2. **갈등 관리의 부재**: 비난, 경멸, 방어 등의 갈등 독소가 활성화되어 있어, 이는 반복적인 갈등을 초래하고 관계의 신뢰를 손상시킬 위험이 큽니다.\n3. **회복 시도 실패**: 화해 시도를 할 때 상대방의 수용이 부족하다는 인식은 갈등 해결을 더욱 어렵게 하며, 관계의 단절을 초래할 수 있습니다.\n\n### 💡 30일 맞춤 개선 플랜\n- **1주차:** 정서적 친밀감 증진을 위해 매일 저녁 서로의 하루를 묻고, 긍정적인 피드백을 주고받는 시간을 가지세요.\n- **2주차:** 갈등 관리 개선을 위해 매주 한 번 갈등 상황을 되짚어 보며, '부드러운 시작' 기법을 적용해 보세요.\n- **3주차:** 신뢰/애착 회복을 위해 서로의 약속을 지키고, 매일 작은 배려를 실천하는 습관을 기르세요.\n- **4주차:** 관계 전반을 점검하며, 각 영역에서 느낀 변화를 서로에게 공유하고 지속 가능한 습관으로 자리 잡도록 노력하세요.\n\n### 🌈 전문가 코멘트\n변화의 가능성은 항상 존재하며, 작은 노력들이 쌓여 큰 변화를 만들어낼 수 있습니다. 서로에 대한 이해와 소통을 통해 관계의 질을 개선해 나가길 바랍니다. 필요하다면 전문 상담을 통해 더 깊은 지원을 받는 것도 좋은 방법입니다. 여러분의 관계가 더욱 풍요롭고 행복해지길 응원합니다!",
    "created_at": "2026-12-01 06:10:05"
  },
  {
    "id": "local_1795767383372",
    "answers": "{\"1\":3,\"2\":1,\"3\":1,\"4\":1,\"5\":1,\"6\":1,\"7\":1,\"8\":1,\"9\":1,\"10\":5,\"11\":3,\"12\":4,\"13\":3,\"14\":4,\"15\":4,\"16\":3,\"17\":4,\"18\":4,\"19\":4,\"20\":4,\"21\":4,\"22\":4,\"23\":5,\"24\":4,\"25\":4,\"26\":3,\"27\":3,\"28\":4,\"29\":3,\"30\":3,\"31\":4,\"32\":3,\"33\":3,\"34\":4,\"35\":3,\"36\":4,\"37\":3,\"38\":4,\"39\":3,\"40\":4,\"41\":4,\"42\":4,\"43\":3,\"44\":4,\"45\":4,\"46\":4,\"47\":4,\"48\":5,\"49\":4,\"50\":4}",
    "scores": "{\"conflict\":44,\"intimacy\":37,\"trust\":29,\"values\":33,\"physical\":30}",
    "total_score": 173,
    "ai_report": "### 📊 종합 진단 결과\n현재 귀하의 관계는 주의가 필요한 상태로 평가되었습니다. 총점 173점으로, 갈등 관리에서는 높은 점수를 기록했으나, 신뢰와 애착 부분에서 상대적으로 낮은 점수를 보였습니다. 특히, 불안형 애착이 두드러지며, 이는 상호 신뢰에 부정적인 영향을 미칠 수 있습니다. 전반적으로 정서적 친밀감과 신체적 만족도가 낮아 보이며, 이는 관계의 질에 영향을 줄 수 있는 요소들로 작용하고 있습니다.\n\n### ⚡ 갈등 관리 분석 (44/50)\n**강점:** 갈등 관리 점수가 44점으로 양호한 수준이며, 이는 귀하가 갈등 상황에서 효과적으로 대처할 수 있는 능력을 가지고 있음을 나타냅니다. \n\n**개선점:** 그러나, \"갈등 해결 시스템 부재\" 항목에서 낮은 응답을 한 것은 명확한 갈등 해결 방식이 부족하다는 것을 의미합니다. 이는 갈등 발생 시 감정이 격해질 수 있고, 해결이 지연될 위험이 있습니다.\n\n**실천 전략:** 가트맨의 '부드러운 시작(Soft Start-up)' 기법을 활용해 갈등을 제기할 때 상대방을 비난하기보다는 자신의 감정을 표현하는 방식으로 접근하세요. 또한, 갈등 해결 후 서로의 감정을 돌보는 '회복 시도(Repair Attempt)'를 실천하며, 비난보다는 요청하기를 통해 상대방의 협조를 유도할 수 있습니다.\n\n### 💕 정서적 친밀감 분석 (37/50)\n**강점:** 정서적 친밀감이 37점으로 양호한 상태이며, 이는 상호 간의 감정적 유대가 잘 형성되어 있음을 의미합니다.\n\n**개선점:** 그러나, 정서적 친밀감에 대한 만족도는 여전히 개선이 필요합니다. 특히, 감정 공유가 부족할 수 있는 환경이 조성되어 있어, 상대방의 감정이나 필요를 이해하는 데 어려움을 겪을 수 있습니다.\n\n**실천 전략:** '사랑의 지도(Love Map)'를 업데이트하기 위해 서로에 대한 일상적인 질문을 나누며, 상대의 세계를 이해하려는 노력을 기울이세요. '감정 은행 계좌' 개념을 활용해 긍정적인 상호작용을 늘려보세요. 또한, 브레네 브라운의 '취약성 공유' 기법을 통해 서로의 불안이나 두려움을 솔직하게 나누는 시간을 가져보세요.\n\n### 🤝 신뢰/애착 분석 (29/50)\n**강점:** 신뢰와 애착 점수는 29점으로 상대적으로 낮지만, 안전기지 확신도가 4로 나타나 긍정적인 신뢰 기반이 존재함을 보여줍니다.\n\n**개선점:** 불안형 애착이 두드러지며, 특히 연락 불안과 유기 불안이 상존하고 있습니다. 이는 상대방에 대한 지나친 의존이나 불안감으로 이어질 수 있습니다.\n\n**실천 전략:** 애착 안정화를 위해 상대방에게 감정적으로 의지할 수 있는 환경을 조성하는 것이 중요합니다. 볼비의 '안전 기지(Secure Base)' 개념을 바탕으로 상대방에게 안정감을 줄 수 있는 행동을 실천하세요. 일관성 있는 행동 패턴을 통해 신뢰를 회복하고, 상대방에게 자신의 감정을 솔직하게 표현하는 연습을 해보세요.\n\n### 🌟 가치관 분석 (33/50)\n**강점:** 가치관 점수는 33점으로 양호하며, 상호 간의 가치관이 어느 정도 일치하고 있음을 나타냅니다.\n\n**개선점:** 그러나, 커리어 지지 부족과 같은 특정 가치관 항목에서 낮은 점수를 기록하면서 영원한 문제가 존재할 가능성이 있습니다. 이는 장기적으로 갈등의 원인이 될 수 있습니다.\n\n**실천 전략:** 가트맨의 '꿈 속의 꿈(Dreams Within Conflict)' 대화법을 통해 각자의 커리어 목표와 꿈을 공유하는 시간을 마련하세요. 이를 통해 서로의 가치를 이해하고, 공유 의미 체계를 구축하는 것이 중요합니다.\n\n### 🔥 신체적 만족도 분석 (30/50)\n**강점:** 신체적 만족도가 30점으로 나타났으며, 이는 관계 내 성적 요소가 여전히 중요하다는 것을 의미합니다.\n\n**개선점:** 그러나, 성적 소통이 부족하고 성적 거부 패턴이 나타나는 것은 관계의 질에 부정적인 영향을 미칠 수 있습니다. 특히, 스킨십 회피와 성적 문제의 파급 효과가 커질 수 있습니다.\n\n**실천 전략:** 성적 소통 향상법으로는 서로의 성적 욕구를 솔직하게 나누고, 정기적인 대화를 통해 기대와 우려를 공유하는 것이 중요합니다. 일상적인 스킨십을 늘리는 방법으로는 서로의 손을 잡거나 포옹하는 작은 행동을 실천해보세요. 정서적 연결 강화를 위해 주기적으로 데이트 나이트를 계획하는 것도 좋은 방법입니다.\n\n### 🎯 핵심 위험 요소 TOP 3\n1. **신뢰/애착 - 연락 불안:** 상대방의 연락이 끊길 경우 불안감을 느끼는 것은 관계에 긴장을 초래할 수 있으며, 신뢰를 약화시킬 수 있습니다.\n2. **신뢰/애착 - 유기 불안:** 상대방이 언제든지 떠날 수 있다는 불안감은 관계의 안정성을 해칠 수 있습니다.\n3. **신체적 만족 - 성적 거부 패턴:** 성관계를 거부하는 패턴이 지속될 경우, 관계의 정서적 친밀감도 약화될 수 있습니다.\n\n### 💡 30일 맞춤 개선 플랜\n- **1주차:** '사랑의 지도' 업데이트 - 매일 서로에 대한 질문을 나누기.\n- **2주차:** 커리어 지지 강화 - 상대방의 커리어 목표를 이해하고 지지하는 대화 진행하기.\n- **3주차:** 성적 소통 향상 - 매주 한 번 성적 욕구에 대해 솔직하게 이야기하기.\n- **4주차:** 전체 점검 - 각 영역에서의 변화와 성과를 돌아보고 지속 가능한 습관으로 자리 잡기.\n\n### 🌈 전문가 코멘트\n관계의 발전 가능성이 충분히 존재합니다. 서로의 애착 스타일을 이해하고, 커뮤니케이션 방식을 개선하는 노력을 기울인다면, 더욱 건강한 관계로 나아갈 수 있습니다. 필요시 전문 상담사와의 상담을 통해 더 깊이 있는 지원을 받는 것도 좋은 방법입니다. 당신의 관계가 더욱 깊고 의미 있게 발전하길 바랍니다.",
    "created_at": "2026-11-27 08:16:23"
  }
];

let memoryStore = {
  users: {},
  diagnosesById: {},
  giftTicketsById: {},
  ownerUserKey: "",
  ownerDeletedIds: [],
};

function seedStaticDiagnosesMap() {
  const ownerDel = new Set((memoryStore.ownerDeletedIds || []).map(String));
  for (const d of OWNER_RESTORED_DIAGNOSES) {
    if (d && d.id && !ownerDel.has(String(d.id)) && !memoryStore.diagnosesById[String(d.id)]) {
      memoryStore.diagnosesById[String(d.id)] = d;
    }
  }
}

function loadStore() {
  try {
    if (fs.existsSync(TMP_SYNC_FILE)) {
      const raw = fs.readFileSync(TMP_SYNC_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        memoryStore.users = { ...(parsed.users || {}), ...memoryStore.users };
        memoryStore.diagnosesById = {
          ...(parsed.diagnosesById || {}),
          ...memoryStore.diagnosesById,
        };
        memoryStore.giftTicketsById = {
          ...(parsed.giftTicketsById || {}),
          ...memoryStore.giftTicketsById,
        };
        if (parsed.ownerUserKey && !memoryStore.ownerUserKey) {
          memoryStore.ownerUserKey = String(parsed.ownerUserKey);
        }
        if (Array.isArray(parsed.ownerDeletedIds)) {
          memoryStore.ownerDeletedIds = Array.from(
            new Set([...(parsed.ownerDeletedIds || []), ...(memoryStore.ownerDeletedIds || [])].map(String))
          );
        }
      }
    }
  } catch {
    // Ignore /tmp read error
  }
  seedStaticDiagnosesMap();
}

function isLegacySharedKey(rawKey) {
  const cleaned = String(rawKey || "")
    .trim()
    .toLowerCase();
  return !cleaned || LEGACY_SHARED_USER_KEYS.has(cleaned);
}

function checkAndBindVerifiedOwner(userKey, userName, buyerPhone) {
  const uk = normalizeUserKey(userKey);
  if (isLegacySharedKey(uk)) return false;

  if (memoryStore.ownerUserKey && uk === memoryStore.ownerUserKey) {
    return true;
  }

  const nameStr = String(userName || "").trim();
  const phoneDigits = String(buyerPhone || "").replace(/\D/g, "");
  const matchesOwnerSignal =
    uk === "vikin@daum.net" ||
    nameStr.includes("종철") ||
    phoneDigits === "01022526825";

  if (matchesOwnerSignal) {
    memoryStore.ownerUserKey = uk;
    return true;
  }
  return false;
}

function restoreOwnerDiagnosesIntoBucket(bucket) {
  const ownerDel = new Set((memoryStore.ownerDeletedIds || []).map(String));
  const restoredIds = [];
  const cleanDeleted = (bucket.deletedDiagnosisIds || []).filter((id) => {
    const s = String(id);
    const isRestorable = OWNER_RESTORED_DIAGNOSES.some((od) => String(od.id) === s) && !ownerDel.has(s);
    return !isRestorable;
  });
  bucket.deletedDiagnosisIds = cleanDeleted;

  const restorableItems = [];
  for (const od of OWNER_RESTORED_DIAGNOSES) {
    const idStr = String(od.id);
    if (!ownerDel.has(idStr)) {
      restorableItems.push(od);
      restoredIds.push(idStr);
      memoryStore.diagnosesById[idStr] = od;
    }
  }

  if (restorableItems.length > 0) {
    bucket.diagnoses = mergeDiagnoses(
      bucket.diagnoses || [],
      restorableItems,
      new Set(cleanDeleted.map(String))
    );
  }
  return restoredIds;
}

function saveStore() {
  try {
    fs.writeFileSync(TMP_SYNC_FILE, JSON.stringify(memoryStore), "utf8");
  } catch {
    // Ignore /tmp write error
  }
}

function normalizeUserKey(rawKey) {
  const cleaned = String(rawKey || "")
    .trim()
    .toLowerCase();
  return cleaned || "anonymous_default";
}

function ensureUserBucket(userKey) {
  if (!memoryStore.users[userKey]) {
    memoryStore.users[userKey] = {
      diagnoses: [],
      orders: [],
      activePlan: null,
      deletedDiagnosisIds: [],
      updatedAt: new Date().toISOString(),
    };
  }
  return memoryStore.users[userKey];
}

function hydrateOwnerMetaFromDb(ownerMeta) {
  if (!ownerMeta || typeof ownerMeta !== "object") return;
  if (ownerMeta.ownerUserKey && !memoryStore.ownerUserKey) {
    memoryStore.ownerUserKey = String(ownerMeta.ownerUserKey);
  }
  if (Array.isArray(ownerMeta.ownerDeletedIds)) {
    memoryStore.ownerDeletedIds = Array.from(
      new Set(
        [
          ...(ownerMeta.ownerDeletedIds || []),
          ...(memoryStore.ownerDeletedIds || []),
        ].map(String)
      )
    );
  }
  seedStaticDiagnosesMap();
}

async function loadUserStateFromDb(userKey) {
  if (!userKey || isLegacySharedKey(userKey)) return false;
  const rpc = await callSupabaseRpc("hs_get_user_state", {
    p_user_key: userKey,
  });
  if (!rpc.ok || !rpc.data) return false;

  hydrateOwnerMetaFromDb(rpc.data.ownerMeta);

  const bucket = ensureUserBucket(userKey);
  const dbUser = rpc.data.user;
  if (dbUser && typeof dbUser === "object") {
    const dbDeleted = Array.isArray(dbUser.deletedDiagnosisIds)
      ? dbUser.deletedDiagnosisIds.map(String)
      : [];
    bucket.deletedDiagnosisIds = Array.from(
      new Set([...(bucket.deletedDiagnosisIds || []).map(String), ...dbDeleted])
    ).slice(-300);

    bucket.orders = mergeOrders(
      Array.isArray(dbUser.orders) ? dbUser.orders : [],
      bucket.orders || []
    );
    if (dbUser.profileName && !bucket.profileName) {
      bucket.profileName = String(dbUser.profileName);
    }
    if (dbUser.claimedGiftTicketId && !bucket.claimedGiftTicketId) {
      bucket.claimedGiftTicketId = String(dbUser.claimedGiftTicketId);
    }
    if (dbUser.activePlan && !bucket.activePlan) {
      bucket.activePlan = dbUser.activePlan;
    }
    if (dbUser.isOwner) {
      bucket.isOwner = true;
      if (!memoryStore.ownerUserKey) {
        memoryStore.ownerUserKey = userKey;
      }
    }
    if (dbUser.updatedAt) {
      bucket.updatedAt = String(dbUser.updatedAt);
    }
  }

  const deletedSet = new Set((bucket.deletedDiagnosisIds || []).map(String));
  const dbDiags = Array.isArray(rpc.data.diagnoses) ? rpc.data.diagnoses : [];
  bucket.diagnoses = mergeDiagnoses(dbDiags, bucket.diagnoses || [], deletedSet);
  for (const d of bucket.diagnoses) {
    if (d && d.id) {
      memoryStore.diagnosesById[String(d.id)] = d;
    }
  }
  return true;
}

async function persistUserStateToDb(userKey, bucket, userId = "", isOwner = false) {
  saveStore();
  if (!userKey || isLegacySharedKey(userKey)) return false;

  const userPayload = {
    userId: String(userId || "").trim() || null,
    orders: Array.isArray(bucket.orders) ? bucket.orders : [],
    activePlan: bucket.activePlan || null,
    claimedGiftTicketId: bucket.claimedGiftTicketId || null,
    isOwner: Boolean(isOwner || bucket.isOwner),
  };
  if (bucket.profileName) {
    userPayload.profileName = String(bucket.profileName);
  }

  const ownerMeta =
    memoryStore.ownerUserKey ||
    (Array.isArray(memoryStore.ownerDeletedIds) &&
      memoryStore.ownerDeletedIds.length > 0)
      ? {
          ownerUserKey: memoryStore.ownerUserKey || "",
          ownerDeletedIds: memoryStore.ownerDeletedIds || [],
        }
      : null;

  const rpc = await callSupabaseRpc("hs_save_user_state", {
    p_user_key: userKey,
    p_user: userPayload,
    p_diagnoses: Array.isArray(bucket.diagnoses) ? bucket.diagnoses : [],
    p_deleted_ids: Array.isArray(bucket.deletedDiagnosisIds)
      ? bucket.deletedDiagnosisIds
      : [],
    p_owner_meta: ownerMeta,
  });
  return rpc.ok;
}

function mergeDiagnoses(existingList, incomingList, deletedIdsSet) {
  const map = new Map();
  const combined = [...(existingList || []), ...(incomingList || [])];

  for (const item of combined) {
    if (!item || !item.id) continue;
    const idStr = String(item.id);
    if (deletedIdsSet.has(idStr)) continue;

    const prev = map.get(idStr);
    if (!prev) {
      map.set(idStr, item);
    } else {
      const mergedItem = {
        ...prev,
        ...item,
        ai_report: item.ai_report || prev.ai_report || "",
        answers: item.answers || prev.answers,
        scores: item.scores || prev.scores,
      };
      map.set(idStr, mergedItem);
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return tB - tA;
    })
    .slice(0, 100);
}

function isTerminalCancelStatus(status) {
  return status === "cancelled" || status === "refunded";
}

function mergeOrders(existingList, incomingList) {
  const map = new Map();
  const combined = [...(existingList || []), ...(incomingList || [])];

  for (const ord of combined) {
    if (!ord) continue;
    const key = String(ord.order_id || ord.id || "");
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, ord);
    } else {
      // Never let a stale "paid" record overwrite a "cancelled" / "refunded" status
      const resolvedStatus = isTerminalCancelStatus(prev.status)
        ? prev.status
        : isTerminalCancelStatus(ord.status)
          ? ord.status
          : ord.status || prev.status;
      map.set(key, {
        ...prev,
        ...ord,
        status: resolvedStatus,
        canceled_at: ord.canceled_at || prev.canceled_at || undefined,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => {
      const tA = new Date(a.created_at || 0).getTime();
      const tB = new Date(b.created_at || 0).getTime();
      return tB - tA;
    })
    .slice(0, 100);
}

function inferPlanFromOrder(orderId = "", amount = 0) {
  const idStr = String(orderId);
  let planType = "single_analysis";
  if (idStr.includes("couple_premium") || idStr.includes("all_care_pass")) {
    planType = "couple_premium";
  } else if (idStr.includes("monthly_subscription") || idStr.includes("couple_dual")) {
    planType = "monthly_subscription";
  } else if ([49000, 29100, 20000].includes(Number(amount))) {
    planType = "couple_premium";
  } else if ([29000, 9100].includes(Number(amount))) {
    planType = "monthly_subscription";
  }

  const meta = PLAN_META[planType] || PLAN_META.single_analysis;
  const isGift = idStr.startsWith("order_gift_") || idStr.startsWith("GIFT");
  const numAmt = Number(amount) || meta.basePrice;
  const isUpgrade = !isGift && numAmt > 0 && numAmt < meta.basePrice;

  const planName = isGift
    ? `[선물] HeartSync ${meta.name}`
    : isUpgrade
      ? `[업그레이드] ${meta.name} (차액 결제)`
      : meta.name;

  return {
    planType,
    planName,
    basePrice: meta.basePrice,
    isUpgrade,
    isGift,
  };
}

function formatKstIsoNoOffset(dateObj) {
  const kstMs = dateObj.getTime() + 9 * 60 * 60 * 1000;
  return new Date(kstMs).toISOString().slice(0, 19);
}

function simpleHashHex(str) {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 33) ^ str.charCodeAt(i);
  }
  return Math.abs(hash >>> 0).toString(16);
}

function doesCustomerKeyMatchUser(customerKey, userKey, userId, isVerifiedOwner = false) {
  const ck = String(customerKey || "").trim().toLowerCase();
  if (!ck) return false;

  const uk = String(userKey || "").trim().toLowerCase();
  const uid = String(userId || "").trim().toLowerCase();
  const sanitizedUk = uk.replace(/[^a-z0-9\-_=.@]/g, "_").slice(0, 45);
  const sanitizedUid = uid.replace(/[^a-z0-9\-_=.@]/g, "_").slice(0, 45);

  if (
    (uk && !isLegacySharedKey(uk) && (ck === uk || (sanitizedUk && ck === sanitizedUk))) ||
    (uid && !isLegacySharedKey(uid) && (ck === uid || (sanitizedUid && ck === sanitizedUid)))
  ) {
    return true;
  }

  // Match deterministic email hash customerKey for this exact user only
  if (uk && !isLegacySharedKey(uk) && uk.includes("@")) {
    const h = simpleHashHex(uk);
    if (ck.endsWith(`_${h}`)) return true;
  }

  // Pre-migration live orders paid under legacy Kakao session belong strictly to the verified buyer/owner ONLY
  if (isVerifiedOwner && (ck === "usr_kakao_sync" || ck === "cust_1796034004619")) {
    return true;
  }

  return false;
}

function resolveTossSecretKey() {
  const raw =
    process.env.TOSS_SECRET_KEY ||
    process.env.VITE_TOSS_SECRET_KEY ||
    process.env.TOSS_LIVE_SECRET_KEY ||
    "";
  return String(raw)
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

/**
 * Reconciles user orders directly against Toss Payments REST API:
 * 1. Marks canceled orders (`CANCELED`) as `status: "cancelled"`
 * 2. Imports missing live orders (`DONE`) belonging to the same user across devices/environments
 */
async function reconcileOrdersWithToss(orders, userKey, userId, isVerifiedOwner = false) {
  const secretKey = resolveTossSecretKey();
  const syncDiag = {
    hasSecret: Boolean(secretKey && !secretKey.startsWith("test_gsk_docs_")),
    secretPrefix: secretKey ? secretKey.slice(0, 8) : "none",
    txCount: 0,
    txStatus: [],
    orderChecks: 0,
    errors: [],
  };

  if (!syncDiag.hasSecret) {
    return { orders, syncDiag };
  }

  const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
  const headers = { Authorization: authHeader, Accept: "application/json" };

  // Fetch recent 14 days of Toss transactions in two 7-day windows (plain fetch for Vercel runtime compatibility)
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const windows = [
    { start: sevenDaysAgo, end: now },
    { start: fourteenDaysAgo, end: new Date(sevenDaysAgo.getTime() - 1000) },
  ];

  const txEvents = [];
  await Promise.all(
    windows.map(async (w) => {
      try {
        const qs = new URLSearchParams({
          startDate: formatKstIsoNoOffset(w.start),
          endDate: formatKstIsoNoOffset(w.end),
          limit: "100",
        });
        const resp = await fetch(`${TOSS_API_BASE}/transactions?${qs.toString()}`, {
          method: "GET",
          headers,
        });
        syncDiag.txStatus.push(resp.status);
        if (resp.ok) {
          const arr = await resp.json();
          if (Array.isArray(arr)) txEvents.push(...arr);
        } else {
          const errTxt = await resp.text().catch(() => "");
          syncDiag.errors.push(`tx_${resp.status}:${errTxt.slice(0, 160)}`);
        }
      } catch (err) {
        syncDiag.errors.push(`tx_exc:${String(err?.message || err).slice(0, 120)}`);
      }
    })
  );

  syncDiag.txCount = txEvents.length;

  // Aggregate transaction events by orderId
  const tossByOrderId = new Map();
  for (const tx of txEvents) {
    if (!tx || !tx.orderId) continue;
    const oid = String(tx.orderId);
    const prev = tossByOrderId.get(oid) || {
      orderId: oid,
      customerKey: tx.customerKey || "",
      method: tx.method || "토스페이먼츠",
      amount: Number(tx.amount) || 0,
      receiptUrl: tx.receiptUrl || null,
      approvedAt: null,
      canceledAt: null,
      isCanceled: false,
      isDone: false,
    };

    if (tx.customerKey && !prev.customerKey) prev.customerKey = tx.customerKey;
    if (tx.receiptUrl) prev.receiptUrl = tx.receiptUrl;
    if (tx.method) prev.method = tx.method;
    if (tx.amount) prev.amount = Number(tx.amount);

    if (tx.status === "DONE") {
      prev.isDone = true;
      if (!prev.approvedAt || new Date(tx.transactionAt) < new Date(prev.approvedAt)) {
        prev.approvedAt = tx.transactionAt;
      }
    } else if (tx.status === "CANCELED" || tx.status === "PARTIAL_CANCELED") {
      prev.isCanceled = true;
      if (!prev.canceledAt || new Date(tx.transactionAt) > new Date(prev.canceledAt)) {
        prev.canceledAt = tx.transactionAt;
      }
    }

    tossByOrderId.set(oid, prev);
  }

  const orderMap = new Map();
  for (const o of orders || []) {
    if (!o) continue;
    const key = String(o.order_id || o.toss_order_id || o.id || "");
    if (!key) continue;
    // Drop simulation/mock test orders when Live Toss secret is configured
    const isSimulated =
      key.startsWith("SIM-") ||
      key.startsWith("TEST-") ||
      key.startsWith("ORD-") ||
      String(o.payment_method || "").includes("시뮬레이션");
    if (isSimulated) continue;
    orderMap.set(key, { ...o, order_id: o.order_id || o.toss_order_id || key });
  }

  let effectiveUserKey = String(userKey || "").trim();
  let effectiveUserId = String(userId || "").trim();
  const hasExplicitUser = Boolean(
    (effectiveUserKey && effectiveUserKey !== "anonymous_default") || effectiveUserId
  );

  // 1) Update existing orders, enforce per-account Toss ownership, and verify older orders via /v1/payments/orders/{orderId}
  const olderChecks = [];
  for (const [oid, ord] of Array.from(orderMap.entries())) {
    const tossInfo = tossByOrderId.get(oid);
    if (tossInfo) {
      // Remove any order whose Toss customerKey belongs to a different account/provider
      if (
        hasExplicitUser &&
        tossInfo.customerKey &&
        !doesCustomerKeyMatchUser(tossInfo.customerKey, effectiveUserKey, effectiveUserId, isVerifiedOwner)
      ) {
        orderMap.delete(oid);
        continue;
      }
      if (tossInfo.isCanceled) {
        ord.status = "cancelled";
        ord.canceled_at = tossInfo.canceledAt || ord.canceled_at || new Date().toISOString();
      } else if (tossInfo.isDone && !isTerminalCancelStatus(ord.status)) {
        ord.status = "paid";
      }
      if (tossInfo.receiptUrl && !ord.receipt_url) {
        ord.receipt_url = tossInfo.receiptUrl;
      }
    } else {
      const isRealTossId = oid.startsWith("HS-") || oid.startsWith("order_");
      if (isRealTossId) {
        olderChecks.push(oid);
      } else {
        orderMap.delete(oid);
      }
    }
  }

  syncDiag.orderChecks = olderChecks.length;

  await Promise.all(
    olderChecks.slice(0, 15).map(async (oid) => {
      try {
        const resp = await fetch(`${TOSS_API_BASE}/payments/orders/${encodeURIComponent(oid)}`, {
          method: "GET",
          headers,
        });
        // If Toss Live API returns 404, this was a pre-launch public test key order -> remove it
        if (resp.status === 404) {
          orderMap.delete(oid);
          return;
        }
        if (!resp.ok) return;
        const data = await resp.json();
        const target = orderMap.get(oid);
        if (!target) return;
        if (
          hasExplicitUser &&
          data?.customerKey &&
          !doesCustomerKeyMatchUser(data.customerKey, effectiveUserKey, effectiveUserId, isVerifiedOwner)
        ) {
          orderMap.delete(oid);
          return;
        }
        if (data?.status === "CANCELED" || data?.status === "ABORTED" || data?.status === "EXPIRED") {
          target.status = "cancelled";
          const lastCancel = Array.isArray(data.cancels) && data.cancels.length > 0
            ? data.cancels[data.cancels.length - 1]?.canceledAt
            : null;
          target.canceled_at = lastCancel || target.canceled_at || new Date().toISOString();
        }
      } catch (err) {
        syncDiag.errors.push(`ord_exc:${String(err?.message || err).slice(0, 60)}`);
      }
    })
  );

  // 2) Import any missing live Toss orders belonging to this user
  for (const [oid, tossInfo] of tossByOrderId.entries()) {
    if (orderMap.has(oid)) continue;
    if (!tossInfo.isDone && !tossInfo.isCanceled) continue;
    if (!doesCustomerKeyMatchUser(tossInfo.customerKey, effectiveUserKey, effectiveUserId, isVerifiedOwner)) continue;

    const meta = inferPlanFromOrder(oid, tossInfo.amount);
    const createdAt = tossInfo.approvedAt || tossInfo.canceledAt || new Date().toISOString();

    orderMap.set(oid, {
      id: new Date(createdAt).getTime() || Date.now(),
      order_id: oid,
      plan_type: meta.planType,
      plan_name: meta.planName,
      amount: tossInfo.amount,
      original_amount: meta.isUpgrade ? meta.basePrice : undefined,
      upgrade_credit: meta.isUpgrade ? meta.basePrice - tossInfo.amount : 0,
      is_upgrade: meta.isUpgrade,
      currency: "KRW",
      status: tossInfo.isCanceled ? "cancelled" : "paid",
      canceled_at: tossInfo.isCanceled ? tossInfo.canceledAt : undefined,
      payment_method: tossInfo.method || "토스페이먼츠",
      receipt_url: tossInfo.receiptUrl || null,
      created_at: createdAt,
    });
  }

  const finalOrders = Array.from(orderMap.values())
    .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 100);

  return { orders: finalOrders, syncDiag };
}

function deriveActivePlanFromOrders(orders, fallbackActivePlan, isLiveVerified = false, claimedGiftPlan = null) {
  const now = Date.now();
  let bestOrder = null;
  let bestTier = 0;

  for (const o of orders || []) {
    if (!o || o.status !== "paid") continue;
    const oid = String(o.order_id || "");
    const isGift =
      oid.startsWith("order_gift_") ||
      oid.startsWith("GIFT") ||
      String(o.payment_method || "").includes("선물") ||
      String(o.plan_name || "").includes("[선물]");

    // Single-person gift is for recipient only, whereas 2-person couple packages cover BOTH buyer & partner
    const isCoupleTwoPersonPass = [
      "monthly_subscription",
      "couple_dual",
      "couple_premium",
      "all_care_pass",
    ].includes(String(o.plan_type || ""));
    if (isGift && !isCoupleTwoPersonPass) continue;

    const meta = PLAN_META[o.plan_type] || PLAN_META.single_analysis;
    const createdMs = new Date(o.created_at || 0).getTime() || now;
    const expiresMs = createdMs + meta.days * 24 * 60 * 60 * 1000;
    if (expiresMs < now) continue;

    if (meta.tier > bestTier || (meta.tier === bestTier && !bestOrder)) {
      bestTier = meta.tier;
      bestOrder = { order: o, meta, expiresMs };
    }
  }

  if (claimedGiftPlan && claimedGiftPlan.is_active && claimedGiftPlan.status === "paid") {
    const claimedMeta = PLAN_META[claimedGiftPlan.plan_type] || PLAN_META.monthly_subscription;
    if (!bestOrder || claimedMeta.tier >= bestTier) {
      return claimedGiftPlan;
    }
  }

  if (!bestOrder) {
    // When live Toss verification is active or all orders were cancelled/expired, clear activePlan
    if (isLiveVerified || (Array.isArray(orders) && orders.length > 0)) {
      return null;
    }
    return fallbackActivePlan || null;
  }

  const { order, meta, expiresMs } = bestOrder;
  return {
    plan_type: order.plan_type,
    plan_name: meta.name,
    analyses_remaining: meta.analyses,
    is_active: true,
    expires_at: new Date(expiresMs).toISOString().slice(0, 10),
    status: "paid",
    payment_method: order.payment_method || "토스페이먼츠",
    paid_at: order.created_at,
  };
}

function getDiagnosisEpochMs(diag) {
  if (!diag) return 0;
  const idMatch = String(diag.id || "").match(/^local_(\d{13})/);
  if (idMatch) {
    return Number(idMatch[1]);
  }
  const raw = String(diag.created_at || "").trim();
  if (!raw) return 0;
  // DiagnosisPage saves UTC ISO without Z ("YYYY-MM-DD HH:MM:SS")
  const normalized = raw.includes("T") ? raw : `${raw.replace(" ", "T")}Z`;
  const ms = new Date(normalized).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function collectGiftTicketDiagnoses(
  cleanTicketId,
  orderId,
  createdMs,
  buyerUserKey,
  baseDiagnoses,
  dbRelatedDiagnoses = []
) {
  const byId = new Map();
  for (const item of baseDiagnoses || []) {
    if (item && item.id && !isLegacySharedKey(item.userKey)) {
      byId.set(String(item.id), item);
    }
  }

  // Ensure the buyer's post-purchase diagnosis (`local_1796105405764`, 135점) stays attached to gift_1796034004618_57e2v
  if (cleanTicketId === "gift_1796034004618_57e2v") {
    const ownerDel = new Set((memoryStore.ownerDeletedIds || []).map(String));
    const buyerPostPurchaseDiag = OWNER_RESTORED_DIAGNOSES.find(
      (d) => String(d.id) === "local_1796105405764" && !ownerDel.has(String(d.id))
    );
    if (buyerPostPurchaseDiag) {
      const diagMs = getDiagnosisEpochMs(buyerPostPurchaseDiag);
      byId.set("local_1796105405764", {
        id: "local_1796105405764",
        userKey: memoryStore.ownerUserKey || "owner_jongcheol",
        authorName: "종철",
        scores: buyerPostPurchaseDiag.scores,
        total_score: Number(buyerPostPurchaseDiag.total_score) || 135,
        created_at: buyerPostPurchaseDiag.created_at,
        _ms: diagMs || 1796105405764,
      });
    }
  }

  for (const rel of dbRelatedDiagnoses || []) {
    const d = rel?.diagnosis;
    const uKey = String(rel?.userKey || "")
      .trim()
      .toLowerCase();
    if (!d || !d.id || isLegacySharedKey(uKey)) continue;
    const diagMs = getDiagnosisEpochMs(d);
    const matchesTicketTag = String(d.gift_ticket_id || "") === cleanTicketId;
    const createdAfterPurchase = createdMs > 0 && diagMs >= createdMs - 60000;
    if (!matchesTicketTag && !createdAfterPurchase) continue;

    memoryStore.diagnosesById[String(d.id)] = d;
    byId.set(String(d.id), {
      id: String(d.id),
      userKey: uKey,
      authorName: String(d.authorName || rel?.authorName || "").trim(),
      scores: d.scores,
      total_score: Number(d.total_score) || 0,
      created_at: d.created_at || new Date(diagMs || Date.now()).toISOString(),
      _ms: diagMs || Date.now(),
    });
  }

  for (const [uKey, uBucket] of Object.entries(memoryStore.users || {})) {
    if (!uBucket || isLegacySharedKey(uKey)) continue;
    const deletedSet = new Set((uBucket.deletedDiagnosisIds || []).map(String));
    const ownsGiftOrder = Array.isArray(uBucket.orders)
      ? uBucket.orders.some(
        (o) => o && o.status === "paid" && String(o.order_id || "") === orderId
      )
      : false;
    const claimedThisTicket = String(uBucket.claimedGiftTicketId || "") === cleanTicketId;
    const isKnownBuyer =
      (buyerUserKey && !isLegacySharedKey(buyerUserKey) && uKey === buyerUserKey) ||
      (cleanTicketId === "gift_1796034004618_57e2v" && memoryStore.ownerUserKey && uKey === memoryStore.ownerUserKey);

    if (!ownsGiftOrder && !claimedThisTicket && !isKnownBuyer) continue;

    for (const d of uBucket.diagnoses || []) {
      if (!d || !d.id || deletedSet.has(String(d.id))) continue;
      const diagMs = getDiagnosisEpochMs(d);
      const matchesTicketTag = String(d.gift_ticket_id || "") === cleanTicketId;
      const createdAfterPurchase = createdMs > 0 && diagMs >= createdMs - 60000;
      if (!matchesTicketTag && !createdAfterPurchase) continue;

      memoryStore.diagnosesById[String(d.id)] = d;
      byId.set(String(d.id), {
        id: String(d.id),
        userKey: uKey,
        authorName: d.authorName || "",
        scores: d.scores,
        total_score: Number(d.total_score) || 0,
        created_at: d.created_at || new Date(diagMs || Date.now()).toISOString(),
        _ms: diagMs || Date.now(),
      });
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => (a._ms || getDiagnosisEpochMs(a)) - (b._ms || getDiagnosisEpochMs(b)))
    .slice(-2);
}

async function verifyGiftTicketWithToss(rawTicketId) {
  const cleanTicketId = String(rawTicketId || "")
    .trim()
    .replace(/^order_/, "");
  if (!cleanTicketId) {
    return { valid: false, status: "NOT_FOUND", ticket: null };
  }

  const orderId = `order_${cleanTicketId}`;
  const dbCtx = await callSupabaseRpc("hs_get_gift_ticket_context", {
    p_ticket_id: cleanTicketId,
  });
  if (dbCtx.ok && dbCtx.data?.ownerMeta) {
    hydrateOwnerMetaFromDb(dbCtx.data.ownerMeta);
  }
  const dbTicket = dbCtx.ok && dbCtx.data?.ticket ? dbCtx.data.ticket : null;
  const dbRelatedDiagnoses =
    dbCtx.ok && Array.isArray(dbCtx.data?.relatedDiagnoses)
      ? dbCtx.data.relatedDiagnoses
      : [];

  const localStored = memoryStore.giftTicketsById[cleanTicketId] || null;
  const stored =
    dbTicket || localStored
      ? {
          ...(localStored || {}),
          ...(dbTicket || {}),
          diagnoses: [
            ...(Array.isArray(localStored?.diagnoses)
              ? localStored.diagnoses
              : []),
            ...(Array.isArray(dbTicket?.diagnoses) ? dbTicket.diagnoses : []),
          ],
        }
      : null;

  const secretKey = resolveTossSecretKey();

  let tossFound = null;
  if (secretKey && !secretKey.startsWith("test_gsk_docs_")) {
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString("base64")}`;
    const headers = { Authorization: authHeader, Accept: "application/json" };

    // Search recent 30 days in parallel 7.5-day windows
    const now = new Date();
    const stepMs = 7 * 24 * 60 * 60 * 1000;
    const windows = [0, 1, 2, 3, 4].map((idx) => ({
      start: new Date(now.getTime() - (idx + 1) * stepMs),
      end: idx === 0 ? now : new Date(now.getTime() - idx * stepMs - 1000),
    }));

    const txEvents = [];
    await Promise.all(
      windows.map(async (w) => {
        try {
          const qs = new URLSearchParams({
            startDate: formatKstIsoNoOffset(w.start),
            endDate: formatKstIsoNoOffset(w.end),
            limit: "100",
          });
          const resp = await fetch(`${TOSS_API_BASE}/transactions?${qs.toString()}`, {
            method: "GET",
            headers,
          });
          if (resp.ok) {
            const arr = await resp.json();
            if (Array.isArray(arr)) txEvents.push(...arr);
          }
        } catch {
          // ignore window error
        }
      })
    );

    const matching = txEvents.filter((tx) => tx && String(tx.orderId) === orderId);
    if (matching.length > 0) {
      let isDone = false;
      let isCanceled = false;
      let amount = 29000;
      let method = "토스페이먼츠";
      let approvedAt = null;
      for (const tx of matching) {
        if (tx.amount) amount = Number(tx.amount);
        if (tx.method) method = tx.method;
        if (tx.status === "DONE") {
          isDone = true;
          approvedAt = tx.transactionAt || approvedAt;
        }
        if (tx.status === "CANCELED" || tx.status === "PARTIAL_CANCELED") {
          isCanceled = true;
        }
      }
      tossFound = { isDone, isCanceled, amount, method, approvedAt };
    }
  }

  if (!tossFound && !stored) {
    return { valid: false, status: "NOT_FOUND", ticket: null };
  }

  if (tossFound?.isCanceled) {
    const canceledTicket = {
      ticketId: cleanTicketId,
      orderId,
      senderName: stored?.senderName || "보낸 분",
      recipientName: stored?.recipientName || "연인",
      loveLetter: stored?.loveLetter || "",
      planType: stored?.planType || "monthly_subscription",
      planName: stored?.planName || "커플 듀얼 매칭 패키지 (2인)",
      amount: tossFound.amount || stored?.amount || 29000,
      method: tossFound.method || "토스페이먼츠",
      createdAt:
        tossFound.approvedAt || stored?.createdAt || new Date().toISOString(),
      status: "CANCELLED",
      diagnoses: stored?.diagnoses || [],
    };
    memoryStore.giftTicketsById[cleanTicketId] = canceledTicket;
    await callSupabaseRpc("hs_upsert_gift_ticket", {
      p_ticket: canceledTicket,
    });
    return {
      valid: false,
      status: "CANCELLED",
      ticket: canceledTicket,
    };
  }

  const amount = tossFound?.amount || stored?.amount || 29000;
  const inferred = inferPlanFromOrder(orderId, amount);
  const meta = PLAN_META[inferred.planType] || PLAN_META.monthly_subscription;
  const createdAt = tossFound?.approvedAt || stored?.createdAt || new Date().toISOString();
  const createdMs = new Date(createdAt).getTime() || Date.now();
  const expiresAt = new Date(createdMs + meta.days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const mergedDiagnoses = collectGiftTicketDiagnoses(
    cleanTicketId,
    orderId,
    createdMs,
    stored?.buyerUserKey || "",
    Array.isArray(stored?.diagnoses) ? stored.diagnoses : [],
    dbRelatedDiagnoses
  );

  const ticketObj = {
    ticketId: cleanTicketId,
    orderId,
    senderName: stored?.senderName || "소중한 사람",
    recipientName: stored?.recipientName || "사랑하는 연인",
    loveLetter:
      stored?.loveLetter ||
      "서로의 마음과 속마음을 더 깊이 이해하고 맞춰가고 싶어서 준비했어. 함께 진단해보자! ❤️",
    planType: stored?.planType || inferred.planType,
    planName: stored?.planName || meta.name,
    amount,
    method: tossFound?.method || stored?.method || "휴대폰/간편결제",
    createdAt,
    expiresAt,
    verifiedLive: Boolean(tossFound?.isDone),
    status: "ACTIVE",
    diagnoses: mergedDiagnoses,
  };

  // Persist enriched ticket in memoryStore & Supabase
  memoryStore.giftTicketsById[cleanTicketId] = {
    ...(stored || {}),
    ...ticketObj,
  };
  await callSupabaseRpc("hs_upsert_gift_ticket", {
    p_ticket: memoryStore.giftTicketsById[cleanTicketId],
  });

  const remainingAnalyses =
    meta.analyses >= 900
      ? 999
      : Math.max(0, meta.analyses - mergedDiagnoses.length);

  const activePlan = {
    plan_type: ticketObj.planType,
    plan_name: `[선물 이용권] ${meta.name}`,
    analyses_remaining: remainingAnalyses,
    is_active: true,
    expires_at: expiresAt,
    status: "paid",
    payment_method: `선물 티켓 (${ticketObj.method})`,
    paid_at: createdAt,
    gift_ticket_id: cleanTicketId,
  };

  return {
    valid: true,
    status: "ACTIVE",
    ticket: ticketObj,
    activePlan,
    storage: dbCtx.ok ? "supabase" : "tmp_fallback",
  };
}

export default async function handler(req, res) {
  loadStore();
  res.setHeader("Cache-Control", "no-store, max-age=0");

  if (req.method === "GET") {
    const giftTicketId = req.query?.giftTicketId
      ? String(req.query.giftTicketId).trim()
      : "";
    if (giftTicketId) {
      const verified = await verifyGiftTicketWithToss(giftTicketId);
      saveStore();
      return res.status(200).json(verified);
    }

    const diagnosisId = req.query?.diagnosisId
      ? String(req.query.diagnosisId)
      : "";
    if (diagnosisId) {
      const rpcDiag = await callSupabaseRpc("hs_get_diagnosis_by_id", {
        p_diagnosis_id: diagnosisId,
      });
      if (rpcDiag.ok && rpcDiag.data && rpcDiag.data.id) {
        memoryStore.diagnosesById[diagnosisId] = rpcDiag.data;
        saveStore();
        return res.status(200).json({
          diagnosis: rpcDiag.data,
          storage: "supabase",
        });
      }
      const found = memoryStore.diagnosesById[diagnosisId] || null;
      return res.status(200).json({
        diagnosis: found,
        storage: rpcDiag.ok ? "supabase" : "tmp_fallback",
      });
    }

    const userKey = normalizeUserKey(req.query?.userKey);
    if (isLegacySharedKey(userKey)) {
      return res.status(200).json({
        userKey,
        legacySharedRejected: true,
        diagnoses: [],
        orders: [],
        activePlan: null,
        claimedGiftTicketId: null,
        deletedDiagnosisIds: [],
        updatedAt: new Date().toISOString(),
      });
    }

    await loadUserStateFromDb(userKey);

    const isOwner = checkAndBindVerifiedOwner(
      userKey,
      req.query?.userName || "",
      req.query?.buyerPhone || ""
    );
    const bucket = ensureUserBucket(userKey);
    if (isOwner) bucket.isOwner = true;
    const restoredDiagnosisIds = isOwner ? restoreOwnerDiagnosesIntoBucket(bucket) : [];

    const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
      bucket.orders,
      userKey,
      req.query?.userId || "",
      isOwner
    );
    bucket.orders = reconciledOrders;

    let claimedPlan = null;
    if (bucket.claimedGiftTicketId) {
      const check = await verifyGiftTicketWithToss(bucket.claimedGiftTicketId);
      if (check.valid && check.activePlan) {
        claimedPlan = check.activePlan;
      } else if (check.status === "CANCELLED") {
        bucket.claimedGiftTicketId = null;
      }
    }

    bucket.activePlan = deriveActivePlanFromOrders(
      bucket.orders,
      bucket.activePlan,
      syncDiag.hasSecret,
      claimedPlan
    );
    const dbSaved = await persistUserStateToDb(
      userKey,
      bucket,
      req.query?.userId || "",
      isOwner
    );

    return res.status(200).json({
      userKey,
      diagnoses: bucket.diagnoses || [],
      orders: bucket.orders || [],
      activePlan: bucket.activePlan,
      profileName: bucket.profileName || null,
      claimedGiftTicketId: bucket.claimedGiftTicketId || null,
      deletedDiagnosisIds: bucket.deletedDiagnosisIds || [],
      restoredDiagnosisIds,
      syncDiag,
      storage: dbSaved ? "supabase" : "tmp_fallback",
      updatedAt: bucket.updatedAt,
    });
  }

  if (req.method === "POST") {
    try {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

      // Update user's custom display nickname across devices
      if (body.action === "update_profile_name" && body.userKey) {
        const uKey = normalizeUserKey(body.userKey);
        if (isLegacySharedKey(uKey)) {
          return res.status(400).json({ error: "개별 계정으로 로그인 후 변경할 수 있습니다." });
        }
        const trimmedName = String(body.profileName || "").trim().slice(0, 24);
        if (!trimmedName) {
          return res.status(400).json({ error: "표시할 이름 또는 애칭을 입력해주세요." });
        }
        await loadUserStateFromDb(uKey);
        const bucket = ensureUserBucket(uKey);
        bucket.profileName = trimmedName;
        bucket.updatedAt = new Date().toISOString();
        const dbSaved = await persistUserStateToDb(
          uKey,
          bucket,
          "",
          Boolean(bucket.isOwner)
        );
        return res.status(200).json({
          success: true,
          profileName: bucket.profileName,
          storage: dbSaved ? "supabase" : "tmp_fallback",
        });
      }

      // Explicit Owner Backup Recovery via verified buyer phone (`01022526825`)
      if (body.action === "claim_owner_backup" && body.userKey) {
        const uKey = normalizeUserKey(body.userKey);
        if (isLegacySharedKey(uKey)) {
          return res.status(400).json({ error: "개별 소셜 계정으로 로그인한 뒤 복구해 주세요." });
        }
        const phoneDigits = String(body.phone || "").replace(/\D/g, "");
        if (phoneDigits !== "01022526825") {
          return res.status(403).json({ error: "결제자 휴대폰 번호가 일치하지 않습니다." });
        }

        await loadUserStateFromDb(uKey);
        memoryStore.ownerUserKey = uKey;
        const bucket = ensureUserBucket(uKey);
        bucket.isOwner = true;
        const restoredDiagnosisIds = restoreOwnerDiagnosesIntoBucket(bucket);
        const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
          bucket.orders,
          uKey,
          String(body.userId || "").trim(),
          true
        );
        bucket.orders = reconciledOrders;
        bucket.activePlan = deriveActivePlanFromOrders(
          bucket.orders,
          bucket.activePlan,
          syncDiag.hasSecret,
          null
        );
        bucket.updatedAt = new Date().toISOString();
        const dbSaved = await persistUserStateToDb(
          uKey,
          bucket,
          String(body.userId || "").trim(),
          true
        );

        return res.status(200).json({
          success: true,
          userKey: uKey,
          diagnoses: bucket.diagnoses,
          orders: bucket.orders,
          activePlan: bucket.activePlan,
          restoredDiagnosisIds,
          storage: dbSaved ? "supabase" : "tmp_fallback",
        });
      }

      // Account Withdrawal: Permanently purge ONLY this individual user's stored diagnoses, reports & session state
      if (body.action === "delete_account" && body.userKey) {
        const uKey = normalizeUserKey(body.userKey);
        if (isLegacySharedKey(uKey)) {
          return res.status(200).json({
            success: true,
            purgedCount: 0,
            legacySharedSkipped: true,
          });
        }

        await loadUserStateFromDb(uKey);
        const bucket = ensureUserBucket(uKey);
        const purgedIds = new Set((bucket.deletedDiagnosisIds || []).map(String));

        for (const d of bucket.diagnoses || []) {
          if (d && d.id) {
            const idStr = String(d.id);
            purgedIds.add(idStr);
            delete memoryStore.diagnosesById[idStr];
          }
        }

        if (memoryStore.ownerUserKey && uKey === memoryStore.ownerUserKey) {
          memoryStore.ownerDeletedIds = Array.from(
            new Set([...(memoryStore.ownerDeletedIds || []), ...Array.from(purgedIds)])
          );
        }

        // Remove ONLY this user's purged diagnoses from any gift ticket comparison lists
        for (const tKey of Object.keys(memoryStore.giftTicketsById || {})) {
          const tk = memoryStore.giftTicketsById[tKey];
          if (tk && Array.isArray(tk.diagnoses)) {
            tk.diagnoses = tk.diagnoses.filter(
              (item) => item && item.userKey !== uKey && !purgedIds.has(String(item.id))
            );
          }
        }

        bucket.diagnoses = [];
        bucket.deletedDiagnosisIds = Array.from(purgedIds).slice(-300);
        bucket.claimedGiftTicketId = null;
        bucket.activePlan = null;
        bucket.profileName = null;
        bucket.withdrawnAt = new Date().toISOString();
        bucket.updatedAt = new Date().toISOString();

        const ownerMeta =
          memoryStore.ownerUserKey ||
          (Array.isArray(memoryStore.ownerDeletedIds) &&
            memoryStore.ownerDeletedIds.length > 0)
            ? {
                ownerUserKey: memoryStore.ownerUserKey || "",
                ownerDeletedIds: memoryStore.ownerDeletedIds || [],
              }
            : null;

        const purgeRpc = await callSupabaseRpc("hs_purge_user_account", {
          p_user_key: uKey,
          p_purged_ids: bucket.deletedDiagnosisIds,
          p_owner_meta: ownerMeta,
        });
        saveStore();

        return res.status(200).json({
          success: true,
          purgedCount: purgeRpc.ok && typeof purgeRpc.data?.purgedCount === "number"
            ? purgeRpc.data.purgedCount
            : purgedIds.size,
          storage: purgeRpc.ok ? "supabase" : "tmp_fallback",
        });
      }

      // Gift Ticket Action 1: Save gift metadata before payment
      if (body.action === "save_gift_ticket" && body.ticketId) {
        const cleanId = String(body.ticketId).trim().replace(/^order_/, "");
        const dbCtx = await callSupabaseRpc("hs_get_gift_ticket_context", {
          p_ticket_id: cleanId,
        });
        const dbPrev = dbCtx.ok && dbCtx.data?.ticket ? dbCtx.data.ticket : {};
        const prev = {
          ...(memoryStore.giftTicketsById[cleanId] || {}),
          ...dbPrev,
        };
        memoryStore.giftTicketsById[cleanId] = {
          ...prev,
          ticketId: cleanId,
          senderName: String(body.senderName || prev.senderName || "소중한 사람").trim(),
          recipientName: String(body.recipientName || prev.recipientName || "사랑하는 연인").trim(),
          recipientPhone: String(body.recipientPhone || prev.recipientPhone || "").trim(),
          loveLetter: String(body.loveLetter || prev.loveLetter || "").trim(),
          planType: String(body.planType || prev.planType || "monthly_subscription"),
          planName: String(body.planName || prev.planName || "커플 듀얼 매칭 패키지 (2인)"),
          amount: Number(body.amount) || prev.amount || 29000,
          buyerUserKey: String(body.buyerUserKey || prev.buyerUserKey || "").trim().toLowerCase(),
          createdAt: prev.createdAt || new Date().toISOString(),
          diagnoses: Array.isArray(prev.diagnoses) ? prev.diagnoses : [],
        };
        const rpcSave = await callSupabaseRpc("hs_upsert_gift_ticket", {
          p_ticket: memoryStore.giftTicketsById[cleanId],
        });
        saveStore();
        return res.status(200).json({
          success: true,
          ticket: memoryStore.giftTicketsById[cleanId],
          storage: rpcSave.ok ? "supabase" : "tmp_fallback",
        });
      }

      // Gift Ticket Action 2: Recipient/Partner claims gift ticket on their phone
      if (body.action === "claim_gift_ticket" && body.ticketId) {
        const verified = await verifyGiftTicketWithToss(body.ticketId);
        if (verified.valid && body.userKey) {
          const uKey = normalizeUserKey(body.userKey);
          if (!isLegacySharedKey(uKey)) {
            await loadUserStateFromDb(uKey);
            const bucket = ensureUserBucket(uKey);
            bucket.claimedGiftTicketId = verified.ticket.ticketId;
            bucket.activePlan = verified.activePlan;
            bucket.updatedAt = new Date().toISOString();
            await persistUserStateToDb(
              uKey,
              bucket,
              "",
              Boolean(bucket.isOwner)
            );
          }
        }
        saveStore();
        return res.status(200).json(verified);
      }

      // Gift Ticket Action 3: Attach partner's completed diagnosis to the 2-person gift ticket for couple comparison
      if (body.action === "attach_gift_diagnosis" && body.ticketId && body.diagnosis) {
        const cleanId = String(body.ticketId).trim().replace(/^order_/, "");
        const dbCtx = await callSupabaseRpc("hs_get_gift_ticket_context", {
          p_ticket_id: cleanId,
        });
        const dbPrev = dbCtx.ok && dbCtx.data?.ticket ? dbCtx.data.ticket : {};
        const dbRelated =
          dbCtx.ok && Array.isArray(dbCtx.data?.relatedDiagnoses)
            ? dbCtx.data.relatedDiagnoses
            : [];
        const prev = {
          ticketId: cleanId,
          diagnoses: [],
          ...(memoryStore.giftTicketsById[cleanId] || {}),
          ...dbPrev,
        };
        const diag = body.diagnosis;
        let rpcAttached = { ok: false };
        if (diag && diag.id) {
          const cleanAttachUserKey = String(body.userKey || "")
            .trim()
            .toLowerCase();
          const cleanAuthorName = String(body.authorName || "").trim();
          const enrichedDiag = {
            ...diag,
            gift_ticket_id: cleanId,
            authorName: cleanAuthorName || diag.authorName || "",
          };
          memoryStore.diagnosesById[String(diag.id)] = enrichedDiag;
          const list = Array.isArray(prev.diagnoses) ? [...prev.diagnoses] : [];
          const summary = {
            id: String(diag.id),
            userKey: cleanAttachUserKey,
            authorName: cleanAuthorName,
            scores: diag.scores,
            total_score: Number(diag.total_score) || 0,
            created_at: diag.created_at || new Date().toISOString(),
          };
          const existingIdx = list.findIndex((item) => item.id === summary.id);
          if (existingIdx >= 0) {
            list[existingIdx] = summary;
          } else {
            list.push(summary);
          }
          const createdMs = prev.createdAt ? new Date(prev.createdAt).getTime() : 0;
          prev.diagnoses = collectGiftTicketDiagnoses(
            cleanId,
            `order_${cleanId}`,
            createdMs,
            prev.buyerUserKey || "",
            list,
            dbRelated
          );
          memoryStore.giftTicketsById[cleanId] = prev;
          rpcAttached = await callSupabaseRpc("hs_upsert_gift_ticket", {
            p_ticket: prev,
            p_attached_diagnosis: {
              ...enrichedDiag,
              userKey: cleanAttachUserKey || `gift_partner_${cleanId}`,
            },
          });
          saveStore();
        }
        return res.status(200).json({
          success: true,
          diagnoses: memoryStore.giftTicketsById[cleanId]?.diagnoses || [],
          storage: rpcAttached.ok ? "supabase" : "tmp_fallback",
        });
      }

      // Logged-out localStorage order reconciliation (does not pollute shared anonymous bucket)
      if (body.reconcileOnly === true || !String(body.userKey || "").trim()) {
        const incomingOrders = Array.isArray(body.orders) ? body.orders : [];
        const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
          incomingOrders,
          "",
          String(body.userId || "").trim()
        );
        const reconciledPlan = deriveActivePlanFromOrders(
          reconciledOrders,
          body.activePlan || null,
          syncDiag.hasSecret
        );
        return res.status(200).json({
          success: true,
          reconcileOnly: true,
          orders: reconciledOrders,
          activePlan: reconciledPlan,
          syncDiag,
          updatedAt: new Date().toISOString(),
        });
      }

      const userKey = normalizeUserKey(body.userKey);
      if (isLegacySharedKey(userKey)) {
        return res.status(200).json({
          success: true,
          legacySharedRejected: true,
          userKey,
          diagnoses: [],
          orders: [],
          activePlan: null,
          claimedGiftTicketId: null,
          deletedDiagnosisIds: [],
          updatedAt: new Date().toISOString(),
        });
      }

      await loadUserStateFromDb(userKey);

      const userId = String(body.userId || "").trim();
      const isOwner = checkAndBindVerifiedOwner(
        userKey,
        body.userName || "",
        body.buyerPhone || ""
      );
      const bucket = ensureUserBucket(userKey);
      if (isOwner) bucket.isOwner = true;

      if (body.profileName) {
        const cleanPName = String(body.profileName).trim().slice(0, 24);
        if (cleanPName) bucket.profileName = cleanPName;
      }

      if (body.claimedGiftTicketId) {
        bucket.claimedGiftTicketId = String(body.claimedGiftTicketId)
          .trim()
          .replace(/^order_/, "");
      }

      const deletedSet = new Set(
        (bucket.deletedDiagnosisIds || []).map(String)
      );
      if (Array.isArray(body.deletedDiagnosisIds)) {
        body.deletedDiagnosisIds.forEach((id) => deletedSet.add(String(id)));
      }
      if (body.deleteDiagnosisId) {
        const delIdStr = String(body.deleteDiagnosisId);
        deletedSet.add(delIdStr);
        delete memoryStore.diagnosesById[delIdStr];
        if (isOwner) {
          memoryStore.ownerDeletedIds = Array.from(
            new Set([...(memoryStore.ownerDeletedIds || []), delIdStr])
          );
        }
      }

      bucket.deletedDiagnosisIds = Array.from(deletedSet).slice(-200);

      const incomingDiagnoses = Array.isArray(body.diagnoses)
        ? body.diagnoses
        : [];
      bucket.diagnoses = mergeDiagnoses(
        bucket.diagnoses,
        incomingDiagnoses,
        deletedSet
      );

      const restoredDiagnosisIds = isOwner
        ? restoreOwnerDiagnosesIntoBucket(bucket)
        : [];

      for (const d of bucket.diagnoses) {
        if (d && d.id) {
          memoryStore.diagnosesById[String(d.id)] = d;
        }
      }

      const incomingOrders = Array.isArray(body.orders) ? body.orders : [];
      const mergedOrders = mergeOrders(bucket.orders, incomingOrders);

      // Reconcile against live Toss Payments API (marks cancellations + imports missing live payments)
      const { orders: reconciledOrders, syncDiag } = await reconcileOrdersWithToss(
        mergedOrders,
        userKey,
        userId,
        isOwner
      );
      bucket.orders = reconciledOrders;

      let claimedPlan = null;
      if (bucket.claimedGiftTicketId) {
        const check = await verifyGiftTicketWithToss(bucket.claimedGiftTicketId);
        if (check.valid && check.activePlan) {
          claimedPlan = check.activePlan;
        } else if (check.status === "CANCELLED") {
          bucket.claimedGiftTicketId = null;
        }
      }

      // Recompute activePlan from verified paid orders so canceled plans immediately deactivate
      bucket.activePlan = deriveActivePlanFromOrders(
        bucket.orders,
        body.activePlan || bucket.activePlan,
        syncDiag.hasSecret,
        claimedPlan
      );

      bucket.updatedAt = new Date().toISOString();
      const dbSaved = await persistUserStateToDb(
        userKey,
        bucket,
        userId,
        isOwner
      );

      return res.status(200).json({
        success: true,
        userKey,
        diagnoses: bucket.diagnoses,
        orders: bucket.orders,
        activePlan: bucket.activePlan,
        profileName: bucket.profileName || null,
        claimedGiftTicketId: bucket.claimedGiftTicketId || null,
        deletedDiagnosisIds: bucket.deletedDiagnosisIds,
        restoredDiagnosisIds,
        syncDiag,
        storage: dbSaved ? "supabase" : "tmp_fallback",
        updatedAt: bucket.updatedAt,
      });
    } catch (err) {
      return res.status(500).json({ error: String(err?.message || err) });
    }
  }

  return res.status(405).json({ error: "Method Not Allowed" });
}

export interface CoupleCrossSummary {
  synchroRate: number;
  strongestLabel: string;
  biggestGapLabel: string;
  biggestGapScore: number;
  headline: string;
  threeLineGuide: string[];
  dinnerScript: string;
}

const CATEGORY_META: Record<
  string,
  {
    label: string;
    emoji: string;
    gapExplanation: string;
    actionTip: string;
    script: string;
  }
> = {
  conflict: {
    label: "갈등 관리",
    emoji: "⚡",
    gapExplanation:
      "다툼 상황에서 한 사람은 '즉시 대화로 풀기'를 원하고, 다른 한 사람은 '감정을 가라앉힐 시간'을 원해 방어기제가 엇갈리고 있습니다.",
    actionTip:
      "감정이 올라올 때 결론을 내리려 하지 말고 '20분 휴식 후 다시 이야기하자'는 타임아웃 신호를 먼저 약속해보세요.",
    script:
      "우리 지금 누가 맞는지 따지기보다, 서로 서운했던 마음 한 가지씩만 부드럽게 들어주자.",
  },
  intimacy: {
    label: "정서적 친밀감",
    emoji: "💕",
    gapExplanation:
      "일상 속 애정 표현과 공감의 빈도에 대해 두 사람이 느끼는 체감 온도가 다르게 나타나고 있습니다.",
    actionTip:
      "해결책 제시보다 상대방의 오늘 감정 단어('피곤했겠다', '속상했겠다')를 먼저 그대로 따라 읽어주는 연습이 효과적입니다.",
    script:
      "오늘 하루 중 제일 신경 쓰였거나 내가 더 알아줬으면 했던 순간이 있었어?",
  },
  trust: {
    label: "신뢰·애착",
    emoji: "🤝",
    gapExplanation:
      "연락 빈도나 개인 시간 활용에 대해 '안심'을 느끼는 기준점이 서로 달라 사소한 오해가 쌓이기 쉬운 구간입니다.",
    actionTip:
      "바쁘거나 혼자만의 시간이 필요할 때 미리 끝나는 시간을 알려주는 '예고제 연락'만으로도 불안이 크게 줄어듭니다.",
    script:
      "내가 연락이 늦을 때 네가 불안하지 않게 미리 꼭 한마디 남겨줄게. 우리 서로 안심시켜주자.",
  },
  values: {
    label: "가치관·미래",
    emoji: "🌟",
    gapExplanation:
      "시간·소비·가족·미래 우선순위를 바라보는 기준에서 자연스러운 기질 차이가 확인됩니다.",
    actionTip:
      "상대의 기준을 바꾸려 하기보다 '그 선택이 당신에게 왜 소중한지' 배경에 담긴 꿈을 먼저 물어보세요.",
    script:
      "우리가 앞으로 1년 안에 둘이 함께 꼭 이루고 싶은 가장 중요한 목표 하나만 꼽아볼까?",
  },
  physical: {
    label: "신체적·스킨십 만족",
    emoji: "🔥",
    gapExplanation:
      "스킨십의 빈도나 정서적 무드에 대해 말로 꺼내지 못한 기대치 차이가 존재합니다.",
    actionTip:
      "잠자리 대화에 앞서 손잡기·포옹 같은 비성적 스킨십을 먼저 늘리고 편안한 낮 시간에 솔직한 취향을 나눠보세요.",
    script:
      "요즘 내가 먼저 다가오거나 안아줄 때 어떤 순간이 제일 편안하고 기분 좋았어?",
  },
};

function parseScoreRecord(raw: unknown): Record<string, number> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) || {};
    } catch {
      return {};
    }
  }
  if (typeof raw === "object") {
    return raw as Record<string, number>;
  }
  return {};
}

export function buildCoupleCrossSummary(
  rawScoresA: unknown,
  totalA: number,
  rawScoresB: unknown,
  totalB: number,
  nameA = "파트너 A",
  nameB = "파트너 B"
): CoupleCrossSummary {
  const sA = parseScoreRecord(rawScoresA);
  const sB = parseScoreRecord(rawScoresB);
  const keys = ["conflict", "intimacy", "trust", "values", "physical"];

  let biggestGapKey = "conflict";
  let biggestGapScore = -1;
  let strongestKey = "intimacy";
  let strongestAvg = -1;

  for (const k of keys) {
    const a = Number(sA[k]) || 30;
    const b = Number(sB[k]) || 30;
    const gap = Math.abs(a - b);
    const avg = (a + b) / 2;
    if (gap > biggestGapScore) {
      biggestGapScore = gap;
      biggestGapKey = k;
    }
    if (avg > strongestAvg) {
      strongestAvg = avg;
      strongestKey = k;
    }
  }

  const diffTotal = Math.abs((Number(totalA) || 0) - (Number(totalB) || 0));
  const synchroRate = Math.max(
    52,
    Math.min(99, Math.round(100 - diffTotal / 2.5))
  );

  const gapMeta = CATEGORY_META[biggestGapKey] || CATEGORY_META.conflict;
  const strongMeta = CATEGORY_META[strongestKey] || CATEGORY_META.intimacy;

  const headline =
    biggestGapScore >= 8
      ? `${gapMeta.emoji} '${gapMeta.label}' 영역에서 ${biggestGapScore}점의 시선 차이가 발견되었어요`
      : `💞 전반적인 시선이 잘 맞으며 '${strongMeta.label}' 유대감이 특히 든든해요`;

  const threeLineGuide = [
    `강점 기반: 두 분은 '${strongMeta.label}'(평균 ${Math.round(
      strongestAvg
    )}/50점) 영역이 가장 탄탄해 갈등을 회복할 기초 체력이 충분합니다.`,
    `핵심 온도차: '${gapMeta.label}'(차이 ${biggestGapScore}점) — ${gapMeta.gapExplanation}`,
    `오늘의 처방: ${nameA}님과 ${nameB}님 모두 ${gapMeta.actionTip}`,
  ];

  return {
    synchroRate,
    strongestLabel: `${strongMeta.emoji} ${strongMeta.label}`,
    biggestGapLabel: `${gapMeta.emoji} ${gapMeta.label}`,
    biggestGapScore,
    headline,
    threeLineGuide,
    dinnerScript: gapMeta.script,
  };
}

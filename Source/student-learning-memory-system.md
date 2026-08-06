---
제목: 이전 수업 리뷰 기반 학생 학습 메모리 시스템
작성자: 이지수
종류: 설계
날짜: 2026-08-06
---

# 이전 수업 리뷰 기반 학생 학습 메모리 시스템

## 1. 목적

수업 종료 후 생성된 리뷰를 학생의 브라우저와 서버 사용자 프로필에 저장합니다.

학생이 이후 Chrome을 다시 열고 웹앱에 접속하면 이전 수업에서 생성된 학습 정보를 자동으로 불러와 LLM의 내부 컨텍스트에 전달합니다.

이전 리뷰와 사용자 프로필은 학생 화면에 직접 표시하지 않습니다. LLM이 학생의 현재 수준과 과거 학습 내용을 참고하여 더 적절한 코드 설명을 생성하는 용도로만 사용합니다.

---

## 2. 핵심 설계 원칙

```text
수업 종료
   ↓
검증 LLM 호출
   ↓
학생용 리뷰 + 학습 메모리 생성
   ↓
IndexedDB에 로컬 저장
   ↓
서버 User Profile에 동기화
   ↓
Chrome 종료
   ↓
다음 웹앱 접속
   ↓
로그인 사용자의 학습 프로필 불러오기
   ↓
현재 수업과 관련된 이전 학습 정보 선택
   ↓
LLM 내부 컨텍스트에 자동 삽입
   ↓
학생 수준에 맞는 코드 설명 생성
```

중요한 원칙은 이전 수업 리뷰 전체를 매번 LLM에 보내지 않는 것입니다.

리뷰에서 다음 정보만 추출하여 **학생 학습 메모리**로 저장합니다.

- 학습한 개념
- 반복해서 어려워한 개념
- 잘못 이해한 내용
- 올바른 설명
- 학생의 현재 수준
- 선호하는 설명 방식
- 다음 수업에서 복습할 내용
- 최근 수업의 짧은 요약

---

## 3. 저장소 구성

### 3.1 IndexedDB

학생이 같은 컴퓨터와 브라우저로 다시 접속했을 때 빠르게 데이터를 불러오기 위한 로컬 저장소입니다.

```text
IndexedDB
= 로컬 캐시
= 빠른 조회
= 오프라인 접속 지원
```

### 3.2 서버 User Profile

브라우저 데이터가 삭제되거나 학생이 다른 컴퓨터에서 접속했을 때도 데이터를 복구하기 위한 서버 저장소입니다.

```text
서버 User Profile
= 장기 보관
= 다른 기기에서 복구
= 사용자 계정별 학습 정보 관리
```

### 3.3 저장 전략

```text
IndexedDB + 서버 User Profile
```

두 저장소를 함께 사용합니다.

IndexedDB에만 저장하면 브라우저 데이터 삭제 시 학습 기록이 사라질 수 있습니다.

서버에만 저장하면 매번 네트워크 요청이 필요하고 오프라인 환경에서 사용할 수 없습니다.

---

## 4. 수업 리뷰 결과 구조

수업 종료 시 검증 LLM은 다음 두 종류의 데이터를 한 번에 생성합니다.

### 4.1 학생용 리뷰

학생 화면에 표시할 수업 복습 자료입니다.

```json
{
  "student_review": {
    "lesson_summary": "오늘은 Python 반복문과 조건문을 학습했습니다.",
    "key_concepts": [
      "for 반복문",
      "if 조건문",
      "나머지 연산자",
      "리스트 컴프리헨션"
    ],
    "warnings": [
      "print와 return의 차이를 주의해야 합니다."
    ],
    "review_questions": [
      "x % 2 == 0은 무엇을 의미하나요?"
    ]
  }
}
```

### 4.2 학습 프로필 업데이트

다음 수업에서 LLM이 내부적으로 참고할 데이터입니다.

```json
{
  "profile_memory_update": {
    "learned_concepts": [
      "for 반복문의 기본 구조",
      "짝수 판별 조건"
    ],
    "misunderstood_concepts": [
      {
        "concept": "return",
        "misunderstanding": "return이 화면에 출력한다고 이해함",
        "correct_explanation": "return은 값을 호출 위치로 전달함"
      }
    ],
    "student_level": "python_beginner",
    "preferred_explanation": "한 줄씩 구체적인 설명",
    "next_lesson_focus": [
      "print와 return 비교",
      "함수 반환값 활용"
    ]
  }
}
```

`student_review`는 학생에게 표시합니다.

`profile_memory_update`는 학생에게 직접 표시하지 않고 사용자 학습 프로필에 병합합니다.

---

## 5. TypeScript 데이터 구조

### 5.1 수업 리뷰

```ts
interface LessonReview {
  reviewId: string;
  userId: string;
  courseId: string;
  lessonId: string;

  lessonTitle: string;

  studentReview: {
    lessonSummary: string;
    keyConcepts: string[];
    warnings: string[];
    reviewQuestions: string[];
  };

  profileMemoryUpdate: {
    learnedConcepts: string[];

    misunderstoodConcepts: Array<{
      concept: string;
      misunderstanding: string;
      correctExplanation: string;
    }>;

    studentLevel: string;
    preferredExplanation: string;
    nextLessonFocus: string[];
  };

  createdAt: string;
  updatedAt: string;
  schemaVersion: number;

  syncStatus: "pending" | "synced" | "failed";
}
```

### 5.2 학생 누적 학습 프로필

```ts
interface StudentLearningProfile {
  userId: string;

  studentLevel: string;
  preferredExplanation: string;

  learnedConcepts: string[];

  recurringMisunderstandings: Array<{
    concept: string;
    misunderstanding: string;
    correctExplanation: string;
    occurrenceCount: number;
    lastOccurredAt: string;
  }>;

  recentLessons: Array<{
    lessonId: string;
    lessonTitle: string;
    summary: string;
    createdAt: string;
  }>;

  nextLessonFocus: string[];

  profileVersion: number;
  updatedAt: string;
}
```

---

## 6. IndexedDB 구조

```text
Database: onair_learning_db

Object Store: lesson_reviews
- keyPath: reviewId
- index: userId
- index: courseId
- index: lessonId
- index: createdAt

Object Store: learning_profiles
- keyPath: userId
```

### IndexedDB 생성 코드

```ts
const DB_NAME = "onair_learning_db";
const DB_VERSION = 1;

function openLearningDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("lesson_reviews")) {
        const reviewStore = db.createObjectStore(
          "lesson_reviews",
          {
            keyPath: "reviewId",
          }
        );

        reviewStore.createIndex("userId", "userId");
        reviewStore.createIndex("courseId", "courseId");
        reviewStore.createIndex("lessonId", "lessonId");
        reviewStore.createIndex("createdAt", "createdAt");
      }

      if (!db.objectStoreNames.contains("learning_profiles")) {
        db.createObjectStore("learning_profiles", {
          keyPath: "userId",
        });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}
```

---

## 7. IndexedDB 저장 및 조회 함수

### 7.1 수업 리뷰 저장

```ts
async function saveLessonReview(
  review: LessonReview
): Promise<void> {
  const db = await openLearningDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["lesson_reviews"],
      "readwrite"
    );

    const store = transaction.objectStore("lesson_reviews");

    store.put(review);

    transaction.oncomplete = () => {
      resolve();
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };
  });
}
```

### 7.2 학습 프로필 저장

```ts
async function saveLearningProfile(
  profile: StudentLearningProfile
): Promise<void> {
  const db = await openLearningDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["learning_profiles"],
      "readwrite"
    );

    const store = transaction.objectStore(
      "learning_profiles"
    );

    store.put(profile);

    transaction.oncomplete = () => {
      resolve();
    };

    transaction.onerror = () => {
      reject(transaction.error);
    };
  });
}
```

### 7.3 학습 프로필 조회

```ts
async function loadLocalLearningProfile(
  userId: string
): Promise<StudentLearningProfile | null> {
  const db = await openLearningDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      ["learning_profiles"],
      "readonly"
    );

    const store = transaction.objectStore(
      "learning_profiles"
    );

    const request = store.get(userId);

    request.onsuccess = () => {
      resolve(request.result ?? null);
    };

    request.onerror = () => {
      reject(request.error);
    };
  });
}
```

---

## 8. 빈 사용자 프로필 생성

처음 접속한 학생은 기존 학습 프로필이 없으므로 빈 프로필을 생성합니다.

```ts
function createEmptyLearningProfile(
  userId: string
): StudentLearningProfile {
  const now = new Date().toISOString();

  return {
    userId,

    studentLevel: "beginner",
    preferredExplanation: "기능별 설명",

    learnedConcepts: [],
    recurringMisunderstandings: [],
    recentLessons: [],
    nextLessonFocus: [],

    profileVersion: 1,
    updatedAt: now,
  };
}
```

---

## 9. 기존 프로필과 새로운 리뷰 병합

수업이 종료될 때마다 새로운 리뷰에서 생성된 학습 정보를 기존 학생 프로필에 병합합니다.

### 9.1 중복 문자열 제거

```ts
function mergeUniqueStrings(
  previous: string[],
  incoming: string[]
): string[] {
  return [...new Set([...previous, ...incoming])];
}
```

### 9.2 프로필 병합

```ts
function mergeLearningProfile(
  current: StudentLearningProfile,
  review: LessonReview
): StudentLearningProfile {
  const update = review.profileMemoryUpdate;

  const misunderstandings = [
    ...current.recurringMisunderstandings,
  ];

  for (const incoming of update.misunderstoodConcepts) {
    const existing = misunderstandings.find(
      (item) =>
        item.concept === incoming.concept &&
        item.misunderstanding === incoming.misunderstanding
    );

    if (existing) {
      existing.occurrenceCount += 1;
      existing.lastOccurredAt = review.createdAt;
      existing.correctExplanation =
        incoming.correctExplanation;
    } else {
      misunderstandings.push({
        concept: incoming.concept,
        misunderstanding: incoming.misunderstanding,
        correctExplanation:
          incoming.correctExplanation,
        occurrenceCount: 1,
        lastOccurredAt: review.createdAt,
      });
    }
  }

  const recentLessons = [
    {
      lessonId: review.lessonId,
      lessonTitle: review.lessonTitle,
      summary: review.studentReview.lessonSummary,
      createdAt: review.createdAt,
    },
    ...current.recentLessons,
  ].slice(0, 10);

  return {
    ...current,

    studentLevel:
      update.studentLevel || current.studentLevel,

    preferredExplanation:
      update.preferredExplanation ||
      current.preferredExplanation,

    learnedConcepts: mergeUniqueStrings(
      current.learnedConcepts,
      update.learnedConcepts
    ),

    recurringMisunderstandings: misunderstandings,

    nextLessonFocus: mergeUniqueStrings(
      current.nextLessonFocus,
      update.nextLessonFocus
    ).slice(0, 10),

    recentLessons,

    profileVersion: current.profileVersion + 1,
    updatedAt: new Date().toISOString(),
  };
}
```

---

## 10. 수업 종료 처리 로직

```text
강사가 수업 종료 버튼 클릭
        ↓
수업 코드와 로그 정리
        ↓
검증 LLM 한 번 호출
        ↓
학생용 리뷰와 학습 메모리 생성
        ↓
기존 학습 프로필 조회
        ↓
기존 프로필과 새로운 학습 메모리 병합
        ↓
수업 리뷰를 IndexedDB에 저장
        ↓
병합된 학습 프로필을 IndexedDB에 저장
        ↓
서버 User Profile에 동기화
        ↓
학생에게 최종 수업 리뷰 표시
```

### 수업 종료 함수 예시

```ts
async function handleEndLesson(
  userId: string,
  lessonData: unknown
): Promise<LessonReview> {
  const response = await fetch(
    "/api/lessons/review",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      credentials: "include",

      body: JSON.stringify({
        lessonData,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      "수업 리뷰 생성에 실패했습니다."
    );
  }

  const review: LessonReview =
    await response.json();

  const currentProfile =
    (await loadLocalLearningProfile(userId)) ??
    createEmptyLearningProfile(userId);

  const updatedProfile = mergeLearningProfile(
    currentProfile,
    review
  );

  review.syncStatus = "pending";

  await saveLessonReview(review);
  await saveLearningProfile(updatedProfile);

  try {
    await syncProfileToServer(
      review,
      updatedProfile
    );

    review.syncStatus = "synced";
    await saveLessonReview(review);
  } catch (error) {
    review.syncStatus = "failed";
    await saveLessonReview(review);

    console.error(
      "서버 동기화 실패:",
      error
    );
  }

  return review;
}
```

클라이언트가 임의로 `userId`를 API에 보내는 방식보다 서버가 로그인 세션이나 인증 토큰에서 사용자 ID를 확인하도록 설계하는 것이 안전합니다.

---

## 11. 서버 동기화 함수

```ts
async function syncProfileToServer(
  review: LessonReview,
  profile: StudentLearningProfile
): Promise<void> {
  const response = await fetch(
    "/api/users/me/learning-profile/sync",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      credentials: "include",

      body: JSON.stringify({
        review,
        profile,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      "학습 프로필 서버 동기화에 실패했습니다."
    );
  }
}
```

---

## 12. Chrome 재접속 시 초기화 로직

학생이 Chrome을 다시 열고 웹앱에 접속하면 다음 절차를 실행합니다.

```text
1. 로그인 사용자 확인
2. IndexedDB에서 로컬 학습 프로필 조회
3. 서버에서 최신 학습 프로필 조회
4. 로컬과 서버의 profileVersion 비교
5. 최신 프로필 선택 또는 병합
6. 병합 결과를 IndexedDB에 다시 저장
7. 미동기화된 리뷰가 있으면 서버로 전송
8. 현재 수업과 관련된 메모리 선택
9. LLM용 내부 학습 컨텍스트 생성
10. 앱의 내부 상태에 저장
```

### 앱 초기화 함수

```ts
async function initializeStudentSession(
  userId: string,
  currentLesson?: {
    courseId: string;
    topic: string;
  }
): Promise<void> {
  const localProfile =
    await loadLocalLearningProfile(userId);

  let remoteProfile:
    | StudentLearningProfile
    | null = null;

  try {
    remoteProfile =
      await fetchLearningProfileFromServer();
  } catch (error) {
    console.warn(
      "서버 프로필을 불러오지 못해 로컬 프로필을 사용합니다.",
      error
    );
  }

  const mergedProfile = resolveLatestProfile(
    localProfile,
    remoteProfile
  );

  if (!mergedProfile) {
    return;
  }

  await saveLearningProfile(mergedProfile);

  const internalContext =
    buildRelevantLLMContext(
      mergedProfile,
      currentLesson
    );

  learningContextStore.set(internalContext);
}
```

`learningContextStore`는 Zustand, Redux, Context API 등의 프론트엔드 상태 관리 도구로 구현할 수 있습니다.

이 값은 학생 화면에는 직접 출력하지 않습니다.

---

## 13. 서버에서 프로필 불러오기

```ts
async function fetchLearningProfileFromServer():
  Promise<StudentLearningProfile | null> {
  const response = await fetch(
    "/api/users/me/learning-profile",
    {
      method: "GET",
      credentials: "include",
    }
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(
      "서버 학습 프로필 조회에 실패했습니다."
    );
  }

  return response.json();
}
```

---

## 14. 로컬과 서버 프로필 비교

MVP에서는 `profileVersion`과 `updatedAt`을 비교할 수 있습니다.

```ts
function resolveLatestProfile(
  local: StudentLearningProfile | null,
  remote: StudentLearningProfile | null
): StudentLearningProfile | null {
  if (!local && !remote) {
    return null;
  }

  if (!local) {
    return remote;
  }

  if (!remote) {
    return local;
  }

  if (local.profileVersion > remote.profileVersion) {
    return local;
  }

  if (remote.profileVersion > local.profileVersion) {
    return remote;
  }

  return new Date(local.updatedAt) >=
    new Date(remote.updatedAt)
    ? local
    : remote;
}
```

실제 서비스에서는 단순히 최신 프로필 하나를 선택하기보다, 각 수업의 `reviewId`를 비교하여 누락된 리뷰와 학습 내용을 병합하는 방식이 더 안전합니다.

---

## 15. LLM에 전달할 내부 학습 컨텍스트

이전 수업 리뷰 전체를 전달하지 않고 압축된 정보만 전달합니다.

```ts
interface InternalLearningContext {
  studentLevel: string;
  preferredExplanation: string;

  relevantLearnedConcepts: string[];

  recurringMisunderstandings: Array<{
    concept: string;
    correction: string;
  }>;

  recentLessonSummaries: string[];
  nextLessonFocus: string[];
}
```

---

## 16. 현재 수업과 관련된 학습 정보 선택

```ts
function buildRelevantLLMContext(
  profile: StudentLearningProfile,
  currentLesson?: {
    courseId: string;
    topic: string;
  }
): InternalLearningContext {
  const topic =
    currentLesson?.topic.toLowerCase() ?? "";

  const relevantConcepts =
    profile.learnedConcepts
      .filter((concept) => {
        if (!topic) {
          return true;
        }

        const normalizedConcept =
          concept.toLowerCase();

        return (
          topic.includes(normalizedConcept) ||
          normalizedConcept.includes(topic)
        );
      })
      .slice(0, 10);

  const relevantMisunderstandings =
    [...profile.recurringMisunderstandings]
      .sort(
        (a, b) =>
          b.occurrenceCount -
          a.occurrenceCount
      )
      .slice(0, 5)
      .map((item) => ({
        concept: item.concept,
        correction: item.correctExplanation,
      }));

  return {
    studentLevel: profile.studentLevel,

    preferredExplanation:
      profile.preferredExplanation,

    relevantLearnedConcepts:
      relevantConcepts,

    recurringMisunderstandings:
      relevantMisunderstandings,

    recentLessonSummaries:
      profile.recentLessons
        .slice(0, 3)
        .map((lesson) => lesson.summary),

    nextLessonFocus:
      profile.nextLessonFocus.slice(0, 5),
  };
}
```

초기 MVP에서는 키워드 일치 방식으로 관련성을 판단할 수 있습니다.

이후에는 임베딩과 벡터 검색을 사용하여 현재 코드와 관련성이 높은 이전 학습 메모리를 선택할 수 있습니다.

---

## 17. LLM 요청에 내부 컨텍스트 전달

프론트엔드는 이전 학습 정보를 학생 화면에 표시하지 않고 백엔드 API에 전달합니다.

```ts
async function requestCodeExplanation(
  currentCode: string,
  selectedCode: string,
  internalContext: InternalLearningContext
) {
  const response = await fetch(
    "/api/llm/explain-code",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      credentials: "include",

      body: JSON.stringify({
        currentCode,
        selectedCode,
        internalContext,
      }),
    }
  );

  if (!response.ok) {
    throw new Error(
      "코드 설명 생성에 실패했습니다."
    );
  }

  return response.json();
}
```

더 안전한 구조에서는 프론트엔드가 `internalContext`를 직접 보내지 않고, 백엔드가 로그인 사용자 ID로 서버 프로필을 조회하여 컨텍스트를 생성합니다.

```text
권장 구조:

프론트엔드
→ 현재 코드만 서버에 전달

백엔드
→ 로그인 사용자 확인
→ User Profile 조회
→ 관련 학습 메모리 선택
→ LLM 메시지 구성
```

이 방식은 사용자가 브라우저 개발자 도구로 학습 프로필을 임의로 조작하는 것을 줄일 수 있습니다.

---

## 18. 백엔드 LLM 메시지 구성

```ts
const messages = [
  {
    role: "system",
    content: `
당신은 초보 프로그래밍 학생을 돕는
AI 코드 설명자입니다.

코드에 없는 내용을 추측하지 마세요.

학생의 이전 학습 정보를 참고하되
이전 프로필이나 내부 메모리의 존재를
학생에게 직접 언급하지 마세요.
`,
  },

  {
    role: "system",
    content: `
[내부 학생 학습 컨텍스트]

학생 수준:
${internalContext.studentLevel}

선호 설명 방식:
${internalContext.preferredExplanation}

이미 학습한 관련 개념:
${internalContext.relevantLearnedConcepts.join(", ")}

반복해서 오해한 개념:
${internalContext.recurringMisunderstandings
  .map(
    (item) =>
      `${item.concept}: ${item.correction}`
  )
  .join("\n")}

최근 수업 요약:
${internalContext.recentLessonSummaries.join("\n")}

다음 설명에서 보완할 내용:
${internalContext.nextLessonFocus.join(", ")}

위 정보는 내부 참고용입니다.

학생에게
"이전 수업에서 틀렸다",
"프로필에 저장되어 있다",
"내부 메모리를 참고했다"와 같은 표현을
직접 사용하지 마세요.
`,
  },

  {
    role: "user",
    content: `
다음 코드를 학생 수준에 맞게 설명하세요.

[전체 코드]
${currentCode}

[선택된 코드]
${selectedCode}
`,
  },
];
```

---

## 19. 화면 표시 규칙

```text
이전 리뷰 원문
→ 학생 화면에 자동 표시하지 않음

내부 학습 메모리
→ LLM 컨텍스트에만 사용

현재 코드에 대한 LLM 설명
→ 학생 화면에 표시

수업 종료 후 생성된 최종 리뷰
→ 별도의 리뷰 화면에서 표시 가능
```

학생이 요청하면 자신의 저장된 리뷰와 학습 메모리를 확인하고 삭제할 수 있는 설정 화면은 제공해야 합니다.

---

## 20. 백엔드 데이터베이스 구조

### 20.1 학생 학습 프로필 테이블

```sql
CREATE TABLE student_learning_profiles (
    user_id UUID PRIMARY KEY,
    profile_data JSONB NOT NULL,
    profile_version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 20.2 수업 리뷰 테이블

```sql
CREATE TABLE lesson_reviews (
    review_id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    course_id UUID NOT NULL,
    lesson_id UUID NOT NULL,

    student_review JSONB NOT NULL,
    profile_memory_update JSONB NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_review_user
        FOREIGN KEY (user_id)
        REFERENCES student_learning_profiles(user_id)
);
```

### 역할 구분

```text
lesson_reviews
= 수업별 원본 리뷰 기록

student_learning_profiles
= LLM에 전달할 압축된 누적 학습 상태
```

---

## 21. 서버 API 구성

```text
POST /api/lessons/review
- 수업 종료 리뷰 생성
- student_review 생성
- profile_memory_update 생성

GET /api/users/me/learning-profile
- 로그인 사용자의 학습 프로필 조회

PUT /api/users/me/learning-profile
- 사용자 학습 프로필 업데이트

POST /api/users/me/learning-profile/sync
- 로컬 리뷰와 학습 프로필 서버 동기화

POST /api/llm/explain-code
- 학생 학습 컨텍스트를 적용하여 코드 설명 생성

GET /api/users/me/lesson-reviews
- 사용자의 수업 리뷰 목록 조회

DELETE /api/users/me/lesson-reviews/:reviewId
- 특정 리뷰 삭제

DELETE /api/users/me/learning-profile
- 누적 학습 프로필 초기화
```

모든 사용자 API는 요청 본문의 `userId`를 신뢰하지 않고 로그인 세션 또는 인증 토큰에서 사용자 ID를 확인해야 합니다.

---

## 22. 오프라인 및 동기화 실패 처리

### 온라인 상태

```text
IndexedDB 프로필 조회
   ↓
서버 프로필 조회
   ↓
최신 데이터 병합
   ↓
미동기화 리뷰 서버 전송
   ↓
LLM 내부 컨텍스트 생성
```

### 오프라인 상태

```text
IndexedDB 프로필 조회
   ↓
로컬 학습 메모리 사용
   ↓
변경 내역을 pending 상태로 저장
   ↓
인터넷 연결 후 서버 동기화
```

### 다른 컴퓨터에서 접속

```text
로컬 데이터 없음
   ↓
서버 User Profile 조회
   ↓
IndexedDB에 로컬 복사
   ↓
LLM 내부 컨텍스트 생성
```

---

## 23. 미동기화 리뷰 재전송

```ts
async function retryPendingReviews(): Promise<void> {
  const pendingReviews =
    await loadReviewsBySyncStatus([
      "pending",
      "failed",
    ]);

  for (const review of pendingReviews) {
    try {
      await syncReviewToServer(review);

      review.syncStatus = "synced";
      await saveLessonReview(review);
    } catch (error) {
      review.syncStatus = "failed";
      await saveLessonReview(review);
    }
  }
}
```

이 함수는 다음 시점에 실행할 수 있습니다.

- 로그인 직후
- 인터넷 연결 복구 시
- 앱 초기화 시
- 사용자가 수동으로 동기화 버튼을 누를 때

---

## 24. 브라우저 저장 유지 요청

```ts
async function requestPersistentStorage():
  Promise<boolean> {
  if (
    !navigator.storage ||
    !navigator.storage.persist
  ) {
    return false;
  }

  const alreadyPersisted =
    await navigator.storage.persisted();

  if (alreadyPersisted) {
    return true;
  }

  return navigator.storage.persist();
}
```

로그인 이후 한 번 호출할 수 있습니다.

```ts
await requestPersistentStorage();
```

브라우저가 영구 저장 요청을 반드시 허용하는 것은 아니므로 서버 동기화는 계속 필요합니다.

---

## 25. 개인정보와 보안

학생 화면에서 이전 프로필을 직접 보여주지 않더라도 학생이 모르는 상태로 데이터를 수집해서는 안 됩니다.

서비스 가입 또는 설정 화면에서 학습 메모리 기능을 설명하고 동의를 받아야 합니다.

### 제공해야 할 기능

- 이전 학습 내용 활용 동의
- 학습 메모리 기능 끄기
- 저장된 수업 리뷰 확인
- 특정 리뷰 삭제
- 전체 학습 프로필 초기화
- 로그아웃 시 로컬 데이터 삭제
- 다른 기기 동기화 사용 여부 설정

### 저장 권장 정보

- 학습한 프로그래밍 개념
- 반복해서 어려워한 개념
- 수정된 오해
- 선호하는 설명 수준
- 다음 복습 항목
- 최근 수업의 짧은 요약

### 저장하지 말아야 할 정보

- 불필요한 실명
- 다른 학생의 이름
- 개인적인 대화
- 학교 내부 개인정보
- 비밀번호
- API 키
- 인증 토큰
- 코드에 포함된 민감 정보

LLM에 코드를 전달하기 전에 API 키, 비밀번호, 토큰과 같은 문자열을 탐지하여 제거하거나 마스킹하는 처리가 필요합니다.

---

## 26. 공용 컴퓨터 처리

학교나 학원에서는 여러 학생이 같은 컴퓨터를 사용할 수 있습니다.

따라서 IndexedDB 데이터를 반드시 `userId` 기준으로 분리해야 합니다.

```text
학생 A 로그인
→ 학생 A 프로필만 로드

학생 A 로그아웃
→ 메모리 상태 초기화

학생 B 로그인
→ 학생 B 프로필만 로드
```

로그아웃 시 다음 작업을 수행합니다.

```ts
async function handleLogout(
  userId: string,
  removeLocalData: boolean
): Promise<void> {
  learningContextStore.clear();

  if (removeLocalData) {
    await deleteLocalUserData(userId);
  }

  await logoutFromServer();
}
```

---

## 27. 권장 백엔드 중심 구조

가장 안전한 최종 구조는 다음과 같습니다.

```text
[브라우저]

현재 코드
수업 ID
설명 수준
        ↓
백엔드 API 요청
        ↓
[백엔드]

로그인 사용자 확인
        ↓
서버 User Profile 조회
        ↓
현재 수업과 관련된 학습 메모리 선택
        ↓
AST 결과와 현재 코드 결합
        ↓
LLM 내부 컨텍스트 구성
        ↓
LLM 호출
        ↓
현재 코드 설명만 브라우저에 반환
```

프론트엔드의 IndexedDB는 빠른 복구와 오프라인 지원을 위한 캐시로 사용합니다.

LLM에 들어가는 최종 사용자 프로필은 가능하면 백엔드가 서버 데이터 기준으로 생성합니다.

---

## 28. 전체 최종 로직

### 수업 종료 시

```text
강사가 수업 종료 버튼 클릭
        ↓
수업 기록 정리
        ↓
검증 LLM 한 번 호출
        ↓
학생용 리뷰 생성
        ↓
학습 프로필 업데이트 데이터 생성
        ↓
IndexedDB에 리뷰 저장
        ↓
기존 학습 프로필과 병합
        ↓
IndexedDB에 병합된 프로필 저장
        ↓
서버 User Profile과 동기화
        ↓
학생에게 최종 리뷰 표시
```

### 다음 Chrome 접속 시

```text
학생 로그인
        ↓
IndexedDB 학습 프로필 조회
        ↓
서버 학습 프로필 조회
        ↓
버전 비교 및 병합
        ↓
미동기화 데이터 재전송
        ↓
현재 수업 주제 확인
        ↓
관련 학습 메모리만 선택
        ↓
LLM 내부 컨텍스트 생성
        ↓
현재 코드와 함께 LLM에 전달
        ↓
학생 수준에 맞는 설명 생성
        ↓
현재 설명만 학생 화면에 표시
```

---

## 29. 핵심 정리

```text
수업별 원본 리뷰
→ lesson_reviews에 저장

누적 학습 상태
→ student_learning_profiles에 저장

브라우저 로컬 캐시
→ IndexedDB에 저장

장기 원본 및 기기 간 동기화
→ 서버 User Profile에 저장

다음 접속 시
→ 현재 수업과 관련된 기억만 선택

LLM 요청 시
→ 내부 system context로 자동 삽입

학생 화면
→ 현재 코드 설명만 표시
```

가장 중요한 원칙은 다음과 같습니다.

> 이전 수업 리뷰 전체를 계속 LLM에 전달하지 않고, 학습한 개념·반복된 오해·설명 수준·다음 복습 항목으로 압축된 학생 학습 메모리만 전달한다.

이 구조를 사용하면 학생이 Chrome을 다시 실행한 후 별도의 설정이나 리뷰 선택을 하지 않아도, 웹앱이 로그인 사용자 프로필을 불러와 이전 학습 내용을 자동으로 LLM에 제공할 수 있습니다.

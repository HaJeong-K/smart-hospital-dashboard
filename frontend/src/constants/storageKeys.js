// 기능: 여러 파일(폴링 훅, store)이 같은 localStorage 키를 참조해야 하는데 각자
//       문자열 리터럴로 따로 들고 있으면 오타/불일치로 어긋날 수 있어 한 곳에 모은다.
// 출력: 없음 — 문자열 상수만 export한다.
export const LAST_EVENT_ID_KEY = "shcd-last-event-id";

// (작성자: 지기석) 260713
// 기능: Vitest 테스트를 실행하기 전에 한 번 불러오는 전역 설정 파일(vite.config.js의
//       test.setupFiles에 등록되어 있음).
// 출력: 화면 출력 없음 — 테스트 환경에 확장 matcher를 추가한다.
// 사용 라이브러리: @testing-library/jest-dom — expect(element).toBeInTheDocument()
//       같은, 화면 요소를 검사하기 편한 matcher들을 vitest의 expect에 추가해준다.
import "@testing-library/jest-dom/vitest";

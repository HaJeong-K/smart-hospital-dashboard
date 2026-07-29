// (작성자: 김하정) 260713
// 기능: 다크/라이트 테마 값을 앱 어디서든 꺼내 쓸 수 있게 만드는 "전달 상자"만
//       정의한다. 실제 테마 값을 만들고 관리하는 로직은 ThemeProvider.jsx에 있다.
// 출력: 화면 출력 없음 — Context 객체 하나만 내보낸다.
// 사용 라이브러리: react의 createContext — prop을 일일이 내려주지 않아도(prop drilling
//       없이) 하위 컴포넌트 어디서든 useContext(ThemeContext)로 테마 값을 꺼낼 수 있게 한다.
//       실제로 꺼내 쓰는 곳은 hooks/useTheme.js.
import { createContext } from "react";

export const ThemeContext = createContext();

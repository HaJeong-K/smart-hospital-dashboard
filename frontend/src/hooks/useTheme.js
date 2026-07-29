// (작성자: 김하정) 260713
// 기능: 컴포넌트에서 다크/라이트 테마 값과 전환 함수를 한 줄로 꺼내 쓰기 위한 커스텀 훅.
//       예) const { theme, toggleTheme } = useTheme();
// 출력: 화면 출력 없음 — { theme, toggleTheme } 객체를 반환한다.
// 사용 함수/라이브러리: react의 useContext로 themes/ThemeContext.js의 Context 값을
//       꺼내온다. 실제 값은 ThemeProvider.jsx가 만들어 둔 것을 그대로 전달받는다.
//       SettingsPage.jsx의 "화면" 탭, Header의 다크모드 토글 버튼 등에서 사용한다.
import { useContext } from "react";
import { ThemeContext } from "../themes/ThemeContext";

export default function useTheme() {
    return useContext(ThemeContext);
}

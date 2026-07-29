// (작성자: 김하정) 260713, 기본 테마 라이트로 고정 260717
// 기능: 다크/라이트 테마 상태를 만들고, 브라우저에 저장하고(새로고침해도 유지),
//       실제 화면 색상이 바뀌도록 html 태그에 반영하는 역할을 전부 담당한다.
// 출력: 화면에 직접 그리는 요소는 없다 — <html data-theme="dark|light">
//       속성을 갱신해서, styles/variables.css에 정의된 색상 변수들이 테마에 맞게
//       전환되게 만든다(실제 배경/글자색 등은 CSS가 그린다).
// 사용 함수/라이브러리:
//   - react의 useState: 현재 테마("dark"|"light") 상태 보관.
//   - react의 useEffect: theme 값이 바뀔 때마다 document.documentElement에
//     data-theme 속성을 쓰고, localStorage에도 저장(새로고침 후에도 유지되도록).
//   - react의 useMemo: {theme, toggleTheme} 객체를 매 렌더마다 새로 만들지 않도록
//     캐싱 — Context를 구독하는 모든 컴포넌트의 불필요한 재렌더 방지.
//   - localStorage(브라우저 내장 API): "theme" 키로 마지막 선택값을 저장.
import { useEffect, useMemo, useState } from "react";

import { ThemeContext } from "./ThemeContext";

// 저장된 선호값이 없을 때의 기본 테마 — 항상 라이트 모드로 시작한다.
// (이전에는 브라우저 언어로 아시아권/외국권을 추정해 다크 모드를 기본값으로 고르기도 했으나,
//  작성자: 김하정, 260717 피드백 반영에 따라 기본 테마는 항상 라이트로 고정한다. 사용자가 설정에서
//  직접 다크 모드로 전환하면 그 선택은 localStorage에 저장되어 계속 유지된다.)
const DEFAULT_THEME = "light";

function ThemeProvider({ children }) {
    const [theme, setTheme] = useState(
        localStorage.getItem("theme") || DEFAULT_THEME
    );

    useEffect(() => {
        document.documentElement.setAttribute(
            "data-theme",
            theme
        );

        localStorage.setItem("theme", theme);
    }, [theme]);

    const toggleTheme = () => {
        setTheme((prev) =>
            prev === "dark" ? "light" : "dark"
        );
    };

    const value = useMemo(
        () => ({
            theme,
            toggleTheme,
        }),
        [theme]
    );

    return (
        <ThemeContext.Provider value={value}>
            {children}
        </ThemeContext.Provider>
    );
}

export default ThemeProvider;

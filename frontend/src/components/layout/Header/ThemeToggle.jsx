// (작성자: 김하정) 260713
// 기능: 헤더의 다크/라이트 모드 전환 버튼.
// 출력: 지금 라이트 모드면 달 아이콘(누르면 다크로), 다크 모드면 해 아이콘(누르면
//       라이트로) 표시.
// 사용: hooks/useTheme.js의 theme/toggleTheme.
import { Moon, Sun } from "lucide-react";
import useTheme from "../../../hooks/useTheme";

function ThemeToggle() {
    const { theme, toggleTheme } = useTheme();

    return (
        <button
            className="icon-button"
            onClick={toggleTheme}
        >
            {theme === "dark" ? (
                <Sun size={20} />
            ) : (
                <Moon size={20} />
            )}
        </button>
    );
}

export default ThemeToggle;
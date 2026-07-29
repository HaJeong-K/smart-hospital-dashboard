// (작성자: 지기석) 260713
// 기능: 이 앱의 진입점(entry point) — 브라우저가 index.html을 열 때 실제로 실행되는
//       첫 자바스크립트 파일이다. 화면에 아무것도 그리지 않고, 그리기 위한 "준비물"만
//       조립해서 App.jsx에 넘긴다.
// 출력: 화면에 보이는 출력은 없다 — <div id="root">(index.html) 안에 React 앱 전체를
//       주입(mount)하는 역할만 한다.
// 사용 라이브러리:
//   - react / react-dom: React 19 — createRoot()로 root DOM 노드에 컴포넌트 트리를 렌더링.
//   - react-router-dom의 BrowserRouter: 주소창 URL(/rooms, /logs 등)에 맞춰 화면을
//     바꿔주는 라우팅 기능을 앱 전체에 제공(자세한 라우트 목록은 router/AppRouter.jsx).
//   - ./styles/*.css: 색상 변수(variables.css) → 전역 기본 스타일(globals.css) →
//     화면별 레이아웃(layout.css) 순으로 불러와야 CSS 우선순위가 의도대로 적용된다.
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App";

import ThemeProvider from "./themes/ThemeProvider";

import "./styles/variables.css";
import "./styles/globals.css";
import "./styles/layout.css";

ReactDOM.createRoot(

    document.getElementById("root")

).render(

    <React.StrictMode>

        <BrowserRouter>

            <ThemeProvider>

                <App />

            </ThemeProvider>

        </BrowserRouter>

    </React.StrictMode>

);
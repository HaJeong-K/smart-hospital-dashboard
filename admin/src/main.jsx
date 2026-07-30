// (작성자: 지기석) 260730
// 기능: 관리자 앱의 진입점 — 메인 대시보드(frontend/)와 완전히 분리된 별도 앱이라
//       자체 index.html/main.jsx/포트(5174)를 갖는다.
// 출력: 화면 출력 없음 — <div id="root">에 React 앱을 주입한다.
// 사용 라이브러리: react/react-dom(createRoot).
import React from "react";
import ReactDOM from "react-dom/client";

import App from "./App";
import "./backendSync";

import "./styles/variables.css";
import "./styles/globals.css";
import "./styles/layout.css";

ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);

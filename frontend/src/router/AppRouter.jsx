// (작성자: 지기석) 260713, 경로 구성 260726 개편(관리자 페이지 분리),
// 260730 관리자 페이지를 완전히 별도 앱(admin/)으로 분리하며 /admin 라우트 제거
// 기능: 주소창 경로(pathname)와 화면(페이지 컴포넌트)을 연결하는 라우팅 정의 파일.
//       "/"면 모니터링, "/rooms"면 호실별 관리, 이런 식으로 URL마다 어떤 페이지
//       컴포넌트를 보여줄지 여기 한 곳에 전부 모아둔다.
// 출력: 이 파일 자체는 화면을 그리지 않고, 현재 URL에 맞는 페이지 컴포넌트 하나를
//       고르는 "교환대" 역할만 한다 — 실제 화면은 각 페이지 컴포넌트(Dashboard,
//       RoomsManager, LogAnalysis, SettingsPage)가 그린다.
// 사용 라이브러리: react-router-dom의 <Routes>/<Route> — v6+ 방식의 선언적 라우팅.
//       모든 페이지가 <MainLayout>(헤더+사이드바) 안에 중첩(nested route)돼 있어,
//       페이지를 이동해도 헤더/사이드바는 다시 그려지지 않는다.
// 참고: 층/호실 구조 관리 + 테스트 알람 화면은 더 이상 이 앱의 일부가 아니다 —
//       실제 병원에서는 거의 쓰지 않는 설치 단계 기능이라는 피드백에 따라 완전히
//       별도 프로젝트(admin/, 기본 포트 5174)로 분리되었다. 사이드바의 "관리자"
//       메뉴는 이제 내부 라우트가 아니라 그 별도 앱을 새 탭으로 여는 외부 링크다
//       (components/layout/Sidebar/Sidebar.jsx 참고).
import { Routes, Route } from "react-router-dom";

import MainLayout from "../components/layout/MainLayout/MainLayout";

import Dashboard from "../pages/Dashboard";
import RoomsManager from "../pages/RoomsManager";
import LogAnalysis from "../pages/LogAnalysis";
import SettingsPage from "../pages/SettingsPage";

function AppRouter() {

    return (

        <Routes>

            <Route element={<MainLayout />}>

                <Route
                    path="/"
                    element={<Dashboard />}
                />

                <Route
                    path="/rooms"
                    element={<RoomsManager />}
                />

                <Route
                    path="/logs"
                    element={<LogAnalysis />}
                />

                <Route
                    path="/settings"
                    element={<SettingsPage />}
                />

            </Route>

        </Routes>

    );

}

export default AppRouter;

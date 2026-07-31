import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";

import Header from "../Header/Header";
import Sidebar from "../Sidebar/Sidebar";
import NotificationToast from "../../common/NotificationToast";
import ConnectionBanner from "../../common/ConnectionBanner";

// (작성자: 김하정) 260713 최초 작성, 260717 알림 위치 이관
// 기능: 모든 페이지를 감싸는 공통 뼈대 — 상단 헤더 + 좌측 사이드바 + 실제 페이지 내용
//       (Outlet)을 배치하고, 알림 토스트를 항상 화면 위에 띄운다.
// 출력: 헤더/사이드바/현재 라우트에 맞는 페이지 콘텐츠 + 우측 하단 알림 토스트.
// 사용: react-router-dom의 Outlet(현재 라우트에 맞는 페이지를 이 자리에 그려줌),
//       useLocation(모니터링 화면인지 판별해 스크롤 동작을 다르게 적용).
//       알림(새로운 알림이 없습니다 / 알람 토스트)은 특정 탭(대시보드)에만 있던 것을 여기로 옮겨,
// 어떤 탭에 있든 화면 우측 하단에 항상 고정으로 표시되도록 한다 (작성자: 김하정, 260717 피드백 반영).
function MainLayout() {
    const [collapsed, setCollapsed] = useState(false);
    const { pathname } = useLocation();
    // Monitoring(관제) 화면만 스크롤 없는 고정 레이아웃으로 동작해야 하므로, 다른 화면(환자관리/
    // 통계 등, 페이지 전체 스크롤이 필요한 화면)에는 영향을 주지 않도록 라우트 단위로만 적용한다.
    const isMonitoring = pathname === "/";

    return (
        <div className="app">

            <ConnectionBanner />

            <Header collapsed={collapsed} setCollapsed={setCollapsed} />

            <div className="main-wrapper">

                <Sidebar collapsed={collapsed} />

                <main className={`content${isMonitoring ? " content--fixed" : ""}`}>

                    <Outlet />

                </main>

            </div>

            <NotificationToast />

        </div>
    );
}

export default MainLayout;

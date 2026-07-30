// (작성자: 김하정) 260713 최초 작성, 260726 관리자 메뉴 분리 추가,
// 260730 관리자 메뉴를 완전 별도 앱을 여는 버튼으로 변경(window.opener 방식 폐기)
// 기능: 화면 왼쪽 사이드바 메뉴 목록 — 어떤 메뉴가 어떤 경로(URL)로 이동하는지 정의한다.
// 출력: 업무 메뉴 4개(모니터링/호실별 관리/로그 분석/설정) + 구분선 아래 "관리자" 버튼 1개.
// 사용: react-router-dom의 NavLink(내부 라우트 이동, 현재 경로와 일치하면 자동으로
//       "active" 클래스 부여) — "관리자"는 이 앱의 라우트가 아니라 완전히 별도로
//       배포된 admin 앱을 여는 버튼이라 NavLink를 쓰지 않는다.
// ⚠ "관리자"를 일반 <a target="_blank"> 링크 대신 버튼으로 만들고 adminLink.js의
//    openAdminApp()을 호출하는 이유: 처음에는 <a target="_blank">로 열면 그 탭의
//    window.opener가 이 대시보드를 가리킬 거라고 가정했지만, 실제 브라우저(최신
//    Chrome/Edge 등)에서 확인해보니 rel 속성과 무관하게 교차 출처(cross-origin)
//    target="_blank" 탐색에는 기본적으로 window.opener가 비워진다(2026-07-30 피드백
//    — 실제 브라우저 테스트로 발견, document.referrer는 남지만 window.opener는 null).
//    그래서 대신 window.open()으로 직접 열어 창 참조를 들고 있다가 event.source
//    핸드셰이크로 연결하는 방식으로 바꿨다 — 자세한 원리는 adminLink.js 참고.
import { NavLink } from "react-router-dom";

import {
    Activity,
    BedDouble,
    History,
    Settings,
    Wrench,
    ExternalLink,
} from "lucide-react";

import { openAdminApp } from "../../../adminLink";

// 메뉴 구조 — 이전에는 "대시보드"와 "모니터링"이 둘 다 "/"를 가리켜
// 사실상 같은 화면이 중복 노출되던 문제가 있었다. 별도 "대시보드"
// 메뉴가 없고, "모니터링" 하나가 KPI + 층별 실시간 상태 + 이벤트 로그 + 환자 상세 +
// 실시간 알림을 모두 포함하는 통합 관제 화면 역할을 한다.
// "환자 관리"는 "호실별 관리"와 기능이 거의 겹쳐 별도 메뉴로 유지할 이유가 없었다 —
// 병실 펼침 상세에 환자 이력/병상 이동까지 전부 흡수해 "호실별 관리" 하나로 통합했다
// (작성자: 김하정, 260726 피드백 반영).
// "알람 관리"·"과거 이력"·"통계"도 전부 알람/이벤트 데이터를 다루는 화면이라는 목적이
// 같아 "로그 분석" 하나로 통합하고 그 안에 서브탭(실시간 알람/이력 조회/통계·분석)으로
// 나눴다 (작성자: 김하정, 260726 피드백 반영).
const menus = [
    { title: "모니터링", icon: Activity, to: "/" },
    { title: "호실별 관리", icon: BedDouble, to: "/rooms" },
    { title: "로그 분석", icon: History, to: "/logs" },
    { title: "설정", icon: Settings, to: "/settings" },
];

function Sidebar({ collapsed }) {
    return (
        <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>

            <nav className="sidebar-menu">

                {menus.map((menu) => {

                    const Icon = menu.icon;

                    return (
                        <NavLink
                            key={menu.title}
                            to={menu.to}
                            end={menu.to === "/"}
                            className={({ isActive }) =>
                                `sidebar-item ${isActive ? "active" : ""}`
                            }
                            title={collapsed ? menu.title : undefined}
                        >

                            <Icon size={20} />

                            <span>{menu.title}</span>

                        </NavLink>
                    );
                })}

            </nav>

            <nav className="sidebar-menu sidebar-menu--admin">

                <button
                    type="button"
                    onClick={openAdminApp}
                    className="sidebar-item"
                    title={collapsed ? "관리자 (새 탭에서 열림)" : undefined}
                >

                    <Wrench size={20} />

                    <span>관리자</span>

                    {!collapsed && <ExternalLink size={13} className="sidebar-item__external-icon" />}

                </button>

            </nav>

        </aside>
    );
}

export default Sidebar;

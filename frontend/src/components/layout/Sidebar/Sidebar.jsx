import { NavLink } from "react-router-dom";

import {
    Activity,
    BedDouble,
    History,
    Settings,
} from "lucide-react";

// 메뉴 구조 — 이전에는 "대시보드"와 "모니터링"이 둘 다 "/"를 가리켜
// 사실상 같은 화면이 중복 노출되던 문제가 있었다. 별도 "대시보드"
// 메뉴가 없고, "모니터링" 하나가 KPI + 층별 실시간 상태 + 이벤트 로그 + 환자 상세 +
// 실시간 알림을 모두 포함하는 통합 관제 화면 역할을 한다.
// "환자 관리"는 "호실별 관리"와 기능이 거의 겹쳐 별도 메뉴로 유지할 이유가 없었다 —
// 병실 펼침 상세에 환자 이력/병상 이동까지 전부 흡수해 "호실별 관리" 하나로 통합했다
// (2026-07-26 피드백).
// "알람 관리"·"과거 이력"·"통계"도 전부 알람/이벤트 데이터를 다루는 화면이라는 목적이
// 같아 "로그 분석" 하나로 통합하고 그 안에 서브탭(실시간 알람/이력 조회/통계·분석)으로
// 나눴다 (2026-07-26 피드백).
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

        </aside>
    );
}

export default Sidebar;

// (작성자: 김하정) 260713
// 기능: 화면 맨 위 헤더 — 병원 이름/앱 이름, 실시간 시계, 다크모드 토글, 알람 개수
//       배지가 붙은 종 아이콘(누르면 로그 분석으로 이동), 설정 아이콘을 보여준다.
// 출력: 좌측 로고+병원명, 우측 날짜·시각·테마토글·알람종·설정 아이콘.
// 사용: react의 useState/useEffect(1초마다 시계 갱신), react-router-dom의
//       useNavigate(종/설정 아이콘 클릭 시 이동), store/useDashboardStore.js의
//       alarms.length(활성 알람 개수 배지)/hospital.name.
import {
    Hospital,
    Bell,
    UserRound,
    CalendarDays,
    Clock3,
} from "lucide-react";

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import ThemeToggle from "./ThemeToggle";
import SidebarCollapse from "../Sidebar/SidebarCollapse";
import { useDashboardStore } from "../../../store/useDashboardStore";

function Header({ collapsed, setCollapsed }) {
    const [time, setTime] = useState(new Date());
    const navigate = useNavigate();
    const alarmCount = useDashboardStore((s) => s.alarms.length);
    const hospitalName = useDashboardStore((s) => s.hospital.name);

    useEffect(() => {
        const timer = setInterval(() => {
            setTime(new Date());
        }, 1000);

        return () => clearInterval(timer);
    }, []);

    return (
        <header className="header">

            <div className="header-left">

                <SidebarCollapse collapsed={collapsed} setCollapsed={setCollapsed} />

                <div className="logo-circle">

                    <Hospital size={28} />

                </div>

                <div>

                    <h2>시니어 위험 감지 대시보드</h2>

                    <span>
                        {hospitalName} · 60GHz mmWave 모니터링 시스템
                    </span>

                </div>

            </div>

            <div className="header-right">

                <div className="header-time">

                    <CalendarDays size={17} />

                    {time.toLocaleDateString("ko-KR")}

                </div>

                <div className="header-time">

                    <Clock3 size={17} />

                    {time.toLocaleTimeString("ko-KR")}

                </div>

                <ThemeToggle />

                <button
                    className="icon-button"
                    onClick={() => navigate("/logs")}
                    title="로그 분석"
                    style={{ position: "relative" }}
                >

                    <Bell size={20} />
                    {alarmCount > 0 && <span className="header-alarm-badge">{alarmCount}</span>}

                </button>

                <button
                    className="icon-button"
                    onClick={() => navigate("/settings")}
                    title="설정"
                >

                    <UserRound size={20} />

                </button>

            </div>

        </header>
    );
}

export default Header;

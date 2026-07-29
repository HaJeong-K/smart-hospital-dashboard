// (작성자: 김하정) 260717 최초 작성, 260726 모니터링 화면 idle 문구 숨김 처리
// 기능: 새 알람이 발생하면 화면 우측 하단에 토스트 팝업 + 사이렌 소리로 즉시 알려주는
//       전역 알림 컴포넌트. 어떤 화면(탭)에 있든 항상 떠 있다(MainLayout.jsx가 최상위에 배치).
// 출력: 새 알람 발생 시 토스트 카드(위치+유형, 몇 초 후 자동 소멸/X로 즉시 닫기 가능).
//       알람이 하나도 없을 때는 "새로운 알림이 없습니다" 안내(모니터링 화면 제외 —
//       그 화면은 배치도/알람 패널이 이미 같은 정보를 보여줘서 중복이라 숨긴다).
// 사용 함수/라이브러리:
//   - react의 useState/useRef/useEffect: 화면에 떠 있는 토스트 목록, "이미 알림을
//     띄운 알람 id" 기록(새로고침 복원 시 과거 알람까지 다시 띄우지 않기 위함).
//   - react-router-dom의 useLocation: 지금 어느 화면인지 확인해 모니터링 화면에서만
//     idle 문구를 숨긴다.
//   - Web Audio API(AudioContext/OscillatorNode/GainNode) — 브라우저 내장 오디오
//     합성 기능으로, 별도 mp3 파일 없이 사이렌 소리를 직접 만들어 재생한다(playSiren).
//   - store/useDashboardStore.js의 alarms/notificationSettings 구독.
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bell, ShieldAlert, HeartPulse, MoonStar, Radar, X } from "lucide-react";

import { useDashboardStore } from "../../store/useDashboardStore";
import { ALARM_TYPE_TO_STATUS } from "../../data/floorsData";

const TYPE_ICON = { fall: ShieldAlert, breath: HeartPulse, inactivity: MoonStar, sensor: Radar };
// 알람 유형 → 토스트 색상(정상/움직임없음/호흡이상/낙상/센서오류 색상 규칙과 동일하게 매핑)
const TYPE_CSS = { danger: "danger", warning: "warning", inactive: "inactive", sensor: "sensor" };
const TOAST_TTL = 6000;

// 외부 오디오 파일 없이 Web Audio API로 "사이렌이 여러 번 우는" 패턴의 알림음을 재생한다.
// 단발 비프음은 멀리 있는 사람이 놓치기 쉬워서, 주파수가 낮은음↔높은음을 오가며
// 3번 반복되는 사이렌 웨일(wail) 패턴으로 바꿔 더 눈에 띄게 만들었다.
// (브라우저가 사용자 상호작용 전 오디오 재생을 막는 경우 등은 조용히 무시)
function playSiren() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth"; // 사이렌 특유의 날카로운 음색
        osc.connect(gain);
        gain.connect(ctx.destination);

        const now = ctx.currentTime;
        const cycles = 3; // "웨엥-웨엥-웨엥" 3회 반복
        const cycleLength = 0.55;
        const low = 520;
        const high = 1050;
        const totalDuration = cycles * cycleLength;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.25, now + 0.05);
        gain.gain.setValueAtTime(0.25, now + totalDuration - 0.12);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + totalDuration);

        for (let i = 0; i < cycles; i++) {
            const t0 = now + i * cycleLength;
            osc.frequency.setValueAtTime(low, t0);
            osc.frequency.linearRampToValueAtTime(high, t0 + cycleLength / 2);
            osc.frequency.linearRampToValueAtTime(low, t0 + cycleLength);
        }

        osc.start(now);
        osc.stop(now + totalDuration + 0.05);
    } catch {
        // 재생 실패는 무시 (알림 자체 동작에는 영향 없음)
    }
}

// 새 알람이 store.alarms에 추가될 때마다 토스트를 띄우고 일정 시간 후 자동으로 사라진다.
// 설정(⚙ 알림) 탭의 "팝업 알림"/"소리 알림" on-off를 그대로 반영한다.
function NotificationToast() {
    const { pathname } = useLocation();
    // Monitoring(관제) 화면은 배치도/알람 패널이 이미 "지금 활성 알람이 있는지"를 항상
    // 보여주고 있어서, 우측 하단에 뜨는 "새로운 알림이 없습니다" 안내까지 겹치면 정보가
    // 중복돼 보인다는 피드백에 따라 이 화면에서만 idle(알림 없음) 상태 표시를 끈다 —
    // 실제 알람이 새로 발생했을 때 뜨는 토스트 자체는 다른 화면과 동일하게 계속 뜬다
    // (작성자: 김하정, 260726 피드백 반영).
    const isMonitoring = pathname === "/";
    const alarms = useDashboardStore((s) => s.alarms);
    const notificationSettings = useDashboardStore((s) => s.notificationSettings);
    const [toasts, setToasts] = useState([]);
    const seenIds = useRef(new Set());
    const isFirstRun = useRef(true);

    useEffect(() => {
        // 최초 마운트 시(새로고침 후 복원된 기존 알람)는 토스트를 띄우지 않는다.
        if (isFirstRun.current) {
            alarms.forEach((a) => seenIds.current.add(a.id));
            isFirstRun.current = false;
            return;
        }

        const fresh = alarms.filter((a) => !seenIds.current.has(a.id));
        if (fresh.length === 0) return;

        fresh.forEach((a) => seenIds.current.add(a.id));

        if (notificationSettings.sound) {
            playSiren();
        }

        if (!notificationSettings.popup) return;

        setToasts((prev) => [...fresh.map((a) => ({ ...a, toastId: `${a.id}-${Date.now()}` })), ...prev]);

        fresh.forEach((a) => {
            setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== a.id));
            }, TOAST_TTL);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [alarms]);

    const dismiss = (toastId) => setToasts((prev) => prev.filter((t) => t.toastId !== toastId));

    // 팝업 알림 자체를 끈 경우엔 아무것도 표시하지 않는다.
    if (!notificationSettings.popup) return null;

    if (toasts.length === 0) {
        if (isMonitoring) return null;
        return (
            <div className="notification-toast idle">
                <Bell size={18} />
                <span>새로운 알림이 없습니다.</span>
            </div>
        );
    }

    return (
        <div className="notification-toast-stack">
            {toasts.map((t) => {
                const Icon = TYPE_ICON[t.type] || Bell;
                const statusKey = ALARM_TYPE_TO_STATUS[t.type] || "warning";
                const css = TYPE_CSS[statusKey] || "warning";
                return (
                    <div key={t.toastId} className={`notification-toast ${css}`}>

                        <Icon size={18} />
                        <span>
                            {t.floorName} {t.roomNo}
                            {" "}{t.zoneLabel} — {t.typeLabel}
                        </span>
                        <button className="toast-close" onClick={() => dismiss(t.toastId)}>
                            <X size={14} />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}

export default NotificationToast;

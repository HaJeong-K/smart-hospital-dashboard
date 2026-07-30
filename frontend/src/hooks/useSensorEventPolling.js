// 기능: 백엔드(backend/)에 쌓이는 센서 이벤트(더미 mmWave 센서 또는 실제 센서)를
//       폴링해 실제 알람으로 반영하는 훅 — 화장실뿐 아니라 1~3층의 모든 병실/구역에서
//       발생한 이벤트가 대시보드 알람 패널/이벤트 타임라인에 뜨도록 한다.
// 동작: GET /events?since_id=<마지막으로 본 id>를 폴링해서, 새 이벤트마다 이미
//       존재하는 triggerAlarm(floorId, roomId, zoneId, type) 액션(방 종류를 가리지
//       않는 범용 로직, store/useDashboardStore.js)을 그대로 호출한다 — 존재하지
//       않는 방/구역이면 triggerAlarm이 알아서 아무것도 하지 않는다.
// (지기석, 260730 2차 검토 버그 수정) lastId를 컴포넌트 로컬(useRef)에만 들고
// 있으면 새로고침/재진입할 때마다 0으로 초기화되어, since_id=0부터 다시 조회하며
// 그동안 DB에 쌓인 이벤트 전체를 "새 이벤트"인 것처럼 재생해버렸다(들어갈 때마다
// 과거 알람이 한꺼번에 다시 뜨는 것처럼 보이던 원인). localStorage에 마지막으로
// 본 id를 저장해두고 그 값으로 시작하도록 고쳤다.
import { useEffect, useRef } from "react";

import { useDashboardStore } from "../store/useDashboardStore";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const LAST_EVENT_ID_KEY = "shcd-last-event-id";

export default function useSensorEventPolling(intervalMs = 1000) {
    const lastIdRef = useRef(Number(localStorage.getItem(LAST_EVENT_ID_KEY)) || 0);

    useEffect(() => {
        let cancelled = false;

        async function poll() {
            try {
                const res = await fetch(`${API_URL}/events?since_id=${lastIdRef.current}`);
                if (!res.ok) return;
                const events = await res.json();
                if (cancelled || !Array.isArray(events)) return;
                const triggerAlarm = useDashboardStore.getState().triggerAlarm;
                events.forEach((e) => {
                    triggerAlarm(e.floor_id, e.room_id, e.zone_id, e.alarm_type);
                    if (e.id > lastIdRef.current) {
                        lastIdRef.current = e.id;
                        localStorage.setItem(LAST_EVENT_ID_KEY, String(e.id));
                    }
                });
            } catch {
                // 백엔드 미기동 등 — 조용히 건너뛰고 다음 폴링에서 재시도
            }
        }

        poll();
        const timer = setInterval(poll, intervalMs);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [intervalMs]);
}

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
// (2차 수정) 위 방식은 반대 방향의 문제가 있었다 — 백엔드 DB가 재구성(삭제 후 재생성)
// 되면 새 DB의 최대 id가 로컬에 캐시된 값보다 작아져서, since_id=<캐시값> 조회가
// 계속 빈 배열만 돌려주고 그 워크스테이션은 이후 이벤트를 영원히 못 받는 사고가
// 있었다. 마운트 시 GET /events/max-id로 "지금 실제 최대 id"를 확인해, 그 값이
// 캐시된 커서보다 작으면(=DB가 축소/재구성됨) 커서를 리셋한다.
// 또한 연속 3회 실패 시 store의 connectionStatus를 "disconnected"로 반영해,
// 백엔드가 죽어도 화면이 계속 "연결됨"으로 보이던 문제도 함께 고쳤다.
import { useEffect, useRef } from "react";

import { useDashboardStore } from "../store/useDashboardStore";
import { LAST_EVENT_ID_KEY } from "../constants/storageKeys";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";
const FAIL_THRESHOLD = 3; // 연속 3회(≈3초, intervalMs=1000 기준)까지는 일시적 지연으로 보고 참는다

export default function useSensorEventPolling(intervalMs = 1000) {
    const lastIdRef = useRef(Number(localStorage.getItem(LAST_EVENT_ID_KEY)) || 0);
    const failCountRef = useRef(0);

    useEffect(() => {
        let cancelled = false;

        async function syncCursorWithBackend() {
            try {
                const res = await fetch(`${API_URL}/events/max-id`);
                if (!res.ok) return;
                const { max_id: maxId } = await res.json();
                if (typeof maxId === "number" && maxId < lastIdRef.current) {
                    lastIdRef.current = 0;
                    localStorage.removeItem(LAST_EVENT_ID_KEY);
                }
            } catch {
                // 확인 실패는 무시 — 평소 poll이 알아서 재시도
            }
        }

        async function poll() {
            try {
                const res = await fetch(`${API_URL}/events?since_id=${lastIdRef.current}`);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const events = await res.json();
                if (cancelled || !Array.isArray(events)) return;

                failCountRef.current = 0;
                useDashboardStore.getState().markBackendReachable();

                const triggerAlarm = useDashboardStore.getState().triggerAlarm;
                events.forEach((e) => {
                    triggerAlarm(e.floor_id, e.room_id, e.zone_id, e.alarm_type);
                    if (e.id > lastIdRef.current) {
                        lastIdRef.current = e.id;
                        localStorage.setItem(LAST_EVENT_ID_KEY, String(e.id));
                    }
                });
            } catch {
                failCountRef.current += 1;
                if (failCountRef.current >= FAIL_THRESHOLD) {
                    useDashboardStore.getState().markBackendUnreachable();
                }
                // 개별 실패 자체는 여전히 조용히 넘어간다 — 다음 poll에서 자동 재시도
            }
        }

        syncCursorWithBackend().then(poll);
        const timer = setInterval(poll, intervalMs);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [intervalMs]);
}

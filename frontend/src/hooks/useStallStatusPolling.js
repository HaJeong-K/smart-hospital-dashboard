import { useEffect } from "react";

import { getStallStatus } from "../api/stallApi";
import { useDashboardStore } from "../store/useDashboardStore";

// 질의응답.txt 스펙: React -> FastAPI (GET /stalls/status) 1초 주기 polling.
function useStallStatusPolling(intervalMs = 1000) {

    const setStallStatus = useDashboardStore((s) => s.setStallStatus);

    useEffect(() => {

        let cancelled = false;

        async function poll() {
            try {
                const data = await getStallStatus();
                if (!cancelled) setStallStatus(data);
            } catch {
                // 백엔드가 아직 안 떠 있거나 일시적으로 응답이 없어도 폴링은 계속 시도한다.
            }
        }

        poll();
        const timer = setInterval(poll, intervalMs);

        return () => {
            cancelled = true;
            clearInterval(timer);
        };

    }, [intervalMs, setStallStatus]);

}

export default useStallStatusPolling;

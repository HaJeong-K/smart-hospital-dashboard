// (작성자: 지기석) 260730 신규 작성
// 기능: 이미지 파일을 백엔드(POST /upload/image)에 업로드하고, 어느 origin(admin
//       5174든 대시보드 5173이든)에서 열어도 동일하게 보이는 절대 URL을 돌려주는
//       공용 함수 — FloorManager.jsx(평면도), LogoUploader.jsx(로고)가 함께 쓴다.
//       이전에는 각자 URL.createObjectURL(file)로 브라우저 탭 안에서만 유효한 임시
//       blob: URL을 만들어 썼다 — 새로고침하면 admin 자기 화면도 깨지고, 다른
//       origin인 대시보드에서는 애초에 열리지도 않는 문제가 있었다.
// 출력: 성공 시 업로드된 이미지의 절대 URL(문자열)을 반환. 실패 시 예외를 던지므로
//       호출부에서 try/catch로 사용자에게 실패를 알려야 한다.
// 사용: 브라우저 내장 fetch/FormData.
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

export async function uploadImageToBackend(file) {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`${API_URL}/upload/image`, { method: "POST", body: formData });
    if (!res.ok) {
        const detail = await res.json().catch(() => null);
        throw new Error(detail?.detail || `이미지 업로드 실패 (HTTP ${res.status})`);
    }
    const { url } = await res.json();
    return `${API_URL}${url}`;
}

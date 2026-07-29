// (작성자: 지기석) 260730 신규 작성 — 관리자 앱을 완전히 별도 서버로 분리하며 새로 작성
// 기능: 관리자 앱(admin/) 전용 전역 상태 저장소. 메인 대시보드(frontend/)와 origin이
//       달라 브라우저가 localStorage를 공유하지 않으므로, 이 앱은 자기 자신의
//       localStorage 키("shcd-admin-v1")에 독립적으로 저장한다 — 지금은 메인
//       대시보드와 데이터가 서로 반영되지 않는다.
// 출력: 화면 출력 없음 — hospital(병원/층/병실 구조) 상태와 이를 바꾸는 액션들을
//       제공한다.
// 사용 라이브러리: zustand의 create + persist(자세한 원리는 메인 대시보드의
//       store/useDashboardStore.js 주석 참고 — 동일한 패턴이다).
// ⚠ 백엔드 연동 담당자에게: 실제 서비스에서는 이 store의 액션들(setHospital,
//    addFloor, removeFloor, saveFloorRooms)이 로컬 상태를 바로 바꾸는 대신, 백엔드
//    API를 호출하고 그 응답으로 상태를 갱신하도록 바꾸면 된다 — 컴포넌트(AdminPage,
//    FloorEditor, components/hospital/*, components/editor/*)는 이 액션들의 이름과
//    시그니처(입력/출력)를 그대로 유지하는 한 수정 없이 재사용할 수 있다. 메인
//    대시보드(frontend/src/store/useDashboardStore.js)도 결국 같은 API를 바라보게
//    되면, 두 앱이 같은 데이터를 실시간으로 공유하게 된다.
import { create } from "zustand";
import { persist } from "zustand/middleware";
import hospitalConfig from "../config/hospital.config";

function uid(prefix = "id") {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function countBeds(rooms) {
    return rooms.reduce((sum, r) => sum + (r.beds?.length || 0), 0);
}

function buildInitialHospital() {
    return {
        id: hospitalConfig.hospital.id,
        name: hospitalConfig.hospital.name,
        address: "",
        phone: "",
        email: "",
        manager: "",
        beds: countBeds(hospitalConfig.floors.flatMap((f) => f.rooms)),
        logo: null,
        buildings: [],
        floors: hospitalConfig.floors.map((floor) => ({
            id: floor.id,
            name: floor.name,
            floorMap: floor.floorMap,
            rooms: floor.rooms,
            sensors: floor.rooms.flatMap((r) => r.sensors || []),
            walls: floor.walls || [],
            doors: floor.doors || [],
            structures: floor.structures || [],
            beds: countBeds(floor.rooms),
        })),
    };
}

export const useAdminStore = create(
    persist(
        (set) => ({
            hospital: buildInitialHospital(),

            setHospital: (updater) => {
                set((s) => ({
                    hospital: typeof updater === "function" ? updater(s.hospital) : { ...s.hospital, ...updater },
                }));
            },

            addFloor: (name) => {
                const id = uid("floor");
                set((s) => ({
                    hospital: {
                        ...s.hospital,
                        floors: [
                            ...s.hospital.floors,
                            {
                                id,
                                name: name || `${s.hospital.floors.length + 1}F`,
                                floorMap: { type: "image", src: null, width: 1000, height: 700 },
                                rooms: [],
                                sensors: [],
                                walls: [],
                                doors: [],
                                structures: [],
                                beds: 0,
                            },
                        ],
                    },
                }));
                return id;
            },

            removeFloor: (floorId) => {
                set((s) => ({
                    hospital: { ...s.hospital, floors: s.hospital.floors.filter((f) => f.id !== floorId) },
                }));
            },

            // Floor Editor에서 "저장"을 누르면 편집 중이던 rooms/배경/벽/문/구조물을
            // 스토어에 커밋한다.
            saveFloorRooms: (floorId, rooms, floorMapPatch, walls, doors, structures) => {
                set((s) => ({
                    hospital: {
                        ...s.hospital,
                        floors: s.hospital.floors.map((floor) => {
                            if (floor.id !== floorId) return floor;
                            const nextRooms = rooms.map((room) => ({
                                ...room,
                                beds: room.beds || [],
                                status: { room: room.status?.room || "normal" },
                            }));
                            return {
                                ...floor,
                                rooms: nextRooms,
                                sensors: nextRooms.flatMap((r) => r.sensors || []),
                                beds: countBeds(nextRooms),
                                walls: walls || floor.walls,
                                doors: doors || floor.doors,
                                structures: structures || floor.structures,
                                floorMap: floorMapPatch ? { ...floor.floorMap, ...floorMapPatch } : floor.floorMap,
                            };
                        }),
                    },
                }));
            },
        }),
        {
            name: "shcd-admin-v1",
            version: 1,
        },
    ),
);

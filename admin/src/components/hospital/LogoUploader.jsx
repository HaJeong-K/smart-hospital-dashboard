// (작성자: 지기석) 260713
// 기능: 관리자 페이지에서 병원 로고 이미지를 업로드(클릭 또는 드래그앤드롭)/삭제하는 카드.
// 출력: 로고가 있으면 미리보기+삭제 버튼, 없으면 업로드 안내 박스.
// 사용: react의 useRef(숨겨진 파일 입력창을 클릭으로 열기 위함), 브라우저 내장
//       URL.createObjectURL(선택한 파일을 미리보기용 임시 URL로 변환 — 실제 서버
//       업로드는 하지 않고 브라우저 메모리에서만 미리보기).
import { useRef } from "react";

import {
    ImagePlus,
    Trash2,
    Upload,
} from "lucide-react";

function LogoUploader({

    hospital,

    setHospital,

}) {

    const inputRef = useRef(null);

    const uploadLogo = (file) => {

        if (!file) return;

        const url = URL.createObjectURL(file);

        setHospital(prev => ({

            ...prev,

            logo: url,

        }));

    };

    const fileChange = (e) => {

        uploadLogo(

            e.target.files[0]

        );

    };

    const dragOver = (e) => {

        e.preventDefault();

    };

    const drop = (e) => {

        e.preventDefault();

        uploadLogo(

            e.dataTransfer.files[0]

        );

    };

    const removeLogo = () => {

        setHospital(prev => ({

            ...prev,

            logo: null,

        }));

    };

    return (

        <div className="hospital-card">

            <div className="hospital-card-header">

                <div className="header-title">
                    <ImagePlus size={22} />
                    <h2>병원 로고</h2>
                </div>

            </div>

            {

                hospital.logo ? (

                    <div className="logo-preview">

                        <img

                            src={hospital.logo}

                            alt="Hospital Logo"

                        />

                        <button

                            className="logo-remove"

                            onClick={removeLogo}

                        >

                            <Trash2 size={18} />

                            삭제

                        </button>

                    </div>

                ) : (

                    <div

                        className="logo-upload"

                        onDragOver={dragOver}

                        onDrop={drop}

                        onClick={()=>

                            inputRef.current.click()

                        }

                    >

                        <Upload size={46} />

                        <h3>

                            로고 업로드

                        </h3>

                        <p>

                            클릭하거나 이미지를 드래그하세요

                        </p>

                        <small>

                            PNG · JPG · WEBP

                        </small>

                    </div>

                )

            }

            <input

                hidden

                ref={inputRef}

                type="file"

                accept="image/png,image/jpeg,image/webp"

                onChange={fileChange}

            />

        </div>

    );

}

export default LogoUploader;
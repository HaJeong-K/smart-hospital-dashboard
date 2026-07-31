// (작성자: 지기석) 260713 최초 작성
// (지기석, 260730 재검토) URL.createObjectURL(file)로 만든 blob: URL은 이 탭
// 세션에서만 유효해 새로고침/다른 origin(대시보드)에서 열리지 않는 문제가 있었다 —
// 실제로 백엔드(POST /upload/image)에 업로드하고 그 응답 URL을 저장하도록 바꿨다.
// 기능: 관리자 페이지에서 병원 로고 이미지를 업로드(클릭 또는 드래그앤드롭)/삭제하는 카드.
// 출력: 로고가 있으면 미리보기+삭제 버튼, 없으면 업로드 안내 박스(업로드 중에는 로딩 표시).
// 사용: react의 useRef(숨겨진 파일 입력창을 클릭으로 열기 위함)/useState(업로드 중 상태),
//       utils/uploadImage.js의 uploadImageToBackend.
import { useRef, useState } from "react";

import {
    ImagePlus,
    Trash2,
    Upload,
    Loader2,
} from "lucide-react";

import { uploadImageToBackend } from "../../utils/uploadImage";

function LogoUploader({

    hospital,

    setHospital,

}) {

    const inputRef = useRef(null);
    const [uploading, setUploading] = useState(false);

    const uploadLogo = async (file) => {

        if (!file) return;

        setUploading(true);

        try {

            const url = await uploadImageToBackend(file);

            setHospital(prev => ({

                ...prev,

                logo: url,

            }));

        } catch (err) {

            alert(`로고 업로드에 실패했습니다: ${err.message}`);

        } finally {

            setUploading(false);

        }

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

                            !uploading && inputRef.current.click()

                        }

                    >

                        {uploading ? <Loader2 size={46} className="spin" /> : <Upload size={46} />}

                        <h3>

                            {uploading ? "업로드 중..." : "로고 업로드"}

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
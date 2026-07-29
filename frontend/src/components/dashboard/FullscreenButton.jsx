// (작성자: 김하정) 260713
// 기능: 브라우저 전체화면 모드 전환 버튼 — 관제실 큰 화면에 띄워둘 때 브라우저 주소창
//       등을 가리고 화면을 꽉 채워 보고 싶을 때 사용.
// 출력: 아이콘 하나(확대/축소 상태에 따라 바뀜).
// 사용: 브라우저 내장 Fullscreen API(document.documentElement.requestFullscreen /
//       document.exitFullscreen) — 별도 라이브러리 없이 표준 웹 API만 사용.
import {

    Maximize2,

    Minimize2,

} from "lucide-react";

import {

    useState,

} from "react";

function FullscreenButton(){

    const [full,setFull]=useState(false);

    const toggle=()=>{

        if(!document.fullscreenElement){

            document.documentElement.requestFullscreen();

            setFull(true);

        }

        else{

            document.exitFullscreen();

            setFull(false);

        }

    }

    return(

        <button

            className="icon-button"

            onClick={toggle}

        >

            {

                full

                ?

                <Minimize2 size={18}/>

                :

                <Maximize2 size={18}/>

            }

        </button>

    );

}

export default FullscreenButton;
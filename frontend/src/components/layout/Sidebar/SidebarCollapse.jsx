// (작성자: 김하정) 260713
// 기능: 사이드바를 아이콘만 보이게 접었다 펼쳤다 하는 버튼(넓은 화면에서 콘텐츠
//       영역을 더 넓게 쓰고 싶을 때 사용).
// 출력: 접힌 상태면 "펼치기" 아이콘, 펼친 상태면 "접기" 아이콘.
// 사용: 부모(Header.jsx)가 collapsed 상태와 setCollapsed 함수를 내려줘서 제어한다.
import {

    PanelLeftClose,

    PanelLeftOpen,

} from "lucide-react";

function SidebarCollapse({

    collapsed,

    setCollapsed,

}){

    return(

        <button

            className="icon-button"

            onClick={()=>

                setCollapsed(

                    !collapsed

                )

            }

        >

            {

                collapsed

                ?

                <PanelLeftOpen size={18}/>

                :

                <PanelLeftClose size={18}/>

            }

        </button>

    );

}

export default SidebarCollapse;
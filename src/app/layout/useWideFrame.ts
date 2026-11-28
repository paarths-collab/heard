import { useSyncExternalStore } from "react";
const subscribe=(notify:()=>void)=>{window.addEventListener("resize",notify);return ()=>window.removeEventListener("resize",notify);};
const wide=()=>window.innerWidth>=760 && window.innerHeight>=650;
/** Extra direct controls only where they fit alongside 120px communication targets. */
export function useWideFrame(){return useSyncExternalStore(subscribe,wide,()=>false);}

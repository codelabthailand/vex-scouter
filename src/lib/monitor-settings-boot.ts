// Server-safe part of the monitor settings (no "use client"): the storage key
// and the inline <head> script that applies theme/font before first paint.
// Second part: apps installed before 1 Jan 2027 start at /monitor → open them on "My teams".
// Keep in sync with readSettings/applySettings in monitor-settings.ts.

export const SETTINGS_KEY = "vex-scout:settings";

export const SETTINGS_BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}");var h=document.documentElement;h.classList.toggle("dark",s.theme==="dark");if(s.font==="small")h.dataset.font="small";}catch(e){}try{if((navigator.standalone||matchMedia("(display-mode: standalone)").matches)&&!sessionStorage.getItem("vex-scout:opened")&&location.pathname==="/monitor"&&!location.search)location.replace("/");sessionStorage.setItem("vex-scout:opened","1")}catch(e){}`;

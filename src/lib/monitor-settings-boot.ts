// Server-safe part of the monitor settings (no "use client"): the storage key
// and the inline <head> script that applies theme/font before first paint.
// Keep in sync with readSettings/applySettings in monitor-settings.ts.

export const SETTINGS_KEY = "vex-scout:settings";

export const SETTINGS_BOOT_SCRIPT = `try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_KEY,
)})||"{}");var h=document.documentElement;h.classList.toggle("dark",s.theme!=="light");if(s.font==="small")h.dataset.font="small";}catch(e){}`;

import { api } from "@/api/client";

// How many times the video is opened is counted, once per visit, and nothing about who did.
export function countVideo() {
  try {
    if (sessionStorage.getItem("shelf_watched")) return;
    sessionStorage.setItem("shelf_watched", "1");
  } catch { /* storage blocked: count it anyway */ }
  api.functions.invoke("countVideo").catch(console.error);
}

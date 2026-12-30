import { useEffect, useState } from "react";
import { api } from "@/api/client";

// Whether deposits here also cover a book that comes back badly damaged (DAMAGE_COVER_ENABLED).
export function useDamageCover() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    api.functions.invoke("getPlatformStats").then((res) => setOn(!!res.data?.damage)).catch(console.error);
  }, []);
  return on;
}

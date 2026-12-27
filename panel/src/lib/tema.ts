import { useEffect, useState } from "react"

/** <html class="dark"> degisimini izler; 3D sahne ve grafikler renk secimi icin kullanir. */
export function useKoyu() {
  const [koyu, setKoyu] = useState(() => document.documentElement.classList.contains("dark"))
  useEffect(() => {
    const g = new MutationObserver(() => setKoyu(document.documentElement.classList.contains("dark")))
    g.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => g.disconnect()
  }, [])
  return koyu
}

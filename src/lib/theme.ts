export type Theme = "light" | "dark";
export const themeKey = "esmail-theme";

// Runs before the body is painted, including on a full language navigation.
export const themeInitScript = `(function(){var t;try{t=localStorage.getItem('${themeKey}')}catch(e){}if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.style.colorScheme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=t==='dark'?'#0b1217':'#f7f9f8'})()`;

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => {
    meta.content = theme === "dark" ? "#0b1217" : "#f7f9f8";
  });
  window.dispatchEvent(new Event("portfolio-theme-change"));
}

export function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(themeKey);
    return value === "dark" || value === "light" ? value : null;
  } catch { return null; }
}

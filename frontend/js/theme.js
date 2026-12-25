(() => {
  const preferenceKey = "voting-system-theme";
  const root = document.documentElement;

  function applyTheme(theme) {
    root.dataset.theme = theme === "dark" ? "dark" : "light";
  }

  try {
    applyTheme(localStorage.getItem(preferenceKey));
  } catch {
    applyTheme("light");
  }

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || !event.target.closest(".voting-theme-toggle")) return;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try {
      localStorage.setItem(preferenceKey, theme);
    } catch {
      // Chế độ vẫn đổi trong trang hiện tại nếu trình duyệt chặn lưu trữ.
    }
  });

  window.addEventListener("storage", ({ key, newValue }) => {
    if (key === preferenceKey) applyTheme(newValue);
  });
})();

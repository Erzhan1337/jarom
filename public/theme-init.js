// Выполняется до отрисовки, чтобы при загрузке не мелькала чужая тема.
;(function () {
  var theme = 'dark'
  try {
    theme = JSON.parse(localStorage.getItem('jarom:prefs') || '{}').theme || 'dark'
  } catch (e) {}
  if (theme === 'system') theme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark'
})()

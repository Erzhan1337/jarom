import { ref } from 'vue'

const query = matchMedia('(min-width: 861px)')

/** Хватает ли места, чтобы показать список и заметку рядом. */
export const wide = ref(query.matches)
query.addEventListener('change', () => (wide.value = query.matches))

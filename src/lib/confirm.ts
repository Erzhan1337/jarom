import { shallowRef } from 'vue'

interface Question {
  title: string
  text: string
  action: string
  answer: (yes: boolean) => void
}

export const question = shallowRef<Question>()

/** Только для необратимого. Всё, что можно отменить, выполняется сразу с кнопкой «Вернуть». */
export function confirmAction(options: Omit<Question, 'answer'>): Promise<boolean> {
  return new Promise((resolve) => {
    question.value = {
      ...options,
      answer: (yes) => {
        question.value = undefined
        resolve(yes)
      },
    }
  })
}

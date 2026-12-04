import { onMounted, onUnmounted } from "sinwan/component";

/**
 * Restores a control when its `<form>` is reset. `input` is the control's
 * hidden input (set from its `ref`); without one (no `name`) nothing happens.
 */
export function useFormReset(input: () => HTMLInputElement | null, reset: () => void): void {
  onMounted(() => {
    const form = input()?.form;
    if (!form) return;
    // `reset` fires before the browser resets the fields: restore after it.
    const onReset = () => queueMicrotask(reset);
    form.addEventListener("reset", onReset);
    onUnmounted(() => form.removeEventListener("reset", onReset));
  });
}

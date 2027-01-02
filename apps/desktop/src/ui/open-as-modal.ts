/** The `ref` of a dialog that is open for as long as it is drawn. */
export function openAsModal(dialog: HTMLDialogElement | null): void {
  if (dialog?.open === false) {
    dialog.showModal();
  }
}

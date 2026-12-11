export async function undoImageEditor(page, redo = false) {
  await page.getByLabel("Edit Layers", { exact: true }).focus();
  await page.keyboard.press(redo ? "Control+Shift+z" : "Control+z");
}

export async function zoomImageEditor(page, key = "+") {
  await page.getByLabel("Layers image viewport", { exact: true }).focus();
  await page.keyboard.press(key);
}

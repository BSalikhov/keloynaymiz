/** How much of a picture changes color, from 0 to 1, when an Android browser's own dark mode is on. */
export async function recolored(page, target = page) {
  const phone = await page.context().newCDPSession(page);
  const look = async (enabled) => {
    await phone.send('Emulation.setAutoDarkModeOverride', { enabled });
    await page.waitForTimeout(300);
    return (await target.screenshot({ animations: 'disabled' })).toString('base64');
  };
  const pictures = [await look(false), await look(true)];
  await phone.detach();
  return page.evaluate(async (both) => {
    const [a, b] = await Promise.all(both.map(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height).data;
    }));
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(a[i + k] - b[i + k]) > 16)) changed++;
    return changed / (a.length / 4);
  }, pictures);
}

/** Rounded corners are not drawn quite the same each time; that is not a change of color. */
export const SPECKS = 0.002;

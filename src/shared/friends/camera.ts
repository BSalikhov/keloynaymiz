let stream: MediaStream | null = null;

/** The back camera. It throws when the person refuses or there is none. */
export async function openCamera(): Promise<MediaStream> {
  if (stream?.active) return stream;
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 1280 } },
  });
  return stream;
}

export function closeCamera() {
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
}

export const cameraIsOn = () => stream?.active === true;

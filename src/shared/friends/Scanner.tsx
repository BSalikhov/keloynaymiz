import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useText } from '@/shared/i18n';
import { Body } from '@/shared/ui';

import { openCamera } from './camera';
import { unpack, type Code, type Kind } from './codes';

const LOOK_MS = 90;
const SIDE = 640;

/** Watches the camera until it sees a code of the right kind. Web only. */
export function Scanner({ kind, onCode }: { kind: Kind; onCode(code: Code): void }) {
  const t = useText();
  const video = useRef<HTMLVideoElement>(null);
  const [refused, setRefused] = useState(false);
  const found = useRef(onCode);
  useEffect(() => {
    found.current = onCode;
  });

  useEffect(() => {
    let current = true;
    const watch = async () => {
      const [{ default: jsQR }, stream] = await Promise.all([import('jsqr'), openCamera()]);
      const screen = video.current;
      if (!current || !screen) return;
      screen.srcObject = stream;
      await screen.play();
      const canvas = document.createElement('canvas');
      const paper = canvas.getContext('2d', { willReadFrequently: true })!;
      while (current) {
        const side = Math.min(screen.videoWidth, screen.videoHeight);
        if (side) {
          canvas.width = canvas.height = Math.min(SIDE, side);
          const [x, y] = [(screen.videoWidth - side) / 2, (screen.videoHeight - side) / 2];
          paper.drawImage(screen, x, y, side, side, 0, 0, canvas.width, canvas.height);
          const { data } = paper.getImageData(0, 0, canvas.width, canvas.height);
          const seen = jsQR(data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' });
          const code = seen && unpack(seen.data);
          if (code?.kind === kind) {
            current = false;
            found.current(code);
            return;
          }
        }
        await new Promise((done) => setTimeout(done, LOOK_MS));
      }
    };
    watch().catch(() => current && setRefused(true));
    return () => {
      current = false;
    };
  }, [kind]);

  if (refused) return <Body testID="camera-refused">{t('cameraRefused')}</Body>;
  return (
    <View testID="scanner">
      <video
        ref={video}
        muted
        playsInline
        style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 16, background: '#000' }}
      />
    </View>
  );
}

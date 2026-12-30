import { useEffect, useRef, useState } from 'react';

import { useText } from '@/shared/i18n';
import { Body, Button, Field } from '@/shared/ui';

import { closeCamera } from './camera';
import { unpack, type Code, type Kind } from './codes';
import { answer, invite, type Invitation } from './connection';
import { QrCode } from './QrCode';
import { Scanner } from './Scanner';
import type { Wire } from './wire';

/** For phones without a working camera: codes as text. */
function AsText({ mine, wanted, onCode }: { mine?: string; wanted?: Kind; onCode?(code: Code): void }) {
  const t = useText();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) return <Button quiet testID="use-text" label={t('useText')} onPress={() => setOpen(true)} />;
  const code = unpack(text);
  return (
    <>
      {mine && <Field testID="this-code" label={t('thisCode')} value={mine} tall />}
      {onCode && <Field testID="other-code" label={t('otherCode')} value={text} onChange={setText} tall />}
      {onCode && (
        <Button testID="use-code" label={t('useCode')} disabled={code?.kind !== wanted} onPress={() => code && onCode(code)} />
      )}
    </>
  );
}

/** The host connects one friend. */
export function InviteFriend({ onWire, onCancel }: { onWire(wire: Wire): void; onCancel(): void }) {
  const t = useText();
  const [stage, setStage] = useState<'preparing' | 'showing' | 'scanning' | 'connecting' | 'failed'>('preparing');
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [round, setRound] = useState(0);
  const current = useRef<Invitation | null>(null);
  const connected = useRef(false);

  useEffect(() => {
    let wanted = true;
    invite().then(
      (made) => {
        if (!wanted) return made.cancel();
        current.current = made;
        setInvitation(made);
        setStage('showing');
      },
      () => wanted && setStage('failed'),
    );
    return () => {
      wanted = false;
      if (!connected.current) current.current?.cancel();
    };
  }, [round]);
  useEffect(() => closeCamera, []);

  const accept = (code: Code) => {
    setStage('connecting');
    invitation!.accept(code).then(
      (wire) => {
        connected.current = true;
        onWire(wire);
      },
      () => setStage('failed'),
    );
  };
  const again = () => {
    current.current?.cancel();
    setStage('preparing');
    setRound((n) => n + 1);
  };

  return (
    <>
      {stage === 'preparing' && <Body>{t('preparing')}</Body>}
      {stage === 'showing' && invitation && (
        <>
          <Body>{t('friendScans')}</Body>
          <QrCode text={invitation.code} />
          <Button testID="scan-theirs" label={t('scanTheirs')} onPress={() => setStage('scanning')} />
          <AsText mine={invitation.code} wanted="answer" onCode={accept} />
        </>
      )}
      {stage === 'scanning' && (
        <>
          <Body>{t('pointFriend')}</Body>
          <Scanner kind="answer" onCode={accept} />
          <AsText wanted="answer" onCode={accept} />
        </>
      )}
      {stage === 'connecting' && <Body testID="connecting">{t('connecting')}</Body>}
      {stage === 'failed' && (
        <>
          <Body testID="not-connected">{t('notConnected')}</Body>
          <Button testID="invite-again" label={t('tryAgain')} onPress={again} />
        </>
      )}
      <Button quiet testID="cancel-invite" label={t('back')} onPress={onCancel} />
    </>
  );
}

/** A friend connects to the host. */
export function JoinHost({ onWire, onCancel }: { onWire(wire: Wire): void; onCancel(): void }) {
  const t = useText();
  const [stage, setStage] = useState<'scanning' | 'preparing' | 'showing' | 'failed'>('scanning');
  const [code, setCode] = useState('');
  const cancel = useRef<(() => void) | null>(null);
  const here = useRef(true);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      cancel.current?.();
      closeCamera();
    };
  }, []);

  const reply = async (offer: Code) => {
    setStage('preparing');
    try {
      const made = await answer(offer);
      if (!here.current) return made.cancel();
      cancel.current = made.cancel;
      setCode(made.code);
      setStage('showing');
      const wire = await made.wire;
      cancel.current = null;
      onWire(wire);
    } catch {
      if (here.current) setStage('failed');
    }
  };

  return (
    <>
      {stage === 'scanning' && (
        <>
          <Body>{t('pointHost')}</Body>
          <Scanner kind="offer" onCode={(c) => void reply(c)} />
          <AsText wanted="offer" onCode={(c) => void reply(c)} />
        </>
      )}
      {stage === 'preparing' && <Body>{t('preparing')}</Body>}
      {stage === 'showing' && (
        <>
          <Body>{t('hostScans')}</Body>
          <QrCode text={code} />
          <AsText mine={code} />
        </>
      )}
      {(stage === 'failed' || stage === 'showing') && (
        <Button
          quiet={stage === 'showing'}
          testID="scan-again"
          label={t('scanAgain')}
          onPress={() => {
            cancel.current?.();
            cancel.current = null;
            setStage('scanning');
          }}
        />
      )}
      <Button quiet testID="cancel-join" label={t('back')} onPress={onCancel} />
    </>
  );
}

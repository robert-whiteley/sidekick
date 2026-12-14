import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, View } from 'react-native';

import {
  type ConsentKind,
  type DisclosureEvent,
  type DisclosureStep,
  disclosureStep,
} from '@/engine/screen-service-logic';
import { openAndroidAccessibility, recordConsent } from '@/engine/screen-service';
import { AppText, Button, makeStyles, space, TextButton, useInsets, useOnScreen } from '@/ui';
import { guideText, memoryDisclosure, screenDisclosure } from './disclosure-text';

/**
 * The prominent disclosure, alone on its own full screen (never inside Settings text or merged with
 * another notice). The only way to consent is the Agree button. Back, the home button, leaving the
 * app, tapping away, or Not now only close it: nothing is switched on, and tapping the feature
 * again shows it again. The first kind then explains Android's own switch. Rules and tests:
 * screen-service-logic.ts disclosureStep, __tests__/screen-disclosure-test.ts.
 */
export function ScreenDisclosure(props: {
  kind: ConsentKind;
  visible: boolean;
  /** Told when it closes: true only after Agree. */
  onClose: (consented: boolean) => void;
}) {
  const s = useStyles();
  const inset = useInsets();
  const [step, setStepState] = useState<DisclosureStep>('closed');
  const stepRef = useRef<DisclosureStep>('closed');
  const agreed = useRef(false);
  const setStep = (v: DisclosureStep) => {
    stepRef.current = v;
    setStepState(v);
  };
  const text = props.kind === 'screen' ? screenDisclosure() : memoryDisclosure();

  const send = (ev: DisclosureEvent) => {
    const r = disclosureStep(stepRef.current, ev, false);
    if (r.consented) {
      recordConsent(props.kind);
      agreed.current = true;
    }
    // The memory yes needs no Android step; the first one explains Android's switch.
    const next = r.consented && props.kind === 'memory' ? 'closed' : r.step;
    setStep(next);
    if (next === 'closed') props.onClose(agreed.current);
  };

  useEffect(() => {
    if (props.visible && stepRef.current === 'closed') {
      agreed.current = false;
      setStep(disclosureStep('closed', 'open', false).step);
    }
    if (!props.visible && stepRef.current !== 'closed') setStep('closed');
  }, [props.visible]);

  // The home button or leaving the app: not consent.
  useEffect(() => {
    if (step !== 'disclosure') return;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') send('home');
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const guide = guideText();
  useOnScreen(
    'modal:screen-disclosure',
    props.visible &&
      step !== 'closed' &&
      'A full-screen notice about reading the screen text is open',
  );
  return (
    <Modal
      visible={props.visible && step !== 'closed'}
      animationType="slide"
      onRequestClose={() => send('back')}
      statusBarTranslucent
    >
      <View style={s.page}>
        <ScrollView contentContainerStyle={[s.content, { paddingTop: space.lg + inset.top }]}>
          {step === 'disclosure' ? (
            <>
              <AppText variant="title" accessibilityRole="header">
                {text.title}
              </AppText>
              {text.paragraphs.map((p) => (
                <AppText key={p}>{p}</AppText>
              ))}
            </>
          ) : step === 'guide' ? (
            <>
              <AppText variant="title" accessibilityRole="header">
                {guide.title}
              </AppText>
              <AppText>{guide.body}</AppText>
            </>
          ) : null}
        </ScrollView>
        <View style={[s.buttons, { paddingBottom: space.lg + inset.bottom }]}>
          {step === 'disclosure' ? (
            <>
              <Button title={text.agree} variant="filled" onPress={() => send('agree')} />
              <TextButton title={text.notNow} onPress={() => send('not_now')} />
            </>
          ) : step === 'guide' ? (
            <>
              <Button title={guide.open} variant="filled" onPress={openAndroidAccessibility} />
              <TextButton title={guide.done} onPress={() => send('continue')} />
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c) => ({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: space.lg, gap: space.md },
  buttons: { padding: space.lg, gap: space.sm },
}));

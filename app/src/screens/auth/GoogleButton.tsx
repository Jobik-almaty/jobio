// Кнопка «Продолжить с Google». Рисует её сама библиотека Google — своей кнопкой
// нельзя: правила бренда требуют официальную, и только она открывает окно выбора
// аккаунта. Поэтому здесь пустой контейнер, в который Google вставляет разметку.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { googleClientId, googleSignInAvailable, loadGoogleSignIn } from '../../lib/googleSignIn';
import { colors, font } from '../../theme';

type Props = {
  /** Получает id_token от Google. Дальше его проверяет бэкенд. */
  onToken: (idToken: string) => void;
};

export function GoogleButton({ onToken }: Props) {
  // Контейнер — обычный View, но на вебе это <div>, и Google рисует кнопку внутрь него.
  const host = useRef<View | null>(null);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);
  // Через ref, чтобы смена обработчика не перерисовывала кнопку Google заново.
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!googleSignInAvailable || !width) return;
    let cancelled = false;
    loadGoogleSignIn()
      .then((api) => {
        const node = host.current as unknown as HTMLElement | null;
        if (cancelled || !node) return;
        node.innerHTML = '';
        api.initialize({
          client_id: googleClientId,
          ux_mode: 'popup',
          // Молчаливый вход по ранее выбранному аккаунту выглядел бы как «меня куда-то
          // втащило без спроса» — выбор аккаунта делается всегда осознанно.
          auto_select: false,
          callback: (res) => {
            if (res.credential) onTokenRef.current(res.credential);
          },
        });
        api.renderButton(node, {
          type: 'standard',
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          locale: 'ru',
          // Ограничение библиотеки: ширина не больше 400.
          width: Math.min(Math.round(width), 400),
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [width]);

  if (!googleSignInAvailable) return null;

  return (
    <View style={{ gap: 6 }}>
      <View
        ref={host}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ minHeight: 44, alignItems: 'center' }}
      />
      {failed && (
        <Text style={{ color: colors.textMuted, fontSize: font.small }}>
          Кнопка Google не загрузилась — возможно, её блокирует расширение браузера.
          Войдите по email и паролю.
        </Text>
      )}
    </View>
  );
}

/** Разделитель между входом через провайдера и обычной формой. */
export function OrDivider() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <Text style={{ color: colors.textMuted, fontSize: font.small }}>или</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}

// Какой юридический документ показывать на экране Legal. Тип живёт рядом с самими
// текстами, чтобы добавление документа не разъезжалось с параметрами навигации.
import type { LegalDocKey } from '../lib/legalText';

// Экран документов нужен и до входа (галочки при регистрации), и после (профиль),
// поэтому он заведён в оба стека — отсюда общий тип параметров.
export type LegalStackParamList = {
  Legal: { doc: LegalDocKey };
};

export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  SignUp: undefined;
  ForgotPassword: { email?: string };
  Legal: { doc: LegalDocKey };
};

export type GuideStackParamList = {
  GuideHome: undefined;
  Countries: undefined;
  CountryDetail: { code: string };
  Journey: undefined;
  JourneyDetail: { code: string };
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  EditProfile: undefined;
  Documents: undefined;
  Cv: undefined;
  Paywall: undefined;
  Privacy: undefined;
  Legal: { doc: LegalDocKey };
};

export type CommunityStackParamList = {
  CommunityHome: undefined;
  Channel: { id: string; name: string; joined?: boolean };
};

export type AdminStackParamList = {
  AdminHome: undefined;
  AdminUsers: undefined;
  AdminUserDetail: { id: string };
  AdminModeration: undefined;
};

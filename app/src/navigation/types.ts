export type AuthStackParamList = {
  Welcome: undefined;
  SignIn: undefined;
  SignUp: undefined;
};

export type GuideStackParamList = {
  GuideHome: undefined;
  Countries: undefined;
  CountryDetail: { code: string };
  Visa: undefined;
};

export type ProfileStackParamList = {
  ProfileHome: undefined;
  EditProfile: undefined;
  Documents: undefined;
  Cv: undefined;
  Paywall: undefined;
};

export type CommunityStackParamList = {
  CommunityHome: undefined;
  Channel: { id: string; name: string; joined?: boolean };
};

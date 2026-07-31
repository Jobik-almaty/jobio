// Корневое ветвление навигации:
//   loading                → сплэш
//   signedOut              → AuthStack (Welcome / SignIn / SignUp)
//   signedIn, нет согласий  → ConsentGate (заслон)
//   signedIn, !onboarded   → OnboardingScreen
//   signedIn, onboarded    → основные табы
import { useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../store/auth';
import { getConsents } from '../api/legal';
import { colors } from '../theme';
import type { AuthStackParamList, GuideStackParamList, ProfileStackParamList, CommunityStackParamList, AdminStackParamList } from './types';
import { WelcomeScreen } from '../screens/auth/WelcomeScreen';
import { SignInScreen } from '../screens/auth/SignInScreen';
import { SignUpScreen } from '../screens/auth/SignUpScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { OnboardingScreen } from '../screens/onboarding/OnboardingScreen';
import { ChatScreen } from '../screens/main/ChatScreen';
import { JobsScreen } from '../screens/main/JobsScreen';
import { CommunityScreen } from '../screens/main/CommunityScreen';
import { ChannelScreen } from '../screens/main/ChannelScreen';
import { GuideHomeScreen } from '../screens/guide/GuideHomeScreen';
import { CountriesScreen } from '../screens/guide/CountriesScreen';
import { CountryDetailScreen } from '../screens/guide/CountryDetailScreen';
import { JourneyScreen } from '../screens/guide/JourneyScreen';
import { JourneyDetailScreen } from '../screens/guide/JourneyDetailScreen';
import { ProfileHomeScreen } from '../screens/profile/ProfileHomeScreen';
import { EditProfileScreen } from '../screens/profile/EditProfileScreen';
import { DocumentsScreen } from '../screens/profile/DocumentsScreen';
import { CvScreen } from '../screens/profile/CvScreen';
import { PaywallScreen } from '../screens/profile/PaywallScreen';
import { AdminHomeScreen } from '../screens/admin/AdminHomeScreen';
import { AdminUsersScreen } from '../screens/admin/AdminUsersScreen';
import { AdminUserDetailScreen } from '../screens/admin/AdminUserDetailScreen';
import { AdminModerationScreen } from '../screens/admin/AdminModerationScreen';
import { LegalScreen } from '../screens/legal/LegalScreen';
import { ConsentGateScreen } from '../screens/legal/ConsentGateScreen';
import { PrivacyScreen } from '../screens/profile/PrivacyScreen';

const RootStack = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const GuideStack = createNativeStackNavigator<GuideStackParamList>();
const ProfileStack = createNativeStackNavigator<ProfileStackParamList>();
const CommunityStack = createNativeStackNavigator<CommunityStackParamList>();
const AdminStack = createNativeStackNavigator<AdminStackParamList>();
const Tab = createBottomTabNavigator();

const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: colors.bg, card: colors.surface, text: colors.text, border: colors.border, primary: colors.primary },
};

// Стиль шапки для внутренних экранов стеков (с кнопкой «назад»).
const innerHeader = { headerShown: true, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.text, headerTitle: '' } as const;

const TAB_ICON: Record<string, string> = { Чат: '💬', Вакансии: '💼', Гид: '🌍', Сообщество: '👥', Профиль: '👤', Админка: '🛠️' };

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

function AuthFlow() {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Welcome" component={WelcomeScreen} />
      <AuthStack.Screen name="SignIn" component={SignInScreen} />
      <AuthStack.Screen name="SignUp" component={SignUpScreen} />
      <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} options={innerHeader} />
      {/* Тексты согласий обязаны открываться до регистрации, поэтому экран есть и здесь. */}
      <AuthStack.Screen name="Legal" component={LegalScreen} options={innerHeader} />
    </AuthStack.Navigator>
  );
}

function GuideFlow() {
  return (
    <GuideStack.Navigator>
      <GuideStack.Screen name="GuideHome" component={GuideHomeScreen} options={{ headerShown: false }} />
      <GuideStack.Screen name="Countries" component={CountriesScreen} options={innerHeader} />
      <GuideStack.Screen name="CountryDetail" component={CountryDetailScreen} options={innerHeader} />
      <GuideStack.Screen name="Journey" component={JourneyScreen} options={innerHeader} />
      <GuideStack.Screen name="JourneyDetail" component={JourneyDetailScreen} options={innerHeader} />
    </GuideStack.Navigator>
  );
}

function CommunityFlow() {
  return (
    <CommunityStack.Navigator>
      <CommunityStack.Screen name="CommunityHome" component={CommunityScreen} options={{ headerShown: false }} />
      <CommunityStack.Screen name="Channel" component={ChannelScreen} options={innerHeader} />
    </CommunityStack.Navigator>
  );
}

function ProfileFlow() {
  return (
    <ProfileStack.Navigator>
      <ProfileStack.Screen name="ProfileHome" component={ProfileHomeScreen} options={{ headerShown: false }} />
      <ProfileStack.Screen name="EditProfile" component={EditProfileScreen} options={innerHeader} />
      <ProfileStack.Screen name="Documents" component={DocumentsScreen} options={innerHeader} />
      <ProfileStack.Screen name="Cv" component={CvScreen} options={innerHeader} />
      <ProfileStack.Screen name="Paywall" component={PaywallScreen} options={innerHeader} />
      <ProfileStack.Screen name="Privacy" component={PrivacyScreen} options={innerHeader} />
      <ProfileStack.Screen name="Legal" component={LegalScreen} options={innerHeader} />
    </ProfileStack.Navigator>
  );
}

function AdminFlow() {
  return (
    <AdminStack.Navigator>
      <AdminStack.Screen name="AdminHome" component={AdminHomeScreen} options={{ headerShown: false }} />
      <AdminStack.Screen name="AdminUsers" component={AdminUsersScreen} options={innerHeader} />
      <AdminStack.Screen name="AdminUserDetail" component={AdminUserDetailScreen} options={innerHeader} />
      <AdminStack.Screen name="AdminModeration" component={AdminModerationScreen} options={innerHeader} />
    </AdminStack.Navigator>
  );
}

function MainTabs() {
  // Вкладку админки видит только владелец роли ADMIN. Это лишь UX: настоящая
  // защита данных — на сервере, где каждый /admin-роут отвечает 403 не-админу.
  const isAdmin = useAuth((s) => s.user?.role) === 'ADMIN';

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarIcon: ({ color }) => <Text style={{ fontSize: 18, color }}>{TAB_ICON[route.name]}</Text>,
      })}
    >
      <Tab.Screen name="Чат" component={ChatScreen} />
      <Tab.Screen name="Вакансии" component={JobsScreen} />
      <Tab.Screen name="Гид" component={GuideFlow} />
      <Tab.Screen name="Сообщество" component={CommunityFlow} />
      <Tab.Screen name="Профиль" component={ProfileFlow} />
      {isAdmin && <Tab.Screen name="Админка" component={AdminFlow} />}
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const status = useAuth((s) => s.status);
  const onboarded = useAuth((s) => s.onboarded);
  const bootstrap = useAuth((s) => s.bootstrap);
  const token = useAuth((s) => s.accessToken);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // Каких согласий не хватает — решает сервер. Спрашиваем только у вошедшего
  // пользователя и до всего остального: без согласия обработка данных незаконна,
  // а любой экран внутри сразу начинает их обрабатывать.
  const consents = useQuery({
    queryKey: ['consents'],
    queryFn: () => getConsents(token!),
    enabled: status === 'signedIn' && !!token,
  });
  // Пока ответ не пришёл — держим сплэш, а не пускаем внутрь «на секунду»: экраны
  // чата и вакансий сразу начинают запрашивать данные, то есть обработка пошла бы
  // раньше согласия. Ошибку сети заслоном не считаем (isLoading станет false):
  // принять согласие всё равно нельзя, а запирать человека в приложении из-за
  // пропавшего интернета — хуже.
  const consentsUnknown = status === 'signedIn' && consents.isLoading;
  const needsConsent = (consents.data?.pending.length ?? 0) > 0;

  return (
    <NavigationContainer theme={navTheme}>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        {status === 'loading' || consentsUnknown ? (
          <RootStack.Screen name="Splash" component={Splash} />
        ) : status === 'signedOut' ? (
          <RootStack.Screen name="Auth" component={AuthFlow} />
        ) : needsConsent ? (
          <RootStack.Screen name="ConsentGate" component={ConsentGateScreen} />
        ) : !onboarded ? (
          <RootStack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : (
          <RootStack.Screen name="Main" component={MainTabs} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}

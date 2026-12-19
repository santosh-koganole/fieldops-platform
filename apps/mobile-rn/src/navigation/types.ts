import type { NativeStackScreenProps } from '@react-navigation/native-stack';

/** Every screen and its params. TypeScript then checks every navigate() call. */
export type RootStackParamList = {
  Login: undefined;
  Dashboard: undefined;
  Tasks: undefined;
  Map: undefined;
  TaskDetail: { id: string; title?: string };
};

export type ScreenProps<Name extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, Name>;

// Lets useNavigation() be typed without passing the param list everywhere.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
